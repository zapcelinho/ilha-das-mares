// Continents: the starting island is the coastal tip (a peninsula) of a big continent to the north; around the
// island the sea stays open with small islands; farther out (from ~2 km) other continents. Biomes are mixed like in
// Minecraft (patches from a climate noise), mild near the start. Pure and deterministic (no Three.js): tested in
// tests/continents.test.ts. North is −z (the compass's N), east is +x.
import { Noise2D } from '../core/noise';
import { clamp, distToPolyline, lerp, smoothstep } from '../core/math';
import { WORLD } from './layout';
import { VOLCANO, carveWater, knownPlaceAt, knownWeights, volcanoHeight } from './knownWorld';

export type ContBiome = 'campo' | 'floresta' | 'deserto' | 'gelo' | 'montanha';

const nW = new Noise2D(WORLD.seed + 501); // coastline wobble
const nC = new Noise2D(WORLD.seed + 502); // far continents
const nT = new Noise2D(WORLD.seed + 503); // temperature
const nM = new Noise2D(WORLD.seed + 504); // moisture
const nH = new Noise2D(WORLD.seed + 505); // hills
const nR = new Noise2D(WORLD.seed + 506); // ridges (mountain shapes)
const nK = new Noise2D(WORLD.seed + 507); // where mountain ranges are
const nD = new Noise2D(WORLD.seed + 508); // dunes

export const CONT = {
  /** the home continent: an oval of land north of the starting island (centre and radii, m) */
  home: { x: -150, z: -2150, rx: 1900, rz: 1550 },
  /** the isthmus from the island's north shore up to the continent */
  neck: [[4, -140], [-10, -290], [14, -440], [-6, -620], [0, -760]] as [number, number][],
  neckWidth: 95,
  /** open sea kept around the island's south, east and west (m from the origin) */
  homeSea: 640,
  /** no other continent closer than this to the origin (m) */
  farStart: 2300,
  /** size of the far-continent pattern (m) */
  scale: 3600,
  /** the island's own terrain rules inside this radius; the continent fades in beyond it */
  islandInner: 150, islandOuter: 205,
};

/**
 * Continentalness: > 0 on a continent (0 at its coastline), < 0 at sea (about −0.3 at the edge of the shelf).
 */
export function continentalness(x: number, z: number): number {
  const w = nW.fbm(x / 520, z / 520, 3) * 0.2;
  const hc = CONT.home;
  const eo = Math.hypot((x - hc.x) / hc.rx, (z - hc.z) / hc.rz);
  const home = 0.55 * (1 - eo) + w;
  const r = Math.hypot(x, z);
  let far = nC.fbm(x / CONT.scale + 11.3, z / CONT.scale - 4.7, 4) * 1.5 - 0.16 + w;
  far -= 2 * smoothstep(CONT.farStart + 200, CONT.farStart - 300, r);
  let c = Math.max(home, far);
  // the island's sea: open water to the south, east and west of the starting island
  const north = smoothstep(0.1, -0.5, z / Math.max(r, 1)); // 1 straight north, 0 to the sides and south
  const seaMask = smoothstep(CONT.homeSea + 140, CONT.homeSea - 140, r) * (1 - north);
  c = lerp(c, Math.min(c, -0.45), seaMask);
  // the isthmus joining the island to the continent
  const dn = distToPolyline(x, z, CONT.neck);
  const neck = 0.3 * (1 - dn / (CONT.neckWidth * (1 + w * 1.5))) - 0.02;
  return Math.max(c, neck);
}

/** temperature and moisture, roughly −1..1 each; pulled towards mild near the start */
export function climate(x: number, z: number): { temp: number; moist: number } {
  let temp = nT.fbm(x / 1500 + 3.1, z / 1500 - 1.7, 3) * 1.6;
  let moist = nM.fbm(x / 1150 - 6.2, z / 1150 + 2.4, 3) * 1.6;
  const mild = smoothstep(1500, 600, Math.hypot(x, z + 500));
  temp = lerp(temp, 0.02, mild);
  moist = lerp(moist, 0.18, mild);
  return { temp, moist };
}

/** how mountainous a place is (0..1): mountain ranges come and go in wide bands */
export const mountainness = (x: number, z: number) =>
  smoothstep(0.12, 0.42, nK.fbm(x / 1700 - 2.3, z / 1700 + 8.1, 3) * 1.4) * smoothstep(900, 1500, Math.hypot(x, z + 300));

/** 1 on the hand-drawn home continent (knownWorld.ts), 0 on the procedural rest of the world */
export function homeK(x: number, z: number): number {
  const hc = CONT.home;
  return smoothstep(1.25, 1.0, Math.hypot((x - hc.x) / hc.rx, (z - hc.z) / hc.rz));
}

export interface BiomeWeights { gelo: number; deserto: number; montanha: number; floresta: number }
export function biomeWeights(x: number, z: number): BiomeWeights {
  const k = homeK(x, z);
  if (k >= 1) return knownWeights(x, z);
  const { temp, moist } = climate(x, z);
  const w = {
    gelo: smoothstep(-0.22, -0.36, temp),
    deserto: smoothstep(0.22, 0.36, temp) * smoothstep(0.1, -0.06, moist),
    montanha: mountainness(x, z),
    floresta: smoothstep(0.1, 0.3, moist),
  };
  if (k > 0) {
    const kw = knownWeights(x, z);
    w.gelo = lerp(w.gelo, kw.gelo, k); w.deserto = lerp(w.deserto, kw.deserto, k);
    w.montanha = lerp(w.montanha, kw.montanha, k); w.floresta = lerp(w.floresta, kw.floresta, k);
  }
  return w;
}

/** the biome at a point of a continent (the strongest one; "campo" when nothing stands out) */
export function biomeAt(x: number, z: number): ContBiome {
  const w = biomeWeights(x, z);
  if (w.montanha > 0.55) return 'montanha';
  if (w.gelo > 0.5) return 'gelo';
  if (w.deserto > 0.5) return 'deserto';
  if (w.floresta > 0.5) return 'floresta';
  return 'campo';
}

/** ground the continents raise at a point (m); −Infinity in the open ocean (the sea floor takes over) */
export function continentHeight(x: number, z: number): number {
  const c = continentalness(x, z);
  if (c < -0.3) return -Infinity;
  if (c < 0) { // the continental shelf (the river mouth cuts through it too)
    const shelf = lerp(-14, -1.2, smoothstep(-0.3, 0, c));
    return homeK(x, z) > 0 ? carveWater(x, z, shelf) : shelf;
  }
  const beach = smoothstep(0, 0.05, c), inland = smoothstep(0.03, 0.28, c);
  let h = lerp(-1.2, 2.5, beach);
  const w = biomeWeights(x, z);
  // rolling ground everywhere
  const hills = nH.fbm(x / 260, z / 260, 4) * 0.5 + 0.5;
  h += inland * (2.5 + hills * 9 * (1 - w.deserto * 0.6));
  // mountain ranges: sharp ridged peaks with snow above ~50 m
  if (w.montanha > 0) {
    const ridge = 1 - Math.abs(nR.fbm(x / 700, z / 700, 4) * 1.6);
    // no ridges on the volcano: its own cone takes over
    const notVolcano = smoothstep(VOLCANO.r * 0.85, VOLCANO.r * 1.3, Math.hypot(x - VOLCANO.x, z - VOLCANO.z));
    h += inland * w.montanha * (clamp(ridge, 0, 1) ** 2.2 * 85 * notVolcano + 6);
  }
  // deserts: long dunes
  if (w.deserto > 0) {
    const d = nD.fbm(x / 140, z / 90, 2);
    h += inland * w.deserto * (Math.abs(Math.sin(d * 5)) * 4.5 + 1);
  }
  // ice lands: a raised, gentle plateau
  if (w.gelo > 0) h += inland * w.gelo * 3.5;
  // the hand-drawn landmarks: the volcano's cone, the lake and the tidal river
  if (homeK(x, z) > 0) {
    const vh = volcanoHeight(x, z);
    if (vh > h) h = vh;
    h = carveWater(x, z, h);
  }
  return h;
}

/**
 * How much of the continent shows near the starting island: 0 inside it (its hand-made terrain rules),
 * 1 beyond, a soft ramp in between so the north shore runs into the isthmus.
 */
export const continentBlend = (x: number, z: number) => smoothstep(CONT.islandInner, CONT.islandOuter, Math.hypot(x, z));

/**
 * The isthmus alone, reaching right into the island's north shore (where the rest of the continent is faded out):
 * a low, gentle strip of land (beach at the edges) so the island and the continent are one piece of ground.
 */
export function neckHeight(x: number, z: number): number {
  if (z > -95) return -Infinity;
  const w = nW.fbm(x / 520, z / 520, 3) * 0.2;
  const dn = distToPolyline(x, z, CONT.neck);
  const c = 0.3 * (1 - dn / (CONT.neckWidth * (1 + w * 1.5))) - 0.02;
  if (c < -0.3) return -Infinity;
  if (c < 0) return lerp(-14, -1.2, smoothstep(-0.3, 0, c));
  const hills = nH.fbm(x / 260, z / 260, 4) * 0.5 + 0.5;
  return lerp(-1.2, 2.5, smoothstep(0, 0.05, c)) + smoothstep(0.03, 0.28, c) * (2.5 + hills * 9);
}

// ---- region names (the banner shown when you arrive somewhere new) ----
const NAMES: Record<ContBiome, string[]> = {
  campo: ['Campos do Vento', 'Planície das Cigarras', 'Pradaria Dourada', 'Campos do Capim Alto', 'Vale das Borboletas'],
  floresta: ['Floresta Antiga', 'Mata das Sombras', 'Bosque dos Gigantes', 'Floresta do Musgo', 'Mata dos Sussurros'],
  deserto: ['Deserto das Miragens', 'Areias Vermelhas', 'Dunas do Sol Alto', 'Deserto do Silêncio', 'Mar de Areia'],
  gelo: ['Terras do Gelo', 'Planície Branca', 'Campos de Neve', 'Vale do Inverno', 'Estepe Gelada'],
  montanha: ['Montes Lilases', 'Serra das Águias', 'Picos Nevados', 'Cordilheira do Trovão', 'Serra do Vento Frio'],
};
const SUBTITLES: Record<ContBiome, string> = {
  campo: 'capim alto até onde a vista alcança',
  floresta: 'árvores tão velhas quanto a ilha',
  deserto: 'calor, areia e silêncio',
  gelo: 'o frio morde: tudo coberto de neve',
  montanha: 'pedra, vento e neve nos picos',
};
/** size of a named area: one name per biome patch in each 900 m square */
const NAME_CELL = 900;

/** The continent region at a point (null at sea or on the starting island). Same place → same name. */
export function contRegionAt(x: number, z: number): { id: string; name: string; subtitle: string } | null {
  if (continentBlend(x, z) < 0.99 || continentalness(x, z) < 0.02) return null;
  if (z > -820 && distToPolyline(x, z, CONT.neck) < CONT.neckWidth * 1.6) return { id: 'cont_istmo', name: 'Istmo do Norte', subtitle: 'a terra que liga a ilha ao continente' };
  if (homeK(x, z) > 0.6) { const k = knownPlaceAt(x, z); if (k) return { id: k.id, name: k.name, subtitle: k.subtitle }; }
  const b = biomeAt(x, z);
  const ci = Math.floor(x / NAME_CELL), cj = Math.floor(z / NAME_CELL);
  let h = Math.imul(ci, 0x27d4eb2d) ^ Math.imul(cj, 0x165667b1) ^ (b.length * 7919);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  const list = NAMES[b];
  return { id: `cont_${b}_${ci}_${cj}`, name: list[(h >>> 0) % list.length], subtitle: SUBTITLES[b] };
}
