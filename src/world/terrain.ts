import * as THREE from 'three';
import { Noise2D } from '../core/noise';
import { clamp, distToPolyline, distToSegment, lerp, smoothstep } from '../core/math';
import { PATHS, POI, TIDE_POOLS, WORLD } from './layout';

export type Surface = 'sand' | 'grass' | 'rock' | 'path' | 'water' | 'stone' | 'wood';

const n = new Noise2D(WORLD.seed);
const n2 = new Noise2D(WORLD.seed + 11);

const dist = (x: number, z: number, p: readonly [number, number]) => Math.hypot(x - p[0], z - p[1]);
const terrace = (h: number, step: number, sharp: number) => {
  const k = h / step;
  const f = Math.floor(k);
  const fr = k - f;
  return (f + smoothstep(0.5 - sharp, 0.5 + sharp, fr)) * step;
};

/** Analytic island shape (meters). Used to build the grid; gameplay samples the grid. */
export function islandHeight(x: number, z: number): number {
  const theta = Math.atan2(z, x);
  const r = Math.hypot(x, z * 1.08);
  const R = 150 + 20 * n.noise(Math.cos(theta) * 1.2, Math.sin(theta) * 1.2) + 9 * n.noise(Math.cos(theta) * 3 + 5, Math.sin(theta) * 3);
  const t = r / R;
  const land = 1 - smoothstep(0.62, 1.04, t);
  const sea = lerp(-0.8, -16, smoothstep(0.97, 1.38, t)) + n2.fbm(x * 0.02, z * 0.02, 3) * 1.0;
  const hills = n.fbm(x * 0.012 + 3, z * 0.012 - 2, 4) * 7 + n2.fbm(x * 0.04, z * 0.04, 2) * 1.2;
  const inland = 2.6 + smoothstep(0.9, 0.42, t) * (6 + hills);
  let h = lerp(sea, inland, land);
  // beach shelf: soften the transition into the water
  const shore = smoothstep(1.04, 0.82, t);
  h = lerp(h, Math.min(h, lerp(-1.4, 2.8, shore)), smoothstep(0.72, 0.9, t) * (1 - smoothstep(1.04, 1.16, t)));

  // Penhasco do Vigia: terraced cliff with a crown for the red tree
  const dc = Math.hypot(x - POI.cliff[0], (z - POI.cliff[1]) * 1.25);
  const cliffMask = smoothstep(44, 14, dc + n.noise(x * 0.05, z * 0.05) * 6);
  if (cliffMask > 0) {
    const ch = terrace(30 * Math.pow(cliffMask, 0.8), 6, 0.12) + 4;
    h = Math.max(h, lerp(h, ch, smoothstep(0, 0.25, cliffMask)));
  }
  // Lagoa: a basin under the cliff
  const dp = dist(x, z, POI.pond);
  if (dp < 22) h = lerp(h, Math.min(h, 0.3 + dp * 0.15), smoothstep(22, 10, dp));

  // Tidal flats with the ruins (east)
  const df = Math.hypot((x - POI.flats[0]) * 0.9, (z - POI.flats[1]) * 1.1);
  const flatsMask = smoothstep(68, 40, df + n.noise(x * 0.04 + 9, z * 0.04) * 10);
  if (flatsMask > 0) {
    const flatH = -0.42 + n2.fbm(x * 0.05, z * 0.05, 3) * 0.35;
    h = lerp(h, flatH, flatsMask);
  }
  // Rock pools keep a little sea when the tide goes out
  for (const [px, pz, pr] of TIDE_POOLS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < pr) h -= 0.5 * smoothstep(pr, pr * 0.35, d);
  }
  // Plaza in front of the sun door (needs a good low tide)
  h = lerp(h, -0.95, smoothstep(15, 9, dist(x, z, POI.plaza)));
  // Temple mound behind the door (always above water)
  const dt = Math.hypot((x - POI.sunDoor[0] - 10) * 0.8, z - POI.sunDoor[1]);
  h = Math.max(h, lerp(h, 3.2, smoothstep(16, 8, dt) * smoothstep(POI.sunDoor[0] - 0.5, POI.sunDoor[0] + 2.5, x)));
  // Deep pit: only uncovered by spring tides
  h = lerp(h, -1.55, smoothstep(10, 6, dist(x, z, POI.deepPit)));
  // Sandbar towards the coral islet (rises from the seabed)
  const ds = distToSegment(x, z, POI.sandbarA[0], POI.sandbarA[1], POI.sandbarB[0], POI.sandbarB[1]);
  h = Math.max(h, lerp(h, -1.05 + n.noise(x * 0.1, z * 0.1) * 0.12, smoothstep(12, 4, ds)));
  // Coral islet
  const di = dist(x, z, POI.islet);
  h = Math.max(h, lerp(h, 4.5 + n.noise(x * 0.08, z * 0.08) * 1.5, smoothstep(34, 8, di)));

  // Camp: a flat sandy terrace
  h = lerp(h, 3.0, smoothstep(20, 11, dist(x, z, POI.camp)));
  // Paths flatten slightly
  for (const p of PATHS) {
    const d = distToPolyline(x, z, p);
    if (d < 4) h = lerp(h, h - 0.15, smoothstep(4, 1, d));
  }
  return h;
}

// ---- Grid + accurate sampling that matches the rendered triangles ----
const N = Math.round((WORLD.half * 2) / WORLD.cell); // cells per side
const V = N + 1;
const heights = new Float32Array(V * V);
for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
  heights[j * V + i] = islandHeight(-WORLD.half + i * WORLD.cell, -WORLD.half + j * WORLD.cell);
}
export const terrainGrid = { N, V, heights };

export function heightAt(x: number, z: number): number {
  const fx = (x + WORLD.half) / WORLD.cell, fz = (z + WORLD.half) / WORLD.cell;
  if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -15;
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const h00 = heights[j * V + i], h10 = heights[j * V + i + 1];
  const h01 = heights[(j + 1) * V + i], h11 = heights[(j + 1) * V + i + 1];
  // triangulation: (00,01,10) and (10,01,11) — must match buildTerrain
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}
export function normalAt(x: number, z: number, out = new THREE.Vector3()) {
  const e = 0.6;
  const hl = heightAt(x - e, z), hr = heightAt(x + e, z), hd = heightAt(x, z - e), hu = heightAt(x, z + e);
  return out.set(hl - hr, 2 * e, hd - hu).normalize();
}

// ---- Painted palette ----
const C = (hex: number) => new THREE.Color(hex);
const PAL = {
  sandLight: C(0xf7e7cf), sand: C(0xefd8b4), sandWet: C(0xdcc6a2), sandDeep: C(0x9fb5a2),
  grass: C(0x86b36a), grassLight: C(0xaecb72), forest: C(0x5a8f58),
  rock: C(0xbcb0aa), rockDark: C(0xa0949c), rockLight: C(0xd6cabe), path: C(0xd9bd94),
  seabed: C(0x8fb8a6), algae: C(0x8aa06a),
};

export function surfaceAt(x: number, z: number, waterLevel: number): Surface {
  const h = heightAt(x, z);
  if (h < waterLevel - 0.12) return 'water';
  const ny = normalAt(x, z).y;
  if (ny < 0.72) return 'rock';
  for (const p of PATHS) if (distToPolyline(x, z, p) < 2.2) return 'path';
  if (h < 2.7 + n.noise(x * 0.03, z * 0.03) * 0.7) return 'sand';
  return 'grass';
}

const tmp = new THREE.Color();
const tmpRock = new THREE.Color();
function faceColor(x: number, z: number, h: number, ny: number): THREE.Color {
  const v = n2.noise(x * 0.09, z * 0.09);
  const v2 = n.noise(x * 0.025 + 40, z * 0.025);
  const sandLine = 2.6 + n.noise(x * 0.03, z * 0.03) * 0.7;
  if (h < -2.5) tmp.copy(PAL.seabed).lerp(PAL.sandDeep, smoothstep(-2.5, -8, h));
  else if (h < sandLine) {
    tmp.copy(PAL.sand).lerp(PAL.sandLight, clamp(0.5 + v * 0.6, 0, 1));
    if (h < 0.6) tmp.lerp(PAL.sandWet, smoothstep(0.6, -0.8, h) * 0.5);
    if (h < -1.2) tmp.lerp(PAL.seabed, smoothstep(-1.2, -2.5, h));
    // tidal flats: wet sand with algae patches and darker ripples
    const fm = smoothstep(70, 45, Math.hypot(x - POI.flats[0], z - POI.flats[1]));
    if (fm > 0 && h < 0.4) {
      const algae = smoothstep(0.1, 0.5, n2.noise(x * 0.06 + 7, z * 0.06));
      tmp.lerp(PAL.sandWet, fm * 0.35).lerp(PAL.algae, fm * algae * 0.45);
    }
  } else {
    const forestMask = smoothstep(60, 30, Math.hypot(x - POI.forest[0], z - POI.forest[1]) + v2 * 20);
    tmp.copy(PAL.grass).lerp(PAL.grassLight, clamp(0.45 + v * 0.7 + v2 * 0.4, 0, 1));
    tmp.lerp(PAL.forest, forestMask * 0.55);
    tmp.lerp(PAL.sand, smoothstep(sandLine + 1.1, sandLine, h) * 0.75);
  }
  // rock on steep faces
  const rockT = smoothstep(0.82, 0.6, ny);
  if (rockT > 0) {
    tmpRock.copy(PAL.rock).lerp(v > 0 ? PAL.rockLight : PAL.rockDark, Math.abs(v));
    tmp.lerp(tmpRock, rockT);
  }
  for (const p of PATHS) {
    const d = distToPolyline(x, z, p);
    if (d < 2.6) tmp.lerp(PAL.path, smoothstep(2.6, 1.2, d + v * 0.6) * 0.85);
  }
  const dc = Math.hypot(x - POI.camp[0], z - POI.camp[1]);
  if (dc < 13) tmp.lerp(PAL.path, smoothstep(13, 6, dc + v * 3) * 0.5);
  // tiny per-face jitter for the painted facet look
  const j = Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
  tmp.offsetHSL(0, 0, (j - 0.5) * 0.02);
  return tmp;
}

export const terrainUniforms = {
  uTime: { value: 0 },
  uWaterLevel: { value: 0 },
  uCaustics: { value: 1 },
  uTideHigh: { value: 1 },
  uSkyRefl: { value: new THREE.Color(0.8, 0.8, 0.9) },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
};

export function patchTerrainShader(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, terrainUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
uniform float uTime; uniform float uWaterLevel; uniform float uCaustics; uniform vec3 uSunColor; uniform float uTideHigh; uniform vec3 uSkyRefl;
float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float caustic(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); float md = 8.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g = vec2(float(x),float(y));
    vec2 o = vec2(cHash(i+g), cHash(i+g+7.3));
    o = 0.5 + 0.5*sin(uTime*0.9 + 6.2831*o);
    md = min(md, length(g + o - f));
  }
  return md;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float depth = uWaterLevel - vWPos.y;
  float wet = (1.0 - smoothstep(0.0, 0.7, -depth)) * step(depth, 0.0);
  // everything the last high tide covered stays darker and glossy-ish (tide line)
  float mark = step(depth, 0.0) * (1.0 - smoothstep(uTideHigh - 0.15, uTideHigh + 0.1, vWPos.y));
  diffuseColor.rgb *= mix(1.0, 0.82, wet) * mix(1.0, 0.95, mark);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.98, 0.97), mark * 0.35);
  if (depth > 0.0) diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.9, 0.92), smoothstep(0.0, 3.0, depth));
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ // freshly uncovered sand is glossy: catches the low sun like the concept art
  float dR = uWaterLevel - vWPos.y;
  float wetR = (1.0 - smoothstep(0.0, 0.8, -dR)) * step(dR, 0.0);
  float markR = step(dR, 0.0) * (1.0 - smoothstep(uTideHigh - 0.15, uTideHigh + 0.1, vWPos.y));
  roughnessFactor = mix(roughnessFactor, 0.28, max(wetR, markR * 0.45));
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float depth = uWaterLevel - vWPos.y;
  if (depth > 0.02 && uCaustics > 0.0) {
    float c = caustic(vWPos.xz * 0.45); float c2 = caustic(vWPos.xz * 0.8 + 3.0);
    float k = pow(1.0 - c, 6.0) * 0.8 + pow(1.0 - c2, 8.0) * 0.5;
    float fade = smoothstep(0.0, 0.4, depth) * (1.0 - smoothstep(1.5, 6.0, depth));
    totalEmissiveRadiance += uSunColor * k * fade * 0.35 * uCaustics;
  }
  // wet sand mirrors the sky at grazing angles (sheen of a beach the tide just left)
  if (depth <= 0.0) {
    float wetS = (1.0 - smoothstep(0.0, 0.9, -depth));
    float markS = 1.0 - smoothstep(uTideHigh - 0.15, uTideHigh + 0.1, vWPos.y);
    float w = max(wetS, markS * 0.55);
    vec3 V = normalize(cameraPosition - vWPos);
    float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
    totalEmissiveRadiance += uSkyRefl * fres * w * 0.55;
  }
}`);
  };
}

export function buildTerrain(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'terrain';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.95, metalness: 0 });
  patchTerrainShader(mat);
  const CH = 44; // cells per chunk (fewer draw calls)
  const chunks = Math.ceil(N / CH);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3();
  const H = (i: number, j: number) => heights[j * V + i];
  for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) {
    const pos: number[] = [], col: number[] = [], nor: number[] = [];
    let minH = Infinity, maxH = -Infinity;
    const sn = new THREE.Vector3();
    const tri = (ax: number, az: number, ah: number, bx: number, bz: number, bh: number, cx: number, cz: number, ch: number) => {
      a.set(ax, ah, az); b.set(bx, bh, bz); c.set(cx, ch, cz);
      e1.subVectors(b, a); e2.subVectors(c, a); nn.crossVectors(e1, e2).normalize();
      if (nn.y < 0) nn.negate();
      pos.push(ax, ah, az, bx, bh, bz, cx, ch, cz);
      if (nn.y < 0.84) {
        // steep rock: one painted color per facet
        const color = faceColor((ax + bx + cx) / 3, (az + bz + cz) / 3, (ah + bh + ch) / 3, nn.y);
        for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b);
      } else {
        // gentle ground: smooth painted gradients (sand → grass, wet sand, paths)
        for (const [vx, vz, vh] of [[ax, az, ah], [bx, bz, bh], [cx, cz, ch]]) {
          const color = faceColor(vx, vz, vh, Math.max(nn.y, normalAt(vx, vz, sn).y));
          col.push(color.r, color.g, color.b);
        }
      }
      // painted look: gentle ground is softly shaded, steep rock keeps crisp facets
      const facetK = smoothstep(0.9, 0.72, nn.y) * 0.75 + 0.25;
      for (const [vx, vz] of [[ax, az], [bx, bz], [cx, cz]]) {
        normalAt(vx, vz, sn).lerp(nn, facetK).normalize();
        nor.push(sn.x, sn.y, sn.z);
      }
      minH = Math.min(minH, ah, bh, ch);
      maxH = Math.max(maxH, ah, bh, ch);
    };
    for (let j = cj * CH; j < Math.min(N, (cj + 1) * CH); j++) for (let i = ci * CH; i < Math.min(N, (ci + 1) * CH); i++) {
      const x0 = -WORLD.half + i * WORLD.cell, z0 = -WORLD.half + j * WORLD.cell;
      const x1 = x0 + WORLD.cell, z1 = z0 + WORLD.cell;
      tri(x0, z0, H(i, j), x0, z1, H(i, j + 1), x1, z0, H(i + 1, j));
      tri(x1, z0, H(i + 1, j), x0, z1, H(i, j + 1), x1, z1, H(i + 1, j + 1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    // deep chunks never cast meaningful shadows
    m.castShadow = maxH > 4;
    m.name = `chunk_${ci}_${cj}`;
    group.add(m);
  }
  const far = new THREE.Mesh(new THREE.RingGeometry(WORLD.half * 0.95, 4000, 64, 1), new THREE.MeshBasicMaterial({ color: 0x1e5a6e }));
  far.rotation.x = -Math.PI / 2;
  far.position.y = -16;
  group.add(far);
  return group;
}

/** Half-float height texture for the water shader (depth based color/foam). */
export function buildHeightTexture(size = 256): THREE.DataTexture {
  const data = new Uint16Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = -WORLD.half + (i / (size - 1)) * WORLD.half * 2;
    const z = -WORLD.half + (j / (size - 1)) * WORLD.half * 2;
    data[j * size + i] = THREE.DataUtils.toHalfFloat(heightAt(x, z));
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ground texture for the grass field: rgb = painted ground color (linear), a = grass density 0..1.
 * Grass grows on gentle, dry, non-sandy ground away from paths and the camp.
 */
export function buildGroundTexture(size = 512): THREE.DataTexture {
  const data = new Uint16Array(size * size * 4);
  const nrm = new THREE.Vector3();
  const H = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = -WORLD.half + (i / (size - 1)) * WORLD.half * 2;
    const z = -WORLD.half + (j / (size - 1)) * WORLD.half * 2;
    const h = heightAt(x, z);
    const ny = normalAt(x, z, nrm).y;
    const c = faceColor(x, z, h, ny);
    const sandLine = 2.6 + n.noise(x * 0.03, z * 0.03) * 0.7;
    let d = smoothstep(sandLine + 0.1, sandLine + 0.9, h) * smoothstep(0.78, 0.9, ny);
    for (const p of PATHS) { const dp = distToPolyline(x, z, p); if (dp < 3) d *= smoothstep(1.2, 3, dp); }
    d *= smoothstep(9, 14, Math.hypot(x - POI.camp[0], z - POI.camp[1]));
    d *= 0.75 + 0.25 * n2.noise(x * 0.05 + 3, z * 0.05);
    const k = (j * size + i) * 4;
    data[k] = H(c.r); data[k + 1] = H(c.g); data[k + 2] = H(c.b); data[k + 3] = H(clamp(d, 0, 1));
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
