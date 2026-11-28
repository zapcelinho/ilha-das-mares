import * as THREE from 'three';

/**
 * Ambient life in the air around the camera: warm pollen/dust in daylight, blinking fireflies at
 * night, violet sparks on the sky island. One draw call (THREE.Points), positions wrap around the camera.
 */
export class AmbientMotes {
  readonly points: THREE.Points;
  private mat: THREE.ShaderMaterial;
  private base: Float32Array;
  private R = 20;

  constructor(count = 400) {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count);
    this.base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.base[i * 3] = (Math.random() * 2 - 1) * this.R;
      this.base[i * 3 + 1] = Math.random() * 7 - 1;
      this.base[i * 3 + 2] = (Math.random() * 2 - 1) * this.R;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aBase', new THREE.BufferAttribute(this.base, 3));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uR: { value: this.R },
        uNight: { value: 0 }, uSky: { value: 0 }, uScale: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed; attribute vec3 aBase;
        uniform float uTime, uR, uNight, uSky, uScale; uniform vec3 uCam;
        varying float vA; varying vec3 vCol;
        void main(){
          // wrap the static base positions around the camera (infinite field)
          vec3 p = aBase;
          float t = uTime * (0.15 + aSeed * 0.25);
          p.x += sin(t + aSeed * 30.0) * 1.5 + uTime * 0.25;
          p.z += cos(t * 0.8 + aSeed * 17.0) * 1.5;
          p.y += sin(t * 1.3 + aSeed * 9.0) * 0.6;
          vec3 rel = mod(p - uCam + uR, 2.0 * uR) - uR;
          vec3 wp = uCam + rel;
          wp.y = uCam.y - 2.0 + p.y;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = -mv.z;
          float edge = 1.0 - smoothstep(uR * 0.6, uR, length(rel.xz));
          // fireflies blink; dust shimmers gently
          float blink = pow(max(0.0, sin(uTime * (1.2 + aSeed * 2.0) + aSeed * 40.0)), 6.0);
          float day = (1.0 - uNight) * (1.0 - uSky);
          float night = uNight * (1.0 - uSky);
          vA = edge * (day * 0.35 * step(0.55, aSeed) + night * blink * step(0.35, aSeed) + uSky * (0.4 + 0.6 * blink));
          vCol = mix(vec3(1.0, 0.92, 0.7), aSeed > 0.7 ? vec3(0.5, 1.0, 0.95) : vec3(0.85, 1.0, 0.45), uNight);
          vCol = mix(vCol, vec3(0.75, 0.62, 1.0), uSky);
          float size = mix(0.05, 0.12, night + uSky);
          gl_PointSize = clamp(size * uScale * 700.0 / max(dist, 0.5), 1.0, 14.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vCol;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.0, length(c)) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vCol * a * 1.6, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  update(_dt: number, time: number, cam: THREE.Vector3, night: number, sky: boolean) {
    const u = this.mat.uniforms;
    u.uTime.value = time;
    u.uCam.value.copy(cam);
    u.uNight.value = night;
    u.uSky.value += ((sky ? 1 : 0) - u.uSky.value) * 0.05;
    u.uScale.value = window.innerHeight / 900;
  }
}
