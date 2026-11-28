import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, range } from '../core/math';

/** Gradient sky dome with sun, phased moon, stars and the purple "mystery" glow. */
export class Sky {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uMoonPhase: { value: 0.5 },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uMystery: { value: 0 },
    uMysteryDir: { value: new THREE.Vector3(0.45, 0.62, -0.64).normalize() },
    uRain: { value: 0 },
  };
  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uMoonDir, uMysteryDir;
        uniform float uMoonPhase, uNight, uTime, uMystery, uRain;
        varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, -1.0, 1.0);
          float t = pow(clamp(h, 0.0, 1.0), 0.55);
          vec3 col = mix(uHorizon, uZenith, t);
          // below horizon: fade to horizon haze (ocean takes over anyway)
          col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.15, h));
          // sun glow + disk
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 8.0) * 0.28 + pow(sd, 64.0) * 0.5) * (1.0 - uRain * 0.8);
          col = mix(col, vec3(1.0, 0.97, 0.88) * 1.6, smoothstep(0.9993, 0.9997, sd) * (1.0 - uRain));
          // horizon warm band near the sun
          col += uSunColor * pow(sd, 3.0) * (1.0 - smoothstep(0.0, 0.35, abs(h))) * 0.25;
          // stars
          if (uNight > 0.01) {
            vec3 sp = d * 220.0;
            vec3 cell = floor(sp);
            float r = hash(cell);
            float star = step(0.9965, r) * smoothstep(0.55, 0.0, length(fract(sp) - 0.5));
            float tw = 0.6 + 0.4 * sin(uTime * (2.0 + r * 5.0) + r * 40.0);
            col += vec3(0.9, 0.93, 1.0) * star * tw * uNight * smoothstep(0.0, 0.25, h) * (1.0 - uRain);
            // faint milky band
            float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.2, 1.0))) * 3.2, 2.0));
            col += vec3(0.18, 0.2, 0.35) * band * uNight * 0.35 * smoothstep(0.0, 0.3, h);
          }
          // moon (big, with phase)
          float md = dot(d, uMoonDir);
          float moonR = 0.9988;
          if (md > moonR - 0.0004 && uMoonDir.y > -0.1) {
            vec3 up = abs(uMoonDir.y) > 0.99 ? vec3(1.0,0.0,0.0) : vec3(0.0,1.0,0.0);
            vec3 tx = normalize(cross(up, uMoonDir)); vec3 ty = cross(uMoonDir, tx);
            vec3 local = d - uMoonDir * md;
            float rr = sqrt(1.0 - moonR * moonR);
            vec2 uv = vec2(dot(local, tx), dot(local, ty)) / rr;
            float l2 = dot(uv, uv);
            if (l2 < 1.0) {
              vec3 n = vec3(uv, sqrt(1.0 - l2));
              float a = uMoonPhase * 6.28318;
              vec3 L = vec3(sin(a), 0.0, -cos(a));
              float lit = smoothstep(-0.05, 0.12, dot(n, L));
              float crater = 0.85 + 0.15 * hash(floor(vec3(uv * 6.0, 1.0)));
              vec3 mc = vec3(0.96, 0.95, 0.88) * crater;
              float vis = smoothstep(1.0, 0.92, l2);
              col = mix(col, mix(col + mc * 0.05, mc * 1.25, lit), vis * (0.35 + 0.65 * uNight) * (1.0 - uRain * 0.7));
            }
          }
          float mg = max(md, 0.0);
          col += vec3(0.55, 0.62, 0.85) * pow(mg, 200.0) * 0.35 * uNight * smoothstep(0.0, 0.6, abs(uMoonPhase - 0.0)*2.0);
          // the mystery: violet glow high in the clouds, visible at night
          float my = max(dot(d, uMysteryDir), 0.0);
          float pulse = 0.75 + 0.25 * sin(uTime * 0.7);
          col += vec3(0.62, 0.35, 0.95) * (pow(my, 90.0) * 0.9 + pow(my, 14.0) * 0.18) * uMystery * pulse;
          // rain desaturation
          float g = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col, vec3(g) * vec3(0.92, 0.95, 1.0), uRain * 0.55);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.name = 'sky';
  }
}

/** Shared haze uniforms for far scenery that ignores normal fog (distant islands, clouds). */
export const hazeUniforms = {
  uHaze: { value: new THREE.Color(0xf0cdbd) },
  uHazeAmt: { value: 0.55 },
};
export function hazeMaterial(color: number, hazeScale = 1, extra?: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1, fog: false, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = hazeUniforms.uHaze;
    sh.uniforms.uHazeAmt = hazeUniforms.uHazeAmt;
    sh.uniforms.uHazeScale = { value: hazeScale };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHaze; uniform float uHazeAmt; uniform float uHazeScale;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, clamp(uHazeAmt * uHazeScale, 0.0, 0.95));');
  };
  return m;
}

/** Low-poly puffy clouds in a ring around the island. */

/** Distant islands and the snowy volcano that anchor the horizon. */
export function buildDistantScenery(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'distant';
  const r = rng(5);
  const makeMountain = (radius: number, height: number, seg: number, seed: number, snow = false) => {
    const geo = snow ? new THREE.CylinderGeometry(radius * 0.08, radius, height, seg, 8, true) : new THREE.ConeGeometry(radius, height, seg, 6, true);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const rr = rng(seed);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const k = (y + height / 2) / height; // 0 base .. 1 top
      const j = (1 - k) * radius * 0.12;
      // concave volcanic profile (geometry is a truncated cone for the volcano: open crater on top)
      const s = snow ? (Math.pow(1 - k, 1.7) * 0.92 + 0.08) / (0.08 + 0.92 * (1 - k)) : 1;
      pos.setX(i, pos.getX(i) * s + range(rr, -j, j));
      pos.setZ(i, pos.getZ(i) * s + range(rr, -j, j));
      if (k > 0.98 && !snow) pos.setY(i, y - height * 0.06);
    }
    const nonIdx = geo.toNonIndexed();
    nonIdx.computeVertexNormals();
    const colors: number[] = [];
    const p2 = nonIdx.attributes.position as THREE.BufferAttribute;
    const cRock = new THREE.Color(0x9a8fb6), cGreen = new THREE.Color(0x7a9f86), cSnow = new THREE.Color(0xf4f1fa);
    const tmp = new THREE.Color();
    for (let i = 0; i < p2.count; i += 3) {
      const yy = (p2.getY(i) + p2.getY(i + 1) + p2.getY(i + 2)) / 3;
      const k = (yy + height / 2) / height;
      tmp.copy(cGreen).lerp(cRock, Math.min(1, k * 1.6));
      if (snow && k > 0.62 + Math.sin(i * 1.7) * 0.05) tmp.copy(cSnow);
      for (let v = 0; v < 3; v++) colors.push(tmp.r, tmp.g, tmp.b);
    }
    nonIdx.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(nonIdx, hazeMaterial(0xffffff, 1, { vertexColors: true }));
    mesh.position.y = height / 2 - 14;
    return mesh;
  };
  // Snowy volcano — recurring landmark (north-west)
  const volcano = makeMountain(520, 520, 22, 3, true);
  volcano.position.set(-900, 230, -1500);
  hazeTag(volcano, 0.55);
  g.add(volcano);
  // distant islands ring
  const spots: [number, number, number, number][] = [
    [1300, -400, 220, 120], [1100, 600, 300, 90], [-1300, 300, 260, 140], [-700, 1300, 200, 80],
    [600, -1300, 340, 160], [-1600, -500, 300, 110], [1800, 100, 400, 130],
  ];
  spots.forEach(([x, z, rad, h], i) => {
    const m = makeMountain(rad, h, 14, 20 + i);
    m.position.set(x, h / 2 - 14, z);
    m.scale.z = range(r, 0.5, 0.9);
    m.rotation.y = r() * 6;
    hazeTag(m, 0.85);
    g.add(m);
  });
  return g;
}
function hazeTag(m: THREE.Mesh, scale: number) {
  const mat = m.material as THREE.MeshStandardMaterial;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.uniforms.uHazeScale.value = scale; };
  mat.customProgramCacheKey = () => 'haze' + scale;
}

/** Uniforms shared by every cloud; the Environment updates them each frame. */
export const cloudUniforms = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uZenith: { value: new THREE.Color(0.4, 0.6, 0.9) },
  uHorizon: { value: new THREE.Color(0.9, 0.8, 0.8) },
  uNight: { value: 0 },
  uRain: { value: 0 },
};

/**
 * Stylized cumulus clouds: each cloud is a cluster of smooth puffs (flat base, billowing top),
 * shaded by a custom painterly shader — lit tops, lilac undersides, silver lining against the sun,
 * aerial haze with distance. All clouds are merged into one draw call.
 */
export function buildClouds(): THREE.Group {
  const r = rng(99);
  const geos: THREE.BufferGeometry[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const addCloud = (cx: number, cy: number, cz: number, size: number, flat: number) => {
    const n = 7 + Math.floor(r() * 8);
    const yaw = r() * Math.PI * 2;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const len = size * range(r, 1.6, 2.6);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      // big puffs in the middle, smaller at the ends; a second row on top
      const top = i % 3 === 0;
      const rad = size * (0.55 + (1 - Math.abs(t) * 1.6) * 0.45) * range(r, 0.75, 1.1) * (top ? 0.75 : 1);
      const lx = t * len + range(r, -0.15, 0.15) * size;
      const lz = range(r, -0.35, 0.35) * size;
      const ly = top ? rad * 0.55 + size * 0.25 : rad * 0.2;
      const geo = new THREE.IcosahedronGeometry(1, 2);
      // flatten the underside of every puff so the cloud has a crisp base
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) if (pos.getY(k) < -0.15) pos.setY(k, -0.15 + (pos.getY(k) + 0.15) * 0.25);
      geo.computeVertexNormals();
      p.set(cx + lx * ca - lz * sa, cy + ly, cz + lx * sa + lz * ca);
      s.set(rad, rad * flat, rad);
      m4.compose(p, q.identity(), s);
      geo.applyMatrix4(m4);
      // height inside the cloud (0 = base, 1 = top) for underside shading
      const h = new Float32Array(geo.attributes.position.count);
      for (let k = 0; k < h.length; k++) h[k] = Math.max(0, Math.min(1, ((geo.attributes.position as THREE.BufferAttribute).getY(k) - cy + size * 0.1) / (size * 1.3)));
      geo.setAttribute('aH', new THREE.BufferAttribute(h, 1));
      geo.deleteAttribute('uv');
      geos.push(geo);
    }
  };
  // a far ring that frames the horizon + a few closer clouds drifting over the island for parallax
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + range(r, -0.08, 0.08);
    const d = range(r, 900, 1600);
    addCloud(Math.cos(a) * d, range(r, 120, 300), Math.sin(a) * d, range(r, 45, 85), range(r, 0.6, 0.8));
  }
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, d = range(r, 250, 600);
    addCloud(Math.cos(a) * d, range(r, 130, 190), Math.sin(a) * d, range(r, 24, 42), range(r, 0.55, 0.75));
  }
  const geo = mergeGeometries(geos, false)!;
  const mat = new THREE.ShaderMaterial({
    uniforms: cloudUniforms,
    fog: false,
    vertexShader: /* glsl */ `
      attribute float aH;
      varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vH = aH;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uSunCol, uZenith, uHorizon; uniform float uNight, uRain;
      varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(N, uSunDir);
        // painterly 3-tone ramp: shadow, mid, light
        float w = ndl * 0.5 + 0.5;
        float band = smoothstep(0.32, 0.5, w) * 0.5 + smoothstep(0.62, 0.8, w) * 0.5;
        vec3 lit = mix(vec3(1.0), uSunCol, 0.45) * 1.08;
        vec3 shade = mix(uHorizon, uZenith, 0.55) * vec3(0.86, 0.84, 0.98);
        vec3 col = mix(shade, lit, band);
        // undersides pick up warm bounce / lilac shade
        col *= mix(0.82, 1.0, smoothstep(0.0, 0.45, vH));
        col = mix(col, uHorizon * 0.95, (1.0 - smoothstep(0.0, 0.25, vH)) * 0.25);
        // silver lining: thin bright rim when looking towards the sun
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float toward = pow(max(dot(-V, uSunDir), 0.0), 3.0);
        col += uSunCol * rim * (0.25 + toward * 1.2);
        // night: moonlit and dim; rain: heavy grey
        col = mix(col, col * vec3(0.32, 0.36, 0.55), uNight);
        col = mix(col, vec3(dot(col, vec3(0.33))) * 0.75, uRain * 0.7);
        // aerial perspective
        float dist = length(cameraPosition - vW);
        col = mix(col, uHorizon, smoothstep(300.0, 1900.0, dist) * 0.55);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const out = new THREE.Group();
  out.name = 'clouds';
  out.add(mesh);
  return out;
}
