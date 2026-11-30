// Trees, rocks and plants on the continents, by biome. The land is cut in 96 m tiles; the tiles near the player are
// filled (always the same for the same tile) and the ones left behind are emptied, like the small islands.
import { range, rng } from '../core/math';
import type { ResSpot, ResourceSystem, ResType } from '../gameplay/resources';
import { biomeAt, continentalness, continentBlend, type ContBiome } from './continents';
import { WORLD } from './layout';
import { volcanoWeight } from './knownWorld';
import { worldHeight } from './terrain';

export const TILE = 96;

/** Chance per 5 m grid point of each resource, by biome ('beach' = the sandy shore, 'beachCold' = pebbles of the cold coasts). */
const RULES: Record<ContBiome | 'beach' | 'beachCold', [ResType, number][]> = {
  campo: [['capim', 0.07], ['arbusto', 0.03], ['arvore', 0.03], ['pinheiro', 0.004], ['pedrinha', 0.012], ['rocha', 0.006]],
  floresta: [['arvore', 0.12], ['pinheiro', 0.04], ['arbusto', 0.04], ['capim', 0.03], ['galho', 0.008], ['pedrinha', 0.008]],
  deserto: [['cacto', 0.022], ['arbusto_seco', 0.02], ['rocha', 0.012], ['pedrinha', 0.02], ['galho', 0.003], ['cobre', 0.003]],
  gelo: [['pinheiro', 0.05], ['arbusto_seco', 0.008], ['rocha', 0.025], ['pedrinha', 0.025], ['ferro', 0.002]],
  montanha: [['rocha', 0.05], ['pinheiro', 0.03], ['pedrinha', 0.03], ['cobre', 0.012], ['ferro', 0.006]],
  beach: [['concha', 0.012], ['galho', 0.012], ['palmeira', 0.008], ['pedrinha', 0.006]],
  beachCold: [['concha', 0.006], ['galho', 0.014], ['pedrinha', 0.02], ['arbusto_seco', 0.004]],
};
/** tree models (see ResourceSystem: round ×3, umbrella ×2, tall) each biome prefers */
const TREES: Record<ContBiome, number[]> = { campo: [0, 1, 3], floresta: [0, 1, 2, 5], deserto: [4], gelo: [5], montanha: [5, 2] };
const SCALE: Partial<Record<ResType, [number, number]>> = {
  arvore: [0.85, 1.35], palmeira: [0.85, 1.15], rocha: [0.9, 1.8], pedrinha: [0.8, 1.2], cobre: [0.9, 1.2], ferro: [0.9, 1.2],
  capim: [0.9, 1.3], arbusto: [0.9, 1.3], concha: [0.9, 1.3], galho: [0.9, 1.2],
  pinheiro: [0.8, 1.3], cacto: [0.8, 1.25], arbusto_seco: [0.8, 1.3],
};
const HEIGHT: Partial<Record<ResType, [number, number]>> = {
  concha: [-1.2, 1.6], galho: [0.4, 60], palmeira: [1.3, 6], arvore: [2.8, 46], arbusto: [2.8, 46], capim: [2.8, 46],
  pinheiro: [2.6, 62], cacto: [2.6, 40], arbusto_seco: [1.2, 60],
};
const UPRIGHT = new Set<ResType>(['arvore', 'palmeira', 'arbusto', 'pinheiro', 'cacto']);

/** Which model of a type: snowy pines in the cold and up high, pale-lilac dry bushes in the cold. */
export function variantFor(type: ResType, biome: ContBiome, h: number, v: number): number {
  const cold = biome === 'gelo' || h > 34 || (biome === 'montanha' && h > 22);
  if (type === 'arvore') { const t = TREES[biome]; return t[Math.floor(v * t.length)]; }
  if (type === 'pinheiro' || type === 'arbusto_seco') return (cold ? 0 : 2) + Math.floor(v * 2);
  // no moss on the desert and snow rocks (models appended after the island's: rocha 4–9, pedrinha 3–8)
  if ((type === 'rocha' || type === 'pedrinha') && (biome === 'deserto' || biome === 'gelo')) return (type === 'rocha' ? 4 : 3) + (biome === 'gelo' ? 3 : 0) + Math.floor(v * 3);
  if (type === 'pedrinha') return Math.floor(v * 3);
  return Math.floor(v * 4);
}

const tileHash = (ti: number, tj: number) => {
  let h = Math.imul(ti | 0, 0x27d4eb2d) ^ Math.imul(tj | 0, 0x165667b1) ^ Math.imul(WORLD.seed + 77, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return (h >>> 0) % 1000003;
};

/** is this tile worth filling? (some continent in it, and not the hand-made starting island) */
export function tileHasLand(ti: number, tj: number) {
  const cx = (ti + 0.5) * TILE, cz = (tj + 0.5) * TILE;
  for (const [dx, dz] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
    const x = cx + dx * TILE, z = cz + dz * TILE;
    if (continentBlend(x, z) > 0.99 && continentalness(x, z) > -0.02) return true;
  }
  return false;
}

/** Every resource of one tile: always the same for the same tile. */
export function tileSpots(ti: number, tj: number): ResSpot[] {
  const out: ResSpot[] = [];
  const r = rng(tileHash(ti, tj));
  const STEP = 5, x0 = ti * TILE, z0 = tj * TILE;
  for (let gz = 0; gz < TILE; gz += STEP) for (let gx = 0; gx < TILE; gx += STEP) {
    const x = x0 + gx + r() * STEP, z = z0 + gz + r() * STEP;
    const pick = r(), rot = r() * Math.PI * 2, k = r(), v = r();
    if (continentBlend(x, z) < 0.99 || continentalness(x, z) < 0) continue;
    const h = worldHeight(x, z);
    if (h < -1.2) continue;
    const e = 0.8, hx = worldHeight(x + e, z), hz = worldHeight(x, z + e);
    const ny = e / Math.hypot(h - hx, e, h - hz);
    const biome = biomeAt(x, z);
    const volc = volcanoWeight(x, z);
    const list = h < 2.6 && biome !== 'deserto' ? (biome === 'gelo' ? RULES.beachCold : RULES.beach) : RULES[biome];
    let acc = 0;
    for (const [type, p] of list) {
      acc += p;
      if (pick >= acc) continue;
      const hr = HEIGHT[type];
      if (hr && (h < hr[0] || h > hr[1])) break;
      // on the volcano only stone and ore (and few of them high up)
      if (volc > 0.4 && type !== 'rocha' && type !== 'pedrinha' && type !== 'cobre' && type !== 'ferro') break;
      if (UPRIGHT.has(type) && ny < 0.82) break;
      if (type !== 'rocha' && type !== 'pedrinha' && type !== 'cobre' && type !== 'ferro' && ny < 0.7) break;
      const sc = SCALE[type] ?? [1, 1];
      // bare lilac stone on the volcano (the cold set of rocks, no moss)
      const variant = volc > 0.4 && (type === 'rocha' || type === 'pedrinha') ? variantFor(type, 'gelo', h, v) : variantFor(type, biome, h, v);
      out.push({ type, x, y: h, z, rot, scale: range(() => k, sc[0], sc[1]), variant });
      break;
    }
  }
  return out;
}

/** Fills the continent tiles near the player and empties the far ones. */
export class ContinentLife {
  near = 170;
  far = 300;
  private alive = new Set<string>();
  private lastCheck = -1;
  private landCache = new Map<string, boolean>();

  constructor(private res: ResourceSystem) {}

  update(px: number, pz: number, time: number, force = false) {
    if (!force && time - this.lastCheck < 0.5) return;
    this.lastCheck = time;
    const ti0 = Math.floor((px - this.near) / TILE), ti1 = Math.floor((px + this.near) / TILE);
    const tj0 = Math.floor((pz - this.near) / TILE), tj1 = Math.floor((pz + this.near) / TILE);
    let spawned = 0;
    for (let tj = tj0; tj <= tj1; tj++) for (let ti = ti0; ti <= ti1; ti++) {
      const id = `cont_${ti}_${tj}`;
      if (this.alive.has(id)) continue;
      const cx = (ti + 0.5) * TILE, cz = (tj + 0.5) * TILE;
      if (Math.hypot(cx - px, cz - pz) > this.near + TILE * 0.7) continue;
      let land = this.landCache.get(id);
      if (land === undefined) { land = tileHasLand(ti, tj); if (this.landCache.size > 6000) this.landCache.clear(); this.landCache.set(id, land); }
      if (!land) continue;
      if (!force && spawned >= 1) continue; // one tile per check: no hitch when riding fast
      this.res.spawnBatch(id, tileSpots(ti, tj));
      this.alive.add(id);
      spawned++;
    }
    for (const id of [...this.alive]) {
      const [, ti, tj] = id.split('_').map(Number);
      if (Math.hypot((ti + 0.5) * TILE - px, (tj + 0.5) * TILE - pz) > this.far) { this.res.removeBatch(id); this.alive.delete(id); }
    }
  }

  get count() { return this.alive.size; }
}
