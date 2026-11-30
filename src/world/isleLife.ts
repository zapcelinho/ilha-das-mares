import { rng, range } from '../core/math';
import { isleT, islesNear, type Biome, type Isle } from './archipelago';
import { isleGround, worldHeight } from './terrain';
import type { ResSpot, ResourceSystem } from '../gameplay/resources';
import type { ResType } from '../gameplay/resources';

/** Chance per 5 m grid point of each resource, by biome and ground. */
const RULES: Record<Biome, { grass: [ResType, number][]; sand: [ResType, number][]; rock: [ResType, number][] }> = {
  bosque: {
    grass: [['arvore', 0.34], ['arbusto', 0.035], ['capim', 0.05], ['pedrinha', 0.015]],
    sand: [['palmeira', 0.03], ['galho', 0.01], ['concha', 0.012]],
    rock: [['rocha', 0.06], ['pedrinha', 0.02]],
  },
  praia: {
    grass: [['palmeira', 0.08], ['arbusto', 0.03], ['capim', 0.06], ['arvore', 0.04]],
    sand: [['palmeira', 0.06], ['concha', 0.025], ['galho', 0.015], ['pedrinha', 0.006]],
    rock: [['rocha', 0.05]],
  },
  rochosa: {
    grass: [['arvore', 0.1], ['capim', 0.05], ['pedrinha', 0.03], ['rocha', 0.03]],
    sand: [['concha', 0.01], ['galho', 0.01], ['pedrinha', 0.02]],
    rock: [['rocha', 0.07], ['cobre', 0.022], ['pedrinha', 0.02]],
  },
  dunas: {
    grass: [['capim', 0.12], ['arbusto', 0.03], ['palmeira', 0.05], ['arvore', 0.03]],
    sand: [['capim', 0.025], ['palmeira', 0.012], ['galho', 0.01], ['concha', 0.008], ['pedrinha', 0.01]],
    rock: [['rocha', 0.05], ['pedrinha', 0.03]],
  },
};
/** Tree models (see ResourceSystem: round ×3, umbrella ×2, tall) preferred by each biome. */
const TREE_VARIANTS: Record<Biome, number[]> = { bosque: [0, 1, 2, 5, 5], praia: [3, 4], rochosa: [5, 5, 0], dunas: [3, 4] };
const SCALE: Partial<Record<ResType, [number, number]>> = {
  arvore: [0.85, 1.3], palmeira: [0.85, 1.15], rocha: [0.9, 1.6], pedrinha: [0.8, 1.2], cobre: [0.9, 1.2],
  capim: [0.9, 1.3], arbusto: [0.9, 1.3], concha: [0.9, 1.3], galho: [0.9, 1.2],
};
/** Height range where each resource may sit (shells and driftwood follow the tide line). */
const HEIGHT: Partial<Record<ResType, [number, number]>> = {
  concha: [-1.2, 1.6], galho: [0.4, 2.6], palmeira: [1.3, 6], arvore: [3, 60], arbusto: [3, 40], capim: [2.8, 40],
};

/** Every resource of one island, always the same for the same island. */
export function isleSpots(s: Isle): ResSpot[] {
  const out: ResSpot[] = [];
  const rules = RULES[s.biome];
  const r = rng(s.seed * 31 + 5);
  const STEP = 5, reach = s.radius * 1.2;
  for (let gz = -reach; gz <= reach; gz += STEP) for (let gx = -reach; gx <= reach; gx += STEP) {
    const x = s.x + gx + (r() - 0.5) * STEP * 0.8, z = s.z + gz + (r() - 0.5) * STEP * 0.8;
    const pick = r(), rot = r() * Math.PI * 2, k = r(), v = r();
    if (isleT(s, x, z) > 1.12) continue;
    const h = worldHeight(x, z);
    if (h < -1.3) continue;
    // slope from two forward differences (cheaper than a full normal)
    const e = 0.8, hx = worldHeight(x + e, z), hz = worldHeight(x, z + e);
    const ny = e / Math.hypot(h - hx, e, h - hz);
    const list = rules[isleGround(s, x, z, h, ny)];
    let acc = 0;
    for (const [type, p] of list) {
      acc += p;
      if (pick >= acc) continue;
      const hr = HEIGHT[type];
      if (hr && (h < hr[0] || h > hr[1])) break;
      if ((type === 'arvore' || type === 'palmeira' || type === 'arbusto') && ny < 0.82) break;
      const sc = SCALE[type] ?? [1, 1];
      const variant = type === 'arvore' ? TREE_VARIANTS[s.biome][Math.floor(v * TREE_VARIANTS[s.biome].length)] : type === 'pedrinha' ? Math.floor(v * 3) : Math.floor(v * 4);
      // palms lean towards the sea (away from the island's center)
      const yaw = type === 'palmeira' ? -Math.atan2(x - s.x, z - s.z) + Math.PI / 2 + (rot - Math.PI) * 0.2 : rot;
      out.push({ type, x, y: h, z, rot: yaw, scale: range(() => k, sc[0], sc[1]), variant });
      break;
    }
  }
  return out;
}

/**
 * Fills the islands near the player with collectable resources and empties the ones left behind,
 * so only a handful of islands are "alive" at any moment.
 */
export class IsleLife {
  /** spawn when the player is this close to the coast, despawn beyond `far` */
  near = 260;
  far = 420;
  private alive = new Set<string>();
  private lastCheck = -1;

  constructor(private res: ResourceSystem) {}

  update(px: number, pz: number, time: number, force = false) {
    if (!force && time - this.lastCheck < 0.5) return;
    this.lastCheck = time;
    const near = islesNear(px, pz, 2);
    const ids = new Set(near.map((s) => s.id));
    let spawned = 0;
    for (const s of near) {
      const d = Math.hypot(px - s.x, pz - s.z) - s.radius;
      if (!this.alive.has(s.id) && d < this.near && (force || spawned < 1)) {
        this.res.spawnBatch(s.id, isleSpots(s));
        this.alive.add(s.id);
        spawned++;
      } else if (this.alive.has(s.id) && d > this.far) {
        this.res.removeBatch(s.id);
        this.alive.delete(s.id);
      }
    }
    for (const id of [...this.alive]) if (!ids.has(id)) { this.res.removeBatch(id); this.alive.delete(id); }
  }

  get count() { return this.alive.size; }
}
