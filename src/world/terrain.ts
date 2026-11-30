import * as THREE from 'three';
import { Noise2D } from '../core/noise';
import { clamp, distToPolyline, distToSegment, lerp, smoothstep } from '../core/math';
import { DRAGON_CAVE, PATHS, POI, TIDE_POOLS, WORLD } from './layout';
import { ARCHI, archipelagoHeight, isleOf, oceanFloor, type Biome, type Isle } from './archipelago';
import { biomeWeights, continentalness, continentBlend, continentHeight, neckHeight } from './continents';
import { VOLCANO, volcanoWeight } from './knownWorld';

export type Surface = 'sand' | 'grass' | 'rock' | 'path' | 'water' | 'stone' | 'wood' | 'snow';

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

  // Dragon cave: a flat floor under the hollow hill and its apron
  const dd = dist(x, z, DRAGON_CAVE.center);
  if (dd < DRAGON_CAVE.radius + DRAGON_CAVE.wall + 10) h = lerp(h, DRAGON_CAVE.floor, smoothstep(DRAGON_CAVE.radius + DRAGON_CAVE.wall + 10, DRAGON_CAVE.radius + DRAGON_CAVE.wall + 1, dd));
  // Camp: a flat sandy terrace
  h = lerp(h, 3.0, smoothstep(20, 11, dist(x, z, POI.camp)));
  // Paths flatten slightly
  for (const p of PATHS) {
    const d = distToPolyline(x, z, p);
    if (d < 4) h = lerp(h, h - 0.15, smoothstep(4, 1, d));
  }
  return h;
}

/**
 * The whole endless world: the hand-shaped starting island near the origin, the open sea floor and the
 * procedural archipelago around it (see archipelago.ts).
 */
export function worldHeight(x: number, z: number): number {
  let h = x * x + z * z < ARCHI.homeReach * ARCHI.homeReach ? islandHeight(x, z) : oceanFloor(x, z);
  // the continents (the home one joins the island's north shore through an isthmus: see continents.ts)
  const cb = continentBlend(x, z);
  if (cb > 0) { const ch = continentHeight(x, z); if (ch > h) h = cb >= 1 ? ch : lerp(h, ch, cb); }
  // …but the isthmus itself runs right into the island's north shore, so they are one piece of land
  if (cb < 1) { const nh = neckHeight(x, z); if (nh > h) h = nh; }
  const a = archipelagoHeight(x, z);
  return a > h ? a : h;
}

// ---- Height chunks generated on demand; sampling matches the rendered triangles ----
/** cells per chunk side (2 m cells → 64 m chunks); vertices sit on even meters, like the old fixed grid */
export const CHUNK_CELLS = 32;
const CV = CHUNK_CELLS + 1;
export const CHUNK_M = CHUNK_CELLS * WORLD.cell;
const MAX_CHUNKS = 2600; // ≈ 11 MB of heights
const store = new Map<number, Float32Array>();
export const chunkKey = (ci: number, cj: number) => (ci + 32768) * 65536 + (cj + 32768);
let lastKey = -1;
let lastArr: Float32Array | null = null;

/** Vertex heights of chunk (ci, cj): CV × CV, generated (and cached) on first use. */
export function chunkHeights(ci: number, cj: number): Float32Array {
  const key = chunkKey(ci, cj);
  if (key === lastKey && lastArr) return lastArr;
  let a = store.get(key);
  if (!a) {
    a = new Float32Array(CV * CV);
    const x0 = ci * CHUNK_M, z0 = cj * CHUNK_M;
    for (let j = 0; j < CV; j++) for (let i = 0; i < CV; i++) a[j * CV + i] = worldHeight(x0 + i * WORLD.cell, z0 + j * WORLD.cell);
    if (store.size >= MAX_CHUNKS) {
      // forget the oldest chunks (they are regenerated identically if the player comes back)
      let k = 0;
      for (const old of store.keys()) { store.delete(old); if (++k >= 400) break; }
    }
    store.set(key, a);
  }
  lastKey = key; lastArr = a;
  return a;
}
export const hasChunk = (ci: number, cj: number) => store.has(chunkKey(ci, cj));
export const cachedChunks = () => store.size;

export function heightAt(x: number, z: number): number {
  const fx = x / WORLD.cell, fz = z / WORLD.cell;
  const gi = Math.floor(fx), gj = Math.floor(fz);
  const ci = Math.floor(gi / CHUNK_CELLS), cj = Math.floor(gj / CHUNK_CELLS);
  const a = chunkHeights(ci, cj);
  const i = gi - ci * CHUNK_CELLS, j = gj - cj * CHUNK_CELLS;
  const u = fx - gi, v = fz - gj;
  const h00 = a[j * CV + i], h10 = a[j * CV + i + 1];
  const h01 = a[(j + 1) * CV + i], h11 = a[(j + 1) * CV + i + 1];
  // triangulation: (00,01,10) and (10,01,11) — must match the chunk meshes
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

/** Cheap height for maps and far textures: exact where the chunk is cached, the analytic shape elsewhere. */
export function peekHeight(x: number, z: number): number {
  const ci = Math.floor(x / CHUNK_M), cj = Math.floor(z / CHUNK_M);
  return store.has(chunkKey(ci, cj)) ? heightAt(x, z) : worldHeight(x, z);
}
export function normalAt(x: number, z: number, out = new THREE.Vector3()) {
  const e = 0.6;
  const hl = heightAt(x - e, z), hr = heightAt(x + e, z), hd = heightAt(x, z - e), hu = heightAt(x, z + e);
  return out.set(hl - hr, 2 * e, hd - hu).normalize();
}

// ---- Painted palette ----
const C = (hex: number) => new THREE.Color(hex);
const CAVE_FLOOR = new THREE.Color(0x8a7a86);
const PAL = {
  sandLight: C(0xf7e7cf), sand: C(0xefd8b4), sandWet: C(0xdcc6a2), sandDeep: C(0x9fb5a2),
  grass: C(0x86b36a), grassLight: C(0xaecb72), forest: C(0x5a8f58),
  rock: C(0xbcb0aa), rockDark: C(0xa0949c), rockLight: C(0xd6cabe), path: C(0xd9bd94),
  seabed: C(0x8fb8a6), algae: C(0x8aa06a),
};

/** Biome palettes for the new islands (same art direction: sand/peach, moss green, lilac rock). */
const BPAL: Record<Biome, { grass: THREE.Color; grassLight: THREE.Color; forest: THREE.Color; sand: THREE.Color; sandLight: THREE.Color; rock: THREE.Color }> = {
  bosque: { grass: C(0x7eae66), grassLight: C(0xa6c870), forest: C(0x4f8a56), sand: C(0xefd8b4), sandLight: C(0xf7e7cf), rock: C(0xb8acaa) },
  praia: { grass: C(0x9cc274), grassLight: C(0xc2d684), forest: C(0x76a860), sand: C(0xf6e4c6), sandLight: C(0xfdf2e0), rock: C(0xc4b8b0) },
  rochosa: { grass: C(0x8aa872), grassLight: C(0xa9bd80), forest: C(0x6b8f62), sand: C(0xe6d0b0), sandLight: C(0xf0e0c8), rock: C(0xaea0b4) },
  dunas: { grass: C(0xb4b46a), grassLight: C(0xd2c784), forest: C(0x93a05e), sand: C(0xf1cf98), sandLight: C(0xf9e2b6), rock: C(0xc9ad94) },
};
const HOME_R2 = 235 * 235;
const isleFor = (x: number, z: number): Isle | null => (x * x + z * z < HOME_R2 ? null : isleOf(x, z, 1.5));
/** a point of a continent (not the starting island, not one of the small islands) */
const onContinent = (x: number, z: number, isle: Isle | null) => !isle && x * x + z * z >= HOME_R2 && continentalness(x, z) > -0.32;

/** Continent palettes: the same art direction (painted, lilac shadows), one per biome. */
const CPAL = {
  grass: C(0x8fb86a), grassLight: C(0xb4cf74), forest: C(0x4f8752), forestDeep: C(0x3f7449),
  desert: C(0xf0cb92), desertLight: C(0xf8dfb0), desertRed: C(0xe6a979),
  snow: C(0xf1f2f8), snowShade: C(0xd8d4ea), pebble: C(0xc8c2cf),
  rock: C(0xb3a7b8), rockHigh: C(0xc9c0cf),
  basalt: C(0x6e6074), ash: C(0x9a8f9c), ashLight: C(0xb9aeb6), ember: C(0xd8704e),
};
const tmpC = new THREE.Color();
function contColor(x: number, z: number, h: number, ny: number): THREE.Color {
  const v = n2.noise(x * 0.09, z * 0.09), v2 = n.noise(x * 0.025 + 40, z * 0.025);
  const w = biomeWeights(x, z);
  const sandLine = 2.6 + n.noise(x * 0.03, z * 0.03) * 0.7 + w.deserto * 99;
  if (h < -2.5) tmp.copy(PAL.seabed).lerp(PAL.sandDeep, smoothstep(-2.5, -8, h));
  else if (h < sandLine && w.deserto < 0.5) {
    // beach: sand, or grey-lilac pebbles on the cold coasts
    tmp.copy(PAL.sand).lerp(PAL.sandLight, clamp(0.5 + v * 0.6, 0, 1)).lerp(CPAL.pebble, w.gelo * 0.85);
    if (h < 0.6) tmp.lerp(PAL.sandWet, smoothstep(0.6, -0.8, h) * 0.5);
    if (h < -1.2) tmp.lerp(PAL.seabed, smoothstep(-1.2, -2.5, h));
  } else {
    tmp.copy(CPAL.grass).lerp(CPAL.grassLight, clamp(0.45 + v * 0.7 + v2 * 0.4, 0, 1));
    tmp.lerp(CPAL.forest, w.floresta * (0.55 + v2 * 0.3)).lerp(CPAL.forestDeep, w.floresta * smoothstep(0.2, 0.7, v2) * 0.4);
    tmp.lerp(PAL.sand, smoothstep(sandLine + 1.1, sandLine, h) * 0.75);
    if (w.deserto > 0) tmpC.copy(CPAL.desert).lerp(CPAL.desertLight, clamp(0.5 + v * 0.5 + v2 * 0.3, 0, 1)).lerp(CPAL.desertRed, smoothstep(0.3, 0.8, v2) * 0.4), tmp.lerp(tmpC, w.deserto);
    if (w.gelo > 0) tmpC.copy(CPAL.snow).lerp(CPAL.snowShade, clamp(0.35 - v * 0.6, 0, 1)), tmp.lerp(tmpC, w.gelo);
    // mountains: bare lilac stone up high, snow caps above ~48 m whatever the climate
    if (w.montanha > 0) tmp.lerp(CPAL.rock, w.montanha * smoothstep(14, 32, h) * 0.85);
  }
  let rockT = smoothstep(0.82, 0.6, ny);
  if (rockT > 0) {
    tmpRock.copy(CPAL.rock).lerp(v > 0 ? PAL.rockLight : PAL.rockDark, Math.abs(v));
    tmp.lerp(tmpRock, rockT * (1 - w.gelo * 0.5));
  }
  // the volcano: dark lilac basalt and grey ash (never black), a warm glow of embers down in the crater
  const vw = volcanoWeight(x, z);
  if (vw > 0) {
    tmpC.copy(CPAL.basalt).lerp(CPAL.ash, clamp(0.5 + v * 0.6, 0, 1) * 0.55);
    if (h > 60) tmpC.lerp(CPAL.ashLight, smoothstep(60, 95, h) * 0.5);
    tmp.lerp(tmpC, vw);
    const dc = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (dc < VOLCANO.rim * 0.8) tmp.lerp(CPAL.ember, smoothstep(VOLCANO.rim * 0.8, VOLCANO.rim * 0.35, dc) * 0.75);
    return tmp;
  }
  const snowCap = smoothstep(44, 56, h + v * 4);
  if (snowCap > 0) tmp.lerp(tmpC.copy(CPAL.snow).lerp(CPAL.snowShade, clamp(0.4 - v, 0, 1) * 0.6), snowCap * (ny > 0.55 ? 1 : 0.6));
  const j = Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
  tmp.offsetHSL(0, 0, (j - 0.5) * 0.02);
  return tmp;
}

/** Height where sand turns into grass (biome aware). Dunes are sand except for a few grassy hollows. */
function sandLineAt(x: number, z: number, isle: Isle | null): number {
  const base = 2.6 + n.noise(x * 0.03, z * 0.03) * 0.7;
  if (!isle) return base;
  if (isle.biome === 'dunas') return n2.noise(x * 0.02 + 5, z * 0.02) > 0.35 ? base + 1 : 999;
  if (isle.biome === 'praia') return base + 0.4;
  return base;
}

/** What kind of ground a procedural island has at a point (where trees, palms or rocks can grow). */
export function isleGround(isle: Isle, x: number, z: number, h: number, ny: number): 'sand' | 'grass' | 'rock' {
  if (ny < 0.8) return 'rock';
  if (isle.biome === 'rochosa' && h > 10 && ny < 0.9) return 'rock';
  return h < sandLineAt(x, z, isle) ? 'sand' : 'grass';
}

export function surfaceAt(x: number, z: number, waterLevel: number): Surface {
  const h = heightAt(x, z);
  if (h < waterLevel - 0.12) return 'water';
  const ny = normalAt(x, z).y;
  if (ny < 0.72) return 'rock';
  const isle = isleFor(x, z);
  if (onContinent(x, z, isle)) {
    const w = biomeWeights(x, z);
    if (volcanoWeight(x, z) > 0.5) return 'rock';
    if (h < 2.6) return w.gelo > 0.5 ? 'stone' : 'sand'; // cold coasts are pebbles
    if (w.gelo > 0.5 || h > 50) return 'snow';
    if (w.deserto > 0.5) return 'sand';
    return w.montanha > 0.5 && h > 20 ? 'rock' : 'grass';
  }
  if (!isle) for (const p of PATHS) if (distToPolyline(x, z, p) < 2.2) return 'path';
  if (isle?.biome === 'rochosa' && h > 9 && ny < 0.86) return 'rock';
  if (h < sandLineAt(x, z, isle)) return 'sand';
  return 'grass';
}

const tmp = new THREE.Color();
const tmpRock = new THREE.Color();
/** Painted ground color (the returned Color is shared: copy it). */
export function faceColor(x: number, z: number, h: number, ny: number): THREE.Color {
  if (x * x + z * z < HOME_R2) return homeColor(x, z, h, ny);
  const isle = isleOf(x, z, 1.5);
  if (onContinent(x, z, isle)) return contColor(x, z, h, ny);
  return isleColor(x, z, h, ny, isle);
}

function isleColor(x: number, z: number, h: number, ny: number, isle: Isle | null): THREE.Color {
  const v = n2.noise(x * 0.09, z * 0.09);
  const v2 = n.noise(x * 0.025 + 40, z * 0.025);
  const P = BPAL[isle?.biome ?? 'praia'];
  const sandLine = sandLineAt(x, z, isle);
  if (h < -2.5) tmp.copy(PAL.seabed).lerp(PAL.sandDeep, smoothstep(-2.5, -8, h));
  else if (h < sandLine) {
    tmp.copy(P.sand).lerp(P.sandLight, clamp(0.5 + v * 0.6, 0, 1));
    if (isle?.biome === 'dunas') tmp.lerp(P.sandLight, smoothstep(4, 12, h) * 0.5 * (0.5 + v2 * 0.5)); // sunlit crests
    if (h < 0.6) tmp.lerp(PAL.sandWet, smoothstep(0.6, -0.8, h) * 0.5);
    if (h < -1.2) tmp.lerp(PAL.seabed, smoothstep(-1.2, -2.5, h));
  } else {
    tmp.copy(P.grass).lerp(P.grassLight, clamp(0.45 + v * 0.7 + v2 * 0.4, 0, 1));
    if (isle?.biome === 'bosque') tmp.lerp(P.forest, smoothstep(0.1, 0.6, v2) * 0.6);
    tmp.lerp(P.sand, smoothstep(sandLine + 1.1, sandLine, h) * 0.75);
  }
  // rock on steep faces; rocky isles also show bare stone on their high terraces
  let rockT = smoothstep(0.82, 0.6, ny);
  if (isle?.biome === 'rochosa') rockT = Math.max(rockT, smoothstep(10, 16, h) * smoothstep(0.97, 0.85, ny) * 0.8);
  if (rockT > 0) {
    tmpRock.copy(P.rock).lerp(v > 0 ? PAL.rockLight : PAL.rockDark, Math.abs(v));
    tmp.lerp(tmpRock, rockT);
  }
  const j = Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
  tmp.offsetHSL(0, 0, (j - 0.5) * 0.02);
  return tmp;
}

function homeColor(x: number, z: number, h: number, ny: number): THREE.Color {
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
  const dcv = Math.hypot(x - DRAGON_CAVE.center[0], z - DRAGON_CAVE.center[1]);
  if (dcv < DRAGON_CAVE.radius + 3) tmp.copy(CAVE_FLOOR).lerp(PAL.path, clamp(0.35 + v * 0.5, 0, 1) * 0.2).lerp(PAL.rock, smoothstep(DRAGON_CAVE.radius - 4, DRAGON_CAVE.radius + 3, dcv) * 0.4);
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

// ---- Meshes built by the streamer (terrainStream.ts) ----
export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.95, metalness: 0 });
  patchTerrainShader(mat);
  return mat;
}

export interface ChunkGeo { geo: THREE.BufferGeometry | null; minH: number; maxH: number }

const SKIRT = 3;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3(), _nn = new THREE.Vector3(), _sn = new THREE.Vector3();

/**
 * Full-detail chunk (2 m cells) in world coordinates, painted like the original island, with short skirts
 * around its border that hide cracks against the coarser far tiles. Deep open-sea chunks are skipped
 * unless `keepDeep` (the ones right around the player, for diving).
 */
export function buildNearChunk(ci: number, cj: number, keepDeep: boolean): ChunkGeo {
  const a = chunkHeights(ci, cj);
  let minH = Infinity, maxH = -Infinity;
  for (let k = 0; k < a.length; k++) { const h = a[k]; if (h < minH) minH = h; if (h > maxH) maxH = h; }
  if (!keepDeep && maxH < -6) return { geo: null, minH, maxH };
  const cell = WORLD.cell, x0 = ci * CHUNK_M, z0 = cj * CHUNK_M;
  // per-vertex smoothed normal and gentle-ground color (computed once, shared by the triangles around it)
  const vn = new Float32Array(CV * CV * 3), vc = new Float32Array(CV * CV * 3);
  for (let j = 0; j < CV; j++) for (let i = 0; i < CV; i++) {
    const k = (j * CV + i) * 3, x = x0 + i * cell, z = z0 + j * cell;
    normalAt(x, z, _sn);
    vn[k] = _sn.x; vn[k + 1] = _sn.y; vn[k + 2] = _sn.z;
    const fc = faceColor(x, z, a[j * CV + i], Math.max(0.84, _sn.y));
    vc[k] = fc.r; vc[k + 1] = fc.g; vc[k + 2] = fc.b;
  }
  const nTri = CHUNK_CELLS * CHUNK_CELLS * 2 + 4 * CHUNK_CELLS * 4;
  const pos = new Float32Array(nTri * 9), col = new Float32Array(nTri * 9), nor = new Float32Array(nTri * 9);
  let p = 0;
  const put = (x: number, y: number, z: number, r: number, g: number, b: number, nx: number, ny: number, nz: number) => {
    pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
    col[p] = r; col[p + 1] = g; col[p + 2] = b;
    nor[p] = nx; nor[p + 1] = ny; nor[p + 2] = nz;
    p += 3;
  };
  const tri = (i0: number, j0: number, i1: number, j1: number, i2: number, j2: number) => {
    const v0 = j0 * CV + i0, v1 = j1 * CV + i1, v2 = j2 * CV + i2;
    _a.set(x0 + i0 * cell, a[v0], z0 + j0 * cell); _b.set(x0 + i1 * cell, a[v1], z0 + j1 * cell); _c.set(x0 + i2 * cell, a[v2], z0 + j2 * cell);
    _e1.subVectors(_b, _a); _e2.subVectors(_c, _a); _nn.crossVectors(_e1, _e2).normalize();
    if (_nn.y < 0) _nn.negate();
    const steep = _nn.y < 0.84;
    let fr = 0, fg = 0, fb = 0;
    if (steep) {
      // steep rock: one painted color per facet
      const fc = faceColor((_a.x + _b.x + _c.x) / 3, (_a.z + _b.z + _c.z) / 3, (_a.y + _b.y + _c.y) / 3, _nn.y);
      fr = fc.r; fg = fc.g; fb = fc.b;
    }
    // painted look: gentle ground is softly shaded, steep rock keeps crisp facets
    const facetK = smoothstep(0.9, 0.72, _nn.y) * 0.75 + 0.25;
    const vert = (v: number, P: THREE.Vector3) => {
      const k = v * 3;
      _sn.set(vn[k], vn[k + 1], vn[k + 2]).lerp(_nn, facetK).normalize();
      if (steep) put(P.x, P.y, P.z, fr, fg, fb, _sn.x, _sn.y, _sn.z);
      else put(P.x, P.y, P.z, vc[k], vc[k + 1], vc[k + 2], _sn.x, _sn.y, _sn.z);
    };
    vert(v0, _a); vert(v1, _b); vert(v2, _c);
  };
  for (let j = 0; j < CHUNK_CELLS; j++) for (let i = 0; i < CHUNK_CELLS; i++) {
    tri(i, j, i, j + 1, i + 1, j);
    tri(i + 1, j, i, j + 1, i + 1, j + 1);
  }
  // skirts: a vertical strip hanging below each border edge (both windings)
  const skirtSeg = (i0: number, j0: number, i1: number, j1: number) => {
    const v0 = j0 * CV + i0, v1 = j1 * CV + i1;
    const xa = x0 + i0 * cell, za = z0 + j0 * cell, xb = x0 + i1 * cell, zb = z0 + j1 * cell;
    const ya = a[v0], yb = a[v1];
    const k0 = v0 * 3, k1 = v1 * 3;
    const q: [number, number, number, number][] = [[xa, ya, za, k0], [xb, yb, zb, k1], [xa, ya - SKIRT, za, k0], [xb, yb - SKIRT, zb, k1]];
    for (const order of [[0, 1, 2], [2, 1, 3], [0, 2, 1], [2, 3, 1]]) for (const o of order) {
      const [x, y, z, k] = q[o];
      put(x, y, z, vc[k], vc[k + 1], vc[k + 2], vn[k], vn[k + 1], vn[k + 2]);
    }
  };
  for (let k = 0; k < CHUNK_CELLS; k++) {
    skirtSeg(k, 0, k + 1, 0);
    skirtSeg(k, CHUNK_CELLS, k + 1, CHUNK_CELLS);
    skirtSeg(0, k, 0, k + 1);
    skirtSeg(CHUNK_CELLS, k, CHUNK_CELLS, k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  return { geo: g, minH, maxH };
}

// ---- Far tiles: 256 m, 8 m cells, flat facets; open sea floor is skipped (the deep water hides it) ----
export const FAR_CELLS = 32;
export const FAR_STEP = 8;
export const FAR_M = FAR_CELLS * FAR_STEP;
/** far cells per near chunk side */
const FAR_PER_CHUNK = CHUNK_M / FAR_STEP;
export const CHUNKS_PER_TILE = FAR_M / CHUNK_M;

export interface FarData {
  /** 18 floats per kept cell (2 triangles) for position / color / normal */
  pos: Float32Array; col: Float32Array; nor: Float32Array;
  /** which near chunk of the tile (0..15) each kept cell belongs to */
  chunk: Uint8Array;
  count: number;
}

export function buildFarData(ti: number, tj: number): FarData {
  const V = FAR_CELLS + 1;
  const x0 = ti * FAR_M, z0 = tj * FAR_M;
  const hs = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = x0 + i * FAR_STEP, z = z0 + j * FAR_STEP;
    hs[j * V + i] = peekHeight(x, z);
  }
  const max = FAR_CELLS * FAR_CELLS;
  const pos = new Float32Array(max * 18), col = new Float32Array(max * 18), nor = new Float32Array(max * 18), chunk = new Uint8Array(max);
  let c = 0;
  for (let j = 0; j < FAR_CELLS; j++) for (let i = 0; i < FAR_CELLS; i++) {
    const h00 = hs[j * V + i], h10 = hs[j * V + i + 1], h01 = hs[(j + 1) * V + i], h11 = hs[(j + 1) * V + i + 1];
    if (Math.max(h00, h10, h01, h11) < -6) continue;
    const xa = x0 + i * FAR_STEP, za = z0 + j * FAR_STEP, xb = xa + FAR_STEP, zb = za + FAR_STEP;
    let o = c * 18;
    for (let t = 0; t < 2; t++) {
      if (t === 0) { _a.set(xa, h00, za); _b.set(xa, h01, zb); _c.set(xb, h10, za); }
      else { _a.set(xb, h10, za); _b.set(xa, h01, zb); _c.set(xb, h11, zb); }
      _e1.subVectors(_b, _a); _e2.subVectors(_c, _a); _nn.crossVectors(_e1, _e2).normalize();
      const fc = faceColor((_a.x + _b.x + _c.x) / 3, (_a.z + _b.z + _c.z) / 3, (_a.y + _b.y + _c.y) / 3, _nn.y);
      for (const P of [_a, _b, _c]) {
        pos[o] = P.x; pos[o + 1] = P.y; pos[o + 2] = P.z;
        col[o] = fc.r; col[o + 1] = fc.g; col[o + 2] = fc.b;
        nor[o] = _nn.x; nor[o + 1] = _nn.y; nor[o + 2] = _nn.z;
        o += 3;
      }
    }
    chunk[c] = Math.floor(j / FAR_PER_CHUNK) * CHUNKS_PER_TILE + Math.floor(i / FAR_PER_CHUNK);
    c++;
  }
  return { pos, col, nor, chunk, count: c };
}

/** Geometry of a far tile without the cells covered by near chunks (`hole(localChunk)`). */
export function farGeometry(d: FarData, hole: (localChunk: number) => boolean): THREE.BufferGeometry | null {
  let kept = 0;
  for (let c = 0; c < d.count; c++) if (!hole(d.chunk[c])) kept++;
  if (!kept) return null;
  const pos = new Float32Array(kept * 18), col = new Float32Array(kept * 18), nor = new Float32Array(kept * 18);
  let o = 0;
  for (let c = 0; c < d.count; c++) {
    if (hole(d.chunk[c])) continue;
    pos.set(d.pos.subarray(c * 18, c * 18 + 18), o);
    col.set(d.col.subarray(c * 18, c * 18 + 18), o);
    nor.set(d.nor.subarray(c * 18, c * 18 + 18), o);
    o += 18;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  return g;
}

// ---- Samples for the rolling textures of the water and the grass (rollingField.ts) ----
/** Water depth texture: the height of the ground. */
export function waterSample(x: number, z: number, out: Float32Array) { out[0] = peekHeight(x, z); }

const _gn = new THREE.Vector3();
/**
 * Grass field texel: rgb = painted ground color (linear), a = grass density 0..1, out[4] = ground height.
 * Grass grows on gentle, dry, non-sandy ground away from paths and the camp.
 */
export function groundSample(x: number, z: number, out: Float32Array) {
  const h = heightAt(x, z);
  const ny = normalAt(x, z, _gn).y;
  const c = faceColor(x, z, h, ny);
  out[0] = c.r; out[1] = c.g; out[2] = c.b;
  const isle = isleFor(x, z);
  const sandLine = sandLineAt(x, z, isle);
  let d = smoothstep(sandLine + 0.1, sandLine + 0.9, h) * smoothstep(0.78, 0.9, ny);
  if (onContinent(x, z, isle)) {
    const w = biomeWeights(x, z);
    d *= (1 - smoothstep(0.15, 0.55, w.deserto)) * (1 - smoothstep(0.15, 0.55, w.gelo)) * (1 - w.montanha * smoothstep(14, 30, h)) * (1 - smoothstep(40, 48, h));
  } else if (!isle) {
    if (d > 0) for (const p of PATHS) { const dp = distToPolyline(x, z, p); if (dp < 3) d *= smoothstep(1.2, 3, dp); }
    d *= smoothstep(9, 14, Math.hypot(x - POI.camp[0], z - POI.camp[1]));
    d *= smoothstep(DRAGON_CAVE.radius + DRAGON_CAVE.wall, DRAGON_CAVE.radius + DRAGON_CAVE.wall + 3, Math.hypot(x - DRAGON_CAVE.center[0], z - DRAGON_CAVE.center[1]));
  } else if (isle.biome === 'rochosa') d *= 1 - smoothstep(10, 16, h) * 0.85;
  else if (isle.biome === 'dunas') d *= 0.6;
  d *= 0.75 + 0.25 * n2.noise(x * 0.05 + 3, z * 0.05);
  out[3] = clamp(d, 0, 1);
  out[4] = h;
}

/** What the illustrated map draws at a point: 0 small island / start island, 1 campo, 2 floresta, 3 deserto, 4 gelo,
 *  5 montanha, 6 vulcão. (Only the land matters; the sea is decided by the height.) */
export function mapBiomeAt(x: number, z: number): number {
  const isle = isleFor(x, z);
  if (!onContinent(x, z, isle)) return 0;
  if (volcanoWeight(x, z) > 0.5) return 6;
  const w = biomeWeights(x, z);
  if (w.montanha > 0.55) return 5;
  if (w.gelo > 0.5) return 4;
  if (w.deserto > 0.5) return 3;
  if (w.floresta > 0.5) return 2;
  return 1;
}
