// Endless archipelago around the starting island. Pure and deterministic (no Three.js): every island is decided
// by a hash of its grid cell, so the same place always has the same island, whichever way the player arrives.
import { Noise2D } from '../core/noise';
import { distToSegment, lerp, rng, smoothstep } from '../core/math';
import { WORLD } from './layout';
import { continentalness, continentHeight } from './continents';

export type Biome = 'praia' | 'bosque' | 'rochosa' | 'dunas';

export interface Isle {
  /** stable id, also used as the "discovered region" id */
  id: string;
  ci: number; cj: number;
  x: number; z: number;
  /** coast radius (m) */
  radius: number;
  /** height of the inland plateau above the beach (m) */
  peak: number;
  biome: Biome;
  /** praia only: ring-shaped island with a sea lagoon in the middle */
  atoll: boolean;
  seed: number;
  name: string;
  subtitle: string;
}

export const ARCHI = {
  /** grid cell size (m): roughly one island per cell */
  cell: 340,
  /** chance that a cell holds an island */
  density: 0.75,
  /** islands never come closer than this to the starting island's center (edge of their seabed slope) */
  homeClear: 230,
  /** beyond this radius from the origin the starting island's shape no longer matters */
  homeReach: 260,
  /** sandbars between neighbouring islands */
  linkChance: 0.35,
  sandbarTop: -0.8,
};

export const BIOME_INFO: Record<Biome, { label: string; subtitle: string }> = {
  praia: { label: 'praia', subtitle: 'areia clara e água rasa' },
  bosque: { label: 'bosque', subtitle: 'colinas verdes e madeira boa' },
  rochosa: { label: 'rochosa', subtitle: 'penhascos onde o vento não para' },
  dunas: { label: 'dunas', subtitle: 'dunas douradas e capim seco' },
};

const nA = new Noise2D(WORLD.seed + 101);
const nB = new Noise2D(WORLD.seed + 11); // same as terrain.ts n2: the open sea floor matches the starting island

/** Sea floor far from any island (identical to the starting island's far-sea formula). */
export const oceanFloor = (x: number, z: number) => -16 + nB.fbm(x * 0.02, z * 0.02, 3) * 1.0;

/** murmur3 finalizer: scrambles every bit so neighbouring (or mirrored) cells look unrelated */
const fmix = (h: number) => {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
const hashCell = (i: number, j: number, salt: number) => fmix(fmix(fmix(WORLD.seed * 911 + salt) ^ (i | 0)) ^ (j | 0));

const PREFIX: Record<Biome, string[]> = {
  praia: ['Ilhota', 'Atol', 'Banco', 'Ilha'],
  bosque: ['Ilha', 'Ilha', 'Mata'],
  rochosa: ['Rochedo', 'Ilha', 'Penedo'],
  dunas: ['Ilha', 'Areal', 'Dunas'],
};
const SUFFIX: Record<Biome, string[]> = {
  praia: ['das Conchas', 'dos Cocos', 'da Brisa', 'das Tartarugas', 'do Sol Poente', 'dos Corais', 'da Espuma', 'das Garças'],
  bosque: ['das Gaivotas', 'da Névoa', 'do Eco', 'das Samambaias', 'dos Papagaios', 'da Lua Cheia', 'do Musgo', 'das Copas Altas'],
  rochosa: ['do Vento Norte', 'do Farol Partido', 'dos Ventos', 'das Águias', 'da Pedra Lilás', 'do Trovão', 'dos Ecos Frios'],
  dunas: ['Dourada', 'do Sol Alto', 'das Miragens', 'do Capim Seco', 'da Areia Cantante', 'dos Lagartos'],
};
const FEMININE_PREFIX = new Set(['Ilhota', 'Ilha', 'Mata', 'Dunas']);

const isleCache = new Map<number, Isle | null>();
const cellKey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);

/** The island of grid cell (ci, cj), or null if that cell is open sea / too close to the starting island. */
export function isleAt(ci: number, cj: number): Isle | null {
  const key = cellKey(ci, cj);
  const cached = isleCache.get(key);
  if (cached !== undefined) return cached;
  const r = rng(hashCell(ci, cj, 1));
  let isle: Isle | null = null;
  if (r() < ARCHI.density) {
    const b = r();
    const biome: Biome = b < 0.35 ? 'bosque' : b < 0.65 ? 'praia' : b < 0.85 ? 'rochosa' : 'dunas';
    const [r0, r1] = { praia: [28, 62], bosque: [55, 110], rochosa: [45, 90], dunas: [60, 105] }[biome];
    const [p0, p1] = { praia: [1.2, 2.6], bosque: [8, 18], rochosa: [20, 38], dunas: [5, 11] }[biome];
    let radius = lerp(r0, r1, r());
    const peak = lerp(p0, p1, r());
    const S = ARCHI.cell;
    const x = (ci + 0.5) * S + (r() - 0.5) * S * 0.45;
    const z = (cj + 0.5) * S + (r() - 0.5) * S * 0.45;
    // keep the starting island's surroundings as they always were
    const room = Math.hypot(x, z) - ARCHI.homeClear;
    if (room / 1.45 < radius) radius = room / 1.45;
    // never on (or against) a continent; plenty along the coasts, few out in the open ocean
    const c = continentalness(x, z);
    const coastal = 0.3 + 0.7 * ((v: number) => (v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v)))((c + 1.1) / 0.75);
    if (continentHeight(x, z) > -9 || rng(hashCell(ci, cj, 9))() > coastal) radius = 0;
    else for (let k = 0; k < 6 && radius >= 24; k++) {
      const a = (k / 6) * Math.PI * 2;
      if (continentHeight(x + Math.cos(a) * radius * 1.35, z + Math.sin(a) * radius * 1.35) > -5) radius *= 0.7;
    }
    if (radius >= 24) {
      const seed = hashCell(ci, cj, 7) % 100000;
      const pre = PREFIX[biome][Math.floor(r() * PREFIX[biome].length)];
      let suf = SUFFIX[biome][Math.floor(r() * SUFFIX[biome].length)];
      if (suf === 'Dourada' && !FEMININE_PREFIX.has(pre)) suf = 'Dourado';
      const atoll = biome === 'praia' && radius > 40 && r() < 0.5;
      isle = {
        id: `ilha_${ci}_${cj}`, ci, cj, x, z, radius, peak, biome, atoll, seed,
        name: `${pre} ${suf}`,
        subtitle: atoll ? 'um anel de areia em volta de uma lagoa' : BIOME_INFO[biome].subtitle,
      };
    }
  }
  if (isleCache.size > 4000) isleCache.clear();
  isleCache.set(key, isle);
  return isle;
}

export const cellOf = (x: number, z: number): [number, number] => [Math.floor(x / ARCHI.cell), Math.floor(z / ARCHI.cell)];

/** Islands whose cell is within `ring` cells of the point (ring 1 → the 3×3 block). */
export function islesNear(x: number, z: number, ring = 1): Isle[] {
  const [ci, cj] = cellOf(x, z);
  const out: Isle[] = [];
  for (let j = cj - ring; j <= cj + ring; j++) for (let i = ci - ring; i <= ci + ring; i++) {
    const s = isleAt(i, j);
    if (s) out.push(s);
  }
  return out;
}

/** Normalised distance to an island's (wobbly) coast: < 1 on land, 1 at the waterline. */
export function isleT(s: Isle, x: number, z: number): number {
  const dx = x - s.x, dz = z - s.z;
  const th = Math.atan2(dz, dx);
  const o = s.seed * 0.013;
  const R = s.radius * (1 + 0.16 * nA.noise(Math.cos(th) * 1.3 + o, Math.sin(th) * 1.3 - o) + 0.07 * nA.noise(Math.cos(th) * 3.1 - o, Math.sin(th) * 3.1 + o * 2));
  return Math.hypot(dx, dz) / R;
}

const terrace = (h: number, step: number, sharp: number) => {
  const k = h / step;
  const f = Math.floor(k);
  return (f + smoothstep(0.5 - sharp, 0.5 + sharp, k - f)) * step;
};

/** Height of one island at (x, z), or -Infinity when the point is out of its reach. */
export function isleHeight(s: Isle, x: number, z: number): number {
  const t = isleT(s, x, z);
  if (t > 1.45) return -Infinity;
  const sea = lerp(-0.8, -16, smoothstep(0.97, 1.4, t)) + nB.fbm(x * 0.02, z * 0.02, 3);
  const land = 1 - smoothstep(0.62, 1.04, t);
  const o = s.seed * 0.37;
  let relief = 0;
  switch (s.biome) {
    case 'bosque': relief = s.peak * (0.75 + 0.45 * nA.fbm(x * 0.014 + o, z * 0.014, 4)) + nB.fbm(x * 0.05, z * 0.05, 2) * 1.2; break;
    case 'praia': relief = s.peak * (0.7 + 0.5 * nA.noise(x * 0.02 + o, z * 0.02)); break;
    case 'rochosa': relief = terrace(s.peak * (0.7 + 0.45 * nA.fbm(x * 0.012 + o, z * 0.012, 3)) * smoothstep(0.95, 0.35, t), 5, 0.12); break;
    case 'dunas': {
      // long dune ridges across the wind, softly rounded
      const w = x * 0.6 + z * 0.8 + nA.noise(x * 0.01 + o, z * 0.01) * 40;
      const ridge = 1 - Math.abs(Math.sin(w * 0.045));
      relief = s.peak * (0.55 + 0.25 * nA.noise(x * 0.015 + o, z * 0.015)) + ridge * ridge * 3.2;
      break;
    }
  }
  const inland = 2.6 + smoothstep(0.92, s.biome === 'rochosa' ? 0.5 : 0.35, t) * relief;
  let h = lerp(sea, inland, land);
  // beach shelf: soften the transition into the water (rocky isles keep steeper shores)
  if (s.biome !== 'rochosa') {
    const shore = smoothstep(1.04, 0.82, t);
    h = lerp(h, Math.min(h, lerp(-1.4, 2.8, shore)), smoothstep(0.72, 0.9, t) * (1 - smoothstep(1.04, 1.16, t)));
  }
  if (s.atoll) {
    // a sea lagoon in the middle: shallow turquoise water ringed by sand
    const lag = smoothstep(0.52, 0.34, t + nA.noise(x * 0.04 + o, z * 0.04) * 0.05);
    h = lerp(h, -1.6 + nB.noise(x * 0.06, z * 0.06) * 0.3, lag);
  }
  return h;
}

/** A sandbar between two points: a low ridge that only the low tide uncovers. */
export interface Link { ax: number; az: number; bx: number; bz: number }

const linkCache = new Map<number, Link[]>();
/** Sandbars that start in cell (ci, cj) (towards its east and south neighbours, plus the one from home). */
function linksOf(ci: number, cj: number): Link[] {
  const key = cellKey(ci, cj);
  const c = linkCache.get(key);
  if (c) return c;
  const out: Link[] = [];
  const a = isleAt(ci, cj);
  if (a) {
    for (const [di, dj, salt] of [[1, 0, 3], [0, 1, 5]] as const) {
      const b = isleAt(ci + di, cj + dj);
      if (b && rng(hashCell(ci, cj, salt))() < ARCHI.linkChance) out.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
    }
  }
  if (ci === 0 && cj === 0) {
    // the starting island always has one sandbar towards its nearest neighbour
    let best: Isle | null = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const s = isleAt(i, j);
      if (s && (!best || Math.hypot(s.x, s.z) < Math.hypot(best.x, best.z))) best = s;
    }
    if (best) {
      const d = Math.hypot(best.x, best.z);
      // start on the home beach (not across its tidal flats)
      out.push({ ax: (best.x / d) * 175, az: (best.z / d) * 175, bx: best.x, bz: best.z });
    }
  }
  if (linkCache.size > 4000) linkCache.clear();
  linkCache.set(key, out);
  return out;
}

/** Sandbars near a point. */
export function linksNear(x: number, z: number): Link[] {
  const [ci, cj] = cellOf(x, z);
  const out: Link[] = [];
  for (let j = cj - 2; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 1; i++) out.push(...linksOf(i, j));
  return out;
}

const SANDBAR_NOISE = new Noise2D(WORLD.seed + 202);
/** Height contributed by islands and sandbars (−Infinity where there are none). */
export function archipelagoHeight(x: number, z: number): number {
  let h = -Infinity;
  const [ci, cj] = cellOf(x, z);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const s = isleAt(i, j);
    if (s) { const v = isleHeight(s, x, z); if (v > h) h = v; }
  }
  for (const l of linksNear(x, z)) {
    const d = distToSegment(x, z, l.ax, l.az, l.bx, l.bz);
    if (d > 14) continue;
    const top = ARCHI.sandbarTop - 0.25 + SANDBAR_NOISE.noise(x * 0.05, z * 0.05) * 0.3;
    const v = lerp(oceanFloor(x, z), top, smoothstep(14, 4, d));
    if (v > h) h = v;
  }
  return h;
}

/** The island the point belongs to (on land or in its shallows), if any. */
export function isleOf(x: number, z: number, maxT = 1.15): Isle | null {
  let best: Isle | null = null, bt = maxT;
  for (const s of islesNear(x, z)) {
    const t = isleT(s, x, z);
    if (t < bt) { bt = t; best = s; }
  }
  return best;
}
