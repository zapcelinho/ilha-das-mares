import * as THREE from 'three';

/**
 * Animated flame: a camera-facing (cylindrical billboard) quad with a noise-driven teardrop
 * shape, additive. One material per fire so each can be dimmed/killed on its own.
 */
const FLAME_VS = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 toCam = cameraPosition - center; toCam.y = 0.0;
    toCam = length(toCam) > 1e-4 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
    vec3 right = vec3(toCam.z, 0.0, -toCam.x);
    vec3 wp = center + right * position.x * uSize.x + vec3(0.0, (position.y + 0.5) * uSize.y, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;

const FLAME_FS = /* glsl */ `
  uniform float uTime, uPower, uSeed;
  uniform vec3 uCore, uEdge;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * 0.6 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 7.1) * 0.1; }
  void main(){
    if (uPower <= 0.001) discard;
    vec2 uv = vUv;
    float t = uTime * 2.6 + uSeed * 10.0;
    float n = fbm(vec2(uv.x * 3.0 + uSeed, uv.y * 3.4 - t));
    // teardrop: wide at the base, licking tongues at the top
    float h = uv.y;
    float w = mix(0.42, 0.02, pow(h, 0.85)) * (0.75 + 0.5 * uPower);
    float x = abs(uv.x - 0.5 + (n - 0.5) * 0.22 * h);
    float body = smoothstep(w, w * 0.25, x);
    float top = 1.0 - smoothstep(0.35 + 0.5 * uPower, 1.0, h + (n - 0.5) * 0.45);
    float base = smoothstep(0.0, 0.1, h);
    float a = body * top * base;
    if (a < 0.01) discard;
    float core = smoothstep(0.55, 0.0, x / max(w, 1e-3) * 0.7 + h * 0.75);
    vec3 col = mix(uEdge, uCore, core);
    col += vec3(1.0, 0.95, 0.8) * pow(core, 3.0) * 0.6;
    gl_FragColor = vec4(col * a * (1.4 + 0.6 * uPower), a);
  }`;

const GLOW_FS = /* glsl */ `
  uniform float uPower; uniform vec3 uEdge; varying vec2 vUv;
  void main(){
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.2) * 0.55 * uPower;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uEdge * a, a);
  }`;

const quad = new THREE.PlaneGeometry(1, 1);
let seedCounter = 0;

export class FlameFx {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private glowMat: THREE.ShaderMaterial;
  /** 0 = out, 1 = full fire */
  power = 1;

  constructor(size = 1, core = 0xffe2a0, edge = 0xff6a1e, tongues = 3) {
    for (let i = 0; i < tongues; i++) {
      const s = i === 0 ? 1 : 0.62;
      const m = new THREE.ShaderMaterial({
        vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
        uniforms: {
          uTime: { value: 0 }, uPower: { value: 1 }, uSeed: { value: (seedCounter++ * 0.37) % 1 },
          uSize: { value: new THREE.Vector2(0.95 * size * s, 1.45 * size * s) },
          uCore: { value: new THREE.Color(core) }, uEdge: { value: new THREE.Color(edge) },
        },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      });
      const mesh = new THREE.Mesh(quad, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      if (i > 0) { const a = (i / tongues) * Math.PI * 2; mesh.position.set(Math.cos(a) * 0.16 * size, 0, Math.sin(a) * 0.16 * size); }
      this.group.add(mesh);
      this.mats.push(m);
    }
    // soft halo (helps on devices without bloom)
    this.glowMat = new THREE.ShaderMaterial({
      vertexShader: FLAME_VS, fragmentShader: GLOW_FS,
      uniforms: { uPower: { value: 1 }, uEdge: { value: new THREE.Color(edge).lerp(new THREE.Color(core), 0.3) }, uSize: { value: new THREE.Vector2(2.6 * size, 2.6 * size) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const glow = new THREE.Mesh(quad, this.glowMat);
    glow.position.y = -0.9 * size;
    glow.frustumCulled = false;
    glow.renderOrder = 4;
    this.group.add(glow);
  }

  update(time: number) {
    const p = Math.max(0, Math.min(1.2, this.power));
    for (const m of this.mats) { m.uniforms.uTime.value = time; m.uniforms.uPower.value = p; }
    this.glowMat.uniforms.uPower.value = p * (0.85 + 0.15 * Math.sin(time * 9.0));
    this.group.visible = p > 0.001;
  }
}
