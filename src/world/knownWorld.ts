// The "known world": the home continent drawn by hand, like a fantasy map, instead of left to the climate noise.
// Ice to the north behind a mountain range, a volcano to the west, a big lake in the middle with a tidal river
// running to the west coast, an old forest to the east, a desert to the north-east, mild fields by the isthmus.
// Beyond the home continent the world stays procedural (continents.ts). Pure data + pure functions (tested).
// North is −z, east is +x. Plan: docs/mundo/PLANO.md.
import { Noise2D } from '../core/noise';
import { distToPolyline, smoothstep } from '../core/math';
import { WORLD } from './layout';
import type { ContBiome } from './continents';

const nB = new Noise2D(WORLD.seed + 601); // wobble of region borders

export interface KnownRegion {
  id: string; name: string; subtitle: string; biome: ContBiome;
  /** soft ellipse (m); `line` instead makes a band along a polyline (mountain ranges) */
  x: number; z: number; rx: number; rz: number; line?: [number, number][]; width?: number;
}

/** The home continent's lands. Order matters only for names (the first region that clearly holds a point wins). */
export const KNOWN_REGIONS: KnownRegion[] = [
  { id: 'kw_campos', name: 'Campos do Istmo', subtitle: 'capim alto e vento do mar', biome: 'campo', x: 0, z: -1150, rx: 560, rz: 480 },
  { id: 'kw_floresta', name: 'Floresta Antiga', subtitle: 'árvores tão velhas quanto a ilha', biome: 'floresta', x: 820, z: -1650, rx: 560, rz: 500 },
  { id: 'kw_bosque', name: 'Bosque do Rio', subtitle: 'sombra fresca na beira da água', biome: 'floresta', x: -900, z: -1330, rx: 420, rz: 330 },
  { id: 'kw_pradaria', name: 'Pradaria Dourada', subtitle: 'flores e colinas até a serra', biome: 'campo', x: 250, z: -2300, rx: 520, rz: 380 },
  { id: 'kw_deserto', name: 'Deserto das Miragens', subtitle: 'calor, areia e silêncio', biome: 'deserto', x: 1080, z: -2520, rx: 620, rz: 520 },
  { id: 'kw_serra', name: 'Serra do Trovão', subtitle: 'pedra, vento e neve nos picos', biome: 'montanha', x: 0, z: -2950, rx: 0, rz: 0, line: [[-900, -2900], [-350, -2780], [200, -2880], [750, -3050], [1250, -3150]], width: 260 },
  { id: 'kw_gelo', name: 'Terras do Gelo Eterno', subtitle: 'o frio morde: tudo coberto de neve', biome: 'gelo', x: -100, z: -3550, rx: 2100, rz: 480 },
  { id: 'kw_cinzas', name: 'Encosta das Cinzas', subtitle: 'chão escuro e morno ao pé do vulcão', biome: 'montanha', x: -1350, z: -2450, rx: 520, rz: 520 },
];

/** Landmarks drawn on the map and shaped into the ground. */
export const LAKE = { id: 'kw_lago', name: 'Lago Espelho', subtitle: 'água tão parada que reflete o céu', x: -300, z: -1850, r: 230 };
export const RIVER = {
  id: 'kw_rio', name: 'Rio da Maré', subtitle: 'sobe e desce com a maré do mar',
  path: [[-300, -1850], [-520, -1770], [-760, -1650], [-980, -1520], [-1200, -1420], [-1420, -1290], [-1650, -1180], [-1900, -1080]] as [number, number][],
  width: 26,
};
export const VOLCANO = { id: 'kw_vulcao', name: 'Monte Brasa', subtitle: 'a montanha que fumega', x: -1350, z: -2450, r: 600, rim: 105, top: 175 };

/** how much a point belongs to a region, 0..1 (soft, wobbly border) */
export function regionWeight(r: KnownRegion, x: number, z: number): number {
  const wob = nB.fbm(x / 380, z / 380, 2) * 0.28;
  let d: number;
  if (r.line) d = distToPolyline(x, z, r.line) / (r.width ?? 200);
  else d = Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz);
  return smoothstep(1.05, 0.6, d + wob);
}

/** Biome weights of the hand-drawn continent at a point (each 0..1). */
export function knownWeights(x: number, z: number) {
  const w = { gelo: 0, deserto: 0, montanha: 0, floresta: 0 };
  for (const r of KNOWN_REGIONS) {
    if (r.biome === 'campo' || r.id === 'kw_cinzas') continue; // the ash slopes are only a name (the volcano shapes them)
    const k = regionWeight(r, x, z);
    if (k > w[r.biome]) w[r.biome] = k;
  }
  // everything north of the range is cold
  w.gelo = Math.max(w.gelo, smoothstep(-3150, -3400, z + nB.noise(x / 500, 3) * 120));
  // the volcano's own slopes are mountain
  w.montanha = Math.max(w.montanha, smoothstep(VOLCANO.r * 1.05, VOLCANO.r * 0.7, Math.hypot(x - VOLCANO.x, z - VOLCANO.z)));
  return w;
}

/** How much a point is on the volcano (0..1), for its dark ground. */
export const volcanoWeight = (x: number, z: number) => smoothstep(VOLCANO.r * 0.95, VOLCANO.r * 0.55, Math.hypot(x - VOLCANO.x, z - VOLCANO.z));

/** Height of the volcano cone with its crater (m), or −Infinity away from it. */
export function volcanoHeight(x: number, z: number): number {
  const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (d > VOLCANO.r) return -Infinity;
  const ridges = nB.fbm(x / 90, z / 90, 2) * 6 * smoothstep(VOLCANO.rim, VOLCANO.rim * 2, d);
  const rimH = VOLCANO.top * (1 - VOLCANO.rim / VOLCANO.r) ** 1.25;
  if (d < VOLCANO.rim) return rimH - 46 * (1 - (d / VOLCANO.rim) ** 2); // the crater bowl
  return VOLCANO.top * (1 - d / VOLCANO.r) ** 1.25 + ridges;
}

/** Lowers the ground for the lake and the river (their water is the sea itself, so it rises with the tide). */
export function carveWater(x: number, z: number, h: number): number {
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z) + nB.noise(x / 120, z / 120) * 28;
  if (dl < LAKE.r * 1.25) h = Math.min(h, lerpN(-5, h, smoothstep(LAKE.r * 0.7, LAKE.r * 1.2, dl)));
  const dr = distToPolyline(x, z, RIVER.path) + nB.noise(x / 80, z / 80) * 6;
  if (dr < RIVER.width * 2) h = Math.min(h, lerpN(-3.4, h, smoothstep(RIVER.width * 0.45, RIVER.width * 1.5, dr)));
  return h;
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

/** The named place at a point of the home continent (lake, river, volcano, then the regions), or null. */
export function knownPlaceAt(x: number, z: number): { id: string; name: string; subtitle: string } | null {
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.3) return LAKE;
  if (distToPolyline(x, z, RIVER.path) < RIVER.width * 2.2) return RIVER;
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r * 0.55) return VOLCANO;
  let best: KnownRegion | null = null, bw = 0.45;
  for (const r of KNOWN_REGIONS) { const k = regionWeight(r, x, z); if (k > bw) { bw = k; best = r; } }
  return best;
}
