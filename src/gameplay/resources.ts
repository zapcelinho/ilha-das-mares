import * as THREE from 'three';
import { range } from '../core/math';
import {
  COL, bladesGeo, bushGeo, driftwoodGeo, merge, oreGeo, palmGeo, paint, rockGeo, shellGeo, solid, treeGeo, trunkGeo, facet, type TreeKind,
} from '../render/geo';
import { MAT } from '../render/materials';
import { bakeProp, type PropName } from '../render/assets';
import { cactusGeo, deadBushGeo, pineGeo } from '../render/biomeGeo';
import type { CollisionWorld, Collider } from '../world/collision';
import { POI } from '../world/layout';
import { InstancedSet, composeM, forestMask, scatter } from '../world/scatter';
import type { ItemId, ToolId } from './items';
import type { Skill } from './progression';

export type ResType = 'arvore' | 'palmeira' | 'galho' | 'pedrinha' | 'rocha' | 'cobre' | 'ferro' | 'capim' | 'arbusto' | 'concha' | 'flor_lume'
  | 'pinheiro' | 'cacto' | 'arbusto_seco';

/** types that fall when cut and leave a stump */
export const isTreeType = (t: ResType) => t === 'arvore' || t === 'palmeira' || t === 'pinheiro';

export interface ResDef {
  name: string; verb: string; item: ItemId; qty: [number, number]; hits: number;
  tools: ToolId[] | 'any'; needMsg?: string; skill: Skill; xp: number; respawn: number;
  nightOnly?: boolean; sound: 'wood' | 'stone' | 'leaf' | 'shell'; chip: number; colliderR?: number;
}
export const RES: Record<ResType, ResDef> = {
  arvore: { name: 'Árvore', verb: 'Cortar', item: 'madeira', qty: [3, 4], hits: 4, tools: ['machado'], needMsg: 'Você precisa de um machado para cortar árvores.', skill: 'lenhador', xp: 14, respawn: 240, sound: 'wood', chip: 0xc98a52, colliderR: 0.45 },
  palmeira: { name: 'Palmeira', verb: 'Cortar', item: 'madeira', qty: [2, 3], hits: 3, tools: ['machado'], needMsg: 'Você precisa de um machado para cortar palmeiras.', skill: 'lenhador', xp: 10, respawn: 240, sound: 'wood', chip: 0xa27450, colliderR: 0.35 },
  galho: { name: 'Madeira de praia', verb: 'Recolher', item: 'madeira', qty: [1, 2], hits: 1, tools: 'any', skill: 'coleta', xp: 4, respawn: 150, sound: 'wood', chip: 0xd8c3a4 },
  pedrinha: { name: 'Pedra solta', verb: 'Pegar', item: 'pedra', qty: [1, 2], hits: 1, tools: 'any', skill: 'coleta', xp: 4, respawn: 150, sound: 'stone', chip: 0xa496ae },
  rocha: { name: 'Rocha grande', verb: 'Minerar', item: 'pedra', qty: [3, 5], hits: 4, tools: ['picareta'], needMsg: 'Rochas grandes pedem uma picareta.', skill: 'mineracao', xp: 14, respawn: 300, sound: 'stone', chip: 0xa496ae },
  cobre: { name: 'Minério de cobre', verb: 'Minerar', item: 'cobre', qty: [1, 2], hits: 5, tools: ['picareta'], needMsg: 'O cobre só cede a uma picareta.', skill: 'mineracao', xp: 22, respawn: 420, sound: 'stone', chip: 0x4fae8f },
  ferro: { name: 'Rocha de ferro escuro', verb: 'Minerar', item: 'pedra', qty: [0, 0], hits: 999, tools: [], needMsg: 'A picareta de pedra mal arranha este minério. Um dia, com metal melhor…', skill: 'mineracao', xp: 0, respawn: 0, sound: 'stone', chip: 0x5a4a6a },
  capim: { name: 'Capim de fibra', verb: 'Colher', item: 'fibra', qty: [2, 3], hits: 1, tools: 'any', skill: 'coleta', xp: 4, respawn: 120, sound: 'leaf', chip: 0xc9c46f },
  arbusto: { name: 'Arbusto de frutas', verb: 'Colher', item: 'fruta', qty: [2, 3], hits: 1, tools: 'any', skill: 'coleta', xp: 5, respawn: 200, sound: 'leaf', chip: 0xd8344a },
  concha: { name: 'Concha', verb: 'Pegar', item: 'concha', qty: [1, 1], hits: 1, tools: 'any', skill: 'coleta', xp: 5, respawn: 300, sound: 'shell', chip: 0xf8e6d6 },
  pinheiro: { name: 'Pinheiro', verb: 'Cortar', item: 'madeira', qty: [3, 4], hits: 4, tools: ['machado'], needMsg: 'Você precisa de um machado para cortar pinheiros.', skill: 'lenhador', xp: 14, respawn: 240, sound: 'wood', chip: 0x9a6a48, colliderR: 0.4 },
  cacto: { name: 'Cacto', verb: 'Colher', item: 'figo_cacto', qty: [1, 2], hits: 1, tools: 'any', skill: 'coleta', xp: 6, respawn: 260, sound: 'leaf', chip: 0xe8607a, colliderR: 0.35 },
  arbusto_seco: { name: 'Arbusto seco', verb: 'Quebrar', item: 'lenha', qty: [1, 2], hits: 1, tools: 'any', skill: 'coleta', xp: 4, respawn: 180, sound: 'wood', chip: 0xc9a27c },
  flor_lume: { name: 'Flor-lume', verb: 'Colher', item: 'flor_lume', qty: [1, 1], hits: 1, tools: 'any', skill: 'coleta', xp: 10, respawn: 300, nightOnly: true, sound: 'leaf', chip: 0x5ff2e8 },
};

export interface ResNode {
  id: number; type: ResType; x: number; y: number; z: number; rot: number; scale: number;
  hp: number; alive: boolean; respawnAt: number; parts: { set: InstancedSet; idx: number }[];
  stump?: { set: InstancedSet; idx: number }; collider?: Collider; shake: number; height: number;
  /** extra parts hidden when harvested but the main body stays (berries) */
  soft?: { set: InstancedSet; idx: number }[];
  /** nodes spawned on a procedural island belong to its batch (not saved; they regrow when you come back) */
  batch?: string;
}

/** A node to spawn in a batch (procedural islands). `variant` picks one of the type's models. */
export interface ResSpot { type: ResType; x: number; y: number; z: number; rot: number; scale: number; variant: number; tilt?: number }

interface KitPart { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean }
interface Kit {
  /** parts vanish when harvested; soft parts too (berries) while the body stays (the bush itself) */
  variants: { parts: KitPart[]; soft?: KitPart[]; body?: KitPart[]; h: number }[];
  colliderK: number; tree: boolean;
  /** collider you cannot climb on (cactus) */
  tall?: boolean;
}

/** ids of batch nodes start here, so they never collide with (or get saved as) the hand-placed ones */
const BATCH_ID = 1_000_000;

export class ResourceSystem {
  readonly group = new THREE.Group();
  readonly nodes: ResNode[] = [];
  private shaking = new Set<ResNode>();
  private falling: { mesh: THREE.Object3D; t: number; axis: THREE.Vector3 }[] = [];
  private treeVariants: { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry; h: number }[] = [];
  readonly glowMat = MAT.glow.clone();
  private id = 1;
  private batchId = BATCH_ID;
  /** models of every type, reused by island batches */
  private kit: Partial<Record<ResType, Kit>> = {};
  private stumpGeo!: THREE.BufferGeometry;
  private batches = new Map<string, { group: THREE.Group; nodes: ResNode[] }>();

  constructor(private collision: CollisionWorld, density: number) {
    this.group.name = 'resources';
    this.build(density);
  }

  private addSets(geos: THREE.BufferGeometry[], mat: THREE.Material, cap: number, name: string, cast = true) {
    return geos.map((g, i) => {
      const s = new InstancedSet(g, mat, cap, { name: `${name}_${i}`, cast });
      this.group.add(s.mesh);
      return s;
    });
  }

  private build(density: number) {
    // ---- trees ----
    const kinds: TreeKind[] = ['round', 'round', 'round', 'umbrella', 'umbrella', 'tall'];
    kinds.forEach((k, v) => {
      const t = treeGeo(100 + v, false, k);
      this.treeVariants.push({ trunk: t.trunk, canopy: t.canopy, h: t.height });
    });
    const trunks = this.addSets(this.treeVariants.map((t) => t.trunk), MAT.painted, 200, 'trunk');
    const canopies = this.addSets(this.treeVariants.map((t) => t.canopy), MAT.foliage, 200, 'canopy');
    const stumpGeo = trunkGeo(7, 0.55, 0.36);
    paint(stumpGeo, (c, n) => (n.y > 0.9 ? new THREE.Color(0xe2b27a) : COL.bark.clone().lerp(COL.barkDark, (c.y * 7) % 1)));
    const stumps = new InstancedSet(stumpGeo, MAT.painted, 400, { name: 'stumps' });
    this.group.add(stumps.mesh);
    this.stumpGeo = stumpGeo;
    this.kit.arvore = { colliderK: 0.45, tree: true, variants: this.treeVariants.map((t) => ({ h: t.h + 2, parts: [{ geo: t.trunk, mat: MAT.painted, cast: true }, { geo: t.canopy, mat: MAT.foliage, cast: true }] })) };
    const treeSpots = scatter({
      count: 170, seed: 11, minH: 3.0, maxH: 40, minNormalY: 0.84, mask: (x, z) => forestMask(x, z), avoidPaths: 3, minSpacing: 4.2,
      keepOut: [{ p: POI.pond, r: 14 }, { p: POI.redTree, r: 18 }],
    });
    for (const s of treeSpots) {
      const v = Math.floor(s.r() * this.treeVariants.length);
      const sc = range(s.r, 0.85, 1.25);
      const m = composeM(s.x, s.y - 0.1, s.z, s.r() * 6.28, sc);
      const node = this.node('arvore', s.x, s.y, s.z, sc, this.treeVariants[v].h * sc + 2);
      const tint = new THREE.Color().setHSL(0, 0, 1).offsetHSL((s.r() - 0.5) * 0.03, 0, (s.r() - 0.5) * 0.12);
      node.parts.push({ set: trunks[v], idx: trunks[v].add(m) }, { set: canopies[v], idx: canopies[v].add(m, tint) });
      node.stump = { set: stumps, idx: stumps.add(composeM(s.x, s.y - 0.1, s.z, s.r() * 6, sc)) };
      stumps.setVisible(node.stump.idx, false);
      node.collider = this.collision.addCircle(s.x, s.z, 0.45 * sc, s.y - 1, s.y + 4, { tag: 'tree' });
    }

    // ---- palms ----
    const palmV = beachPalms() ?? [0, 1, 2].map((i) => palmGeo(200 + i));
    const palmTrunks = this.addSets(palmV.map((p) => p.trunk), MAT.painted, 80, 'palmTrunk');
    const palmLeaves = this.addSets(palmV.map((p) => p.leaves), MAT.palmLeaves, 80, 'palmLeaves');
    this.kit.palmeira = { colliderK: 0.3, tree: true, variants: palmV.map((t) => ({ h: t.height, parts: [{ geo: t.trunk, mat: MAT.painted, cast: true }, { geo: t.leaves, mat: MAT.palmLeaves, cast: true }] })) };
    const palmSpots = scatter({ count: 55, seed: 21, minH: 1.3, maxH: 4.2, minNormalY: 0.8, minSpacing: 5, keepOut: [{ p: POI.flats, r: 52 }] });
    for (const s of palmSpots) {
      const v = Math.floor(s.r() * palmV.length);
      const sc = range(s.r, 0.85, 1.15);
      // palms lean towards the sea
      const toSea = Math.atan2(s.x, s.z);
      const m = composeM(s.x, s.y - 0.1, s.z, -toSea + Math.PI / 2 + range(s.r, -0.6, 0.6), sc);
      const node = this.node('palmeira', s.x, s.y, s.z, sc, palmV[v].height * sc);
      node.parts.push({ set: palmTrunks[v], idx: palmTrunks[v].add(m) }, { set: palmLeaves[v], idx: palmLeaves[v].add(m) });
      node.stump = { set: stumps, idx: stumps.add(composeM(s.x, s.y - 0.15, s.z, 0, sc * 0.6)) };
      stumps.setVisible(node.stump.idx, false);
      node.collider = this.collision.addCircle(s.x, s.z, 0.3 * sc, s.y - 1, s.y + 4, { tag: 'tree' });
    }

    // ---- driftwood, pebbles, boulders, ores ----
    const simple = (type: ResType, geos: THREE.BufferGeometry[], spots: ReturnType<typeof scatter>, scale: [number, number], colliderK = 0, mat: THREE.Material = MAT.painted) => {
      const sets = this.addSets(geos, mat, spots.length + 1, type);
      this.kit[type] = { colliderK, tree: false, variants: geos.map((g) => ({ h: 1.2, parts: [{ geo: g, mat, cast: true }] })) };
      for (const s of spots) {
        const v = Math.floor(s.r() * geos.length);
        const sc = range(s.r, scale[0], scale[1]);
        const node = this.node(type, s.x, s.y, s.z, sc, sc * 1.2);
        node.parts.push({ set: sets[v], idx: sets[v].add(composeM(s.x, s.y - 0.05 * sc, s.z, s.r() * 6.28, sc)) });
        if (colliderK > 0) node.collider = this.collision.addCircle(s.x, s.z, colliderK * sc, s.y - 1, s.y + sc * 0.8, { walkable: true, tag: 'rock' });
      }
      return sets;
    };
    simple('galho', [0, 1, 2].map((i) => driftwoodGeo(300 + i)), scatter({ count: 26, seed: 31, minH: 0.4, maxH: 2.6, minNormalY: 0.85 }), [0.9, 1.2]);
    simple('pedrinha', [0, 1, 2].map((i) => rockGeo(400 + i, 0.32, 0.3)), scatter({ count: 55, seed: 41, minH: 0.5, maxH: 30, minNormalY: 0.8, avoidPaths: 1.5 }), [0.8, 1.2]);
    simple('rocha', [0, 1, 2, 3].map((i) => rockGeo(500 + i, 1, 0.7)), scatter({ count: 34, seed: 51, minH: 2, maxH: 34, minNormalY: 0.65, avoidPaths: 3, minSpacing: 6 }), [0.9, 1.5], 0.95);
    simple('cobre', [0, 1].map((i) => oreGeo(600 + i, new THREE.Color(0x4fbf98), 0.85)),
      [...scatter({ count: 8, seed: 61, minH: 3, maxH: 34, minNormalY: 0.6, area: { center: POI.cliff, radius: 55 }, minSpacing: 8 }),
       ...scatter({ count: 3, seed: 62, minH: 1, maxH: 8, minNormalY: 0.6, area: { center: POI.islet, radius: 20 } })], [0.9, 1.2], 0.8);
    simple('ferro', [oreGeo(700, new THREE.Color(0x6a4a8a), 1)], scatter({ count: 4, seed: 71, minH: 10, maxH: 40, minNormalY: 0.55, area: { center: POI.cliff, radius: 40 }, minSpacing: 10 }), [1.1, 1.3], 0.9);

    // ---- fiber grass, berry bushes ----
    const fiberGeos = [0, 1].map((i) => bladesGeo(800 + i, 22, 0.9, 0.35, 0x8a9a4a, 0xe3d27a));
    simple('capim', fiberGeos, scatter({ count: 80, seed: 81, minH: 2.8, maxH: 16, minNormalY: 0.85, avoidPaths: 1.5 }), [0.9, 1.3], 0, MAT.grass);
    const bushV = [0, 1, 2].map((i) => bushGeo(900 + i));
    const bushSets = this.addSets(bushV.map((b) => b.bush), MAT.foliage, 60, 'bush');
    const berrySets = this.addSets(bushV.map((b) => b.berries), MAT.painted, 60, 'berries', false);
    this.kit.arbusto = { colliderK: 0, tree: false, variants: bushV.map((b) => ({ h: 1.4, parts: [], body: [{ geo: b.bush, mat: MAT.foliage, cast: true }], soft: [{ geo: b.berries, mat: MAT.painted, cast: false }] })) };
    for (const s of scatter({ count: 46, seed: 91, minH: 3, maxH: 20, minNormalY: 0.85, mask: (x, z) => forestMask(x, z) * 0.9 + 0.1, avoidPaths: 2 })) {
      const v = Math.floor(s.r() * 3);
      const sc = range(s.r, 0.9, 1.3);
      const m = composeM(s.x, s.y - 0.05, s.z, s.r() * 6.28, sc);
      const node = this.node('arbusto', s.x, s.y, s.z, sc, 1.4 * sc);
      bushSets[v].add(m);
      node.soft = [{ set: berrySets[v], idx: berrySets[v].add(m) }];
    }

    // ---- shells (beach + flats) ----
    simple('concha', [0, 1, 2].map((i) => shellGeo(1000 + i)), scatter({ count: 36, seed: 101, minH: -1.4, maxH: 1.6, minNormalY: 0.9 }), [0.9, 1.3]);

    // ---- glow flowers (night) ----
    const glowGeo = merge([
      solid(new THREE.CylinderGeometry(0.02, 0.025, 0.5, 4).translate(0, 0.25, 0), 0x3e7a5a),
      paint(facet(new THREE.IcosahedronGeometry(0.11, 0)).scale(1, 1.4, 1).translate(0, 0.55, 0), () => COL.cyan),
      solid(new THREE.ConeGeometry(0.12, 0.25, 4).translate(0.12, 0.12, 0).rotateZ(-0.5), 0x4f8f6a),
    ]);
    simple('flor_lume', [glowGeo], [
      ...scatter({ count: 12, seed: 111, minH: 3, maxH: 30, minNormalY: 0.85, mask: (x, z) => forestMask(x, z) }),
      ...scatter({ count: 6, seed: 112, minH: 1, maxH: 10, minNormalY: 0.8, area: { center: POI.pond, radius: 24 } }),
    ], [1, 1.3], 0, this.glowMat);

    // bare rocks for the continents (batches only): warm sandstone for the desert, then pale lilac for the cold.
    // Appended after the island's models so the hand-placed island keeps exactly the same rocks.
    const bare = (base: number, i: number, size: number, h: number) => ({ h, parts: [{ geo: rockGeo(1600 + i, size, 0, new THREE.Color(base)), mat: MAT.painted as THREE.Material, cast: true }] });
    this.kit.rocha!.variants.push(...[0, 1, 2].map((i) => bare(0xd8b48e, i, 1, 1.2)), ...[3, 4, 5].map((i) => bare(0xc4bccf, i, 1, 1.2)));
    this.kit.pedrinha!.variants.push(...[6, 7, 8].map((i) => bare(0xd8b48e, i, 0.32, 1.2)), ...[9, 10, 11].map((i) => bare(0xc4bccf, i, 0.32, 1.2)));

    // ---- continent biomes (only spawned in batches): snowy/green pines, cacti, dry bushes ----
    const pines = [pineGeo(1300, true), pineGeo(1301, true), pineGeo(1302, false), pineGeo(1303, false)];
    this.kit.pinheiro = { colliderK: 0.4, tree: true, variants: pines.map((t) => ({ h: t.height, parts: [{ geo: t.trunk, mat: MAT.painted, cast: true }, { geo: t.canopy, mat: MAT.foliage, cast: true }] })) };
    const cacti = [0, 1, 2, 3].map((i) => cactusGeo(1400 + i));
    this.kit.cacto = { colliderK: 0.32, tree: false, tall: true, variants: cacti.map((c) => ({ h: c.height, parts: [], body: [{ geo: c.body, mat: MAT.painted, cast: true }], soft: [{ geo: c.fruit, mat: MAT.painted, cast: false }] })) };
    const dry = [deadBushGeo(1500), deadBushGeo(1501), deadBushGeo(1502, true), deadBushGeo(1503, true)];
    this.kit.arbusto_seco = { colliderK: 0, tree: false, variants: dry.map((g) => ({ h: 1.1, parts: [{ geo: g, mat: MAT.painted, cast: true }] })) };

    for (const node of this.nodes) for (const p of node.parts) p.set.finalize();
    this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).computeBoundingSphere(); });
    void density;
  }

  private node(type: ResType, x: number, y: number, z: number, scale: number, height: number, batch?: string): ResNode {
    const n: ResNode = { id: batch ? this.batchId++ : this.id++, type, x, y, z, rot: 0, scale, hp: RES[type].hits, alive: true, respawnAt: 0, parts: [], shake: 0, height, batch };
    this.nodes.push(n);
    return n;
  }

  hasBatch(key: string) { return this.batches.has(key); }

  /** Spawns a group of nodes (a procedural island's trees, rocks…) that can later be removed together. */
  spawnBatch(key: string, spots: ResSpot[]) {
    if (this.batches.has(key)) return;
    const group = new THREE.Group();
    group.name = `batch_${key}`;
    const sets = new Map<string, InstancedSet>();
    const count = new Map<string, number>();
    const tag = (type: ResType, v: number, role: string, i: number) => `${type}|${v}|${role}|${i}`;
    // count instances per model first, so every InstancedMesh is allocated once at its exact size
    for (const sp of spots) {
      const kit = this.kit[sp.type]!;
      const v = kit.variants[sp.variant % kit.variants.length];
      const roles: [string, KitPart[] | undefined][] = [['p', v.parts], ['s', v.soft], ['b', v.body]];
      for (const [role, list] of roles) list?.forEach((_, i) => { const t = tag(sp.type, sp.variant % kit.variants.length, role, i); count.set(t, (count.get(t) ?? 0) + 1); });
    }
    const setFor = (t: string, part: KitPart) => {
      let set = sets.get(t);
      if (!set) {
        set = new InstancedSet(part.geo, part.mat, count.get(t) ?? 1, { cast: part.cast, name: t });
        group.add(set.mesh);
        sets.set(t, set);
      }
      return set;
    };
    const trees = spots.filter((sp) => this.kit[sp.type]!.tree).length;
    const stumps = trees ? new InstancedSet(this.stumpGeo, MAT.painted, trees, { name: 'stumps' }) : null;
    if (stumps) group.add(stumps.mesh);
    const nodes: ResNode[] = [];
    for (const sp of spots) {
      const kit = this.kit[sp.type]!;
      const vi = sp.variant % kit.variants.length;
      const v = kit.variants[vi];
      const m = composeM(sp.x, sp.y - (kit.tree ? 0.12 : 0.05 * sp.scale), sp.z, sp.rot, sp.scale, sp.tilt ?? 0, 0);
      const node = this.node(sp.type, sp.x, sp.y, sp.z, sp.scale, v.h * sp.scale, key);
      v.parts.forEach((part, i) => { const set = setFor(tag(sp.type, vi, 'p', i), part); node.parts.push({ set, idx: set.add(m) }); });
      v.body?.forEach((part, i) => { setFor(tag(sp.type, vi, 'b', i), part).add(m); });
      if (v.soft) node.soft = v.soft.map((part, i) => { const set = setFor(tag(sp.type, vi, 's', i), part); return { set, idx: set.add(m) }; });
      if (kit.tree && stumps) {
        node.stump = { set: stumps, idx: stumps.add(composeM(sp.x, sp.y - 0.12, sp.z, sp.rot, sp.type === 'palmeira' ? sp.scale * 0.6 : sp.scale)) };
        stumps.setVisible(node.stump.idx, false);
        node.collider = this.collision.addCircle(sp.x, sp.z, kit.colliderK * sp.scale, sp.y - 1, sp.y + 4, { tag: 'tree' });
      } else if (kit.tall) {
        node.collider = this.collision.addCircle(sp.x, sp.z, kit.colliderK * sp.scale, sp.y - 1, sp.y + v.h * sp.scale, { tag: 'tree' });
      } else if (kit.colliderK > 0) {
        node.collider = this.collision.addCircle(sp.x, sp.z, kit.colliderK * sp.scale, sp.y - 1, sp.y + sp.scale * 0.8, { walkable: true, tag: 'rock' });
      }
      nodes.push(node);
    }
    for (const set of sets.values()) set.finalize();
    stumps?.finalize();
    group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    this.group.add(group);
    this.batches.set(key, { group, nodes });
  }

  /** Removes a batch: its meshes, colliders and nodes (their geometry is shared and stays). */
  removeBatch(key: string) {
    const b = this.batches.get(key);
    if (!b) return;
    for (const n of b.nodes) {
      if (n.collider) this.collision.remove(n.collider);
      this.shaking.delete(n);
    }
    const gone = new Set(b.nodes);
    let w = 0;
    for (let r = 0; r < this.nodes.length; r++) if (!gone.has(this.nodes[r])) this.nodes[w++] = this.nodes[r];
    this.nodes.length = w;
    b.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    this.group.remove(b.group);
    this.batches.delete(key);
  }

  /** Nearest harvestable node in front of the player. */
  findTarget(pos: THREE.Vector3, forward: THREE.Vector3, night: boolean, maxDist = 2.4): ResNode | null {
    let best: ResNode | null = null, bestScore = Infinity;
    for (const n of this.nodes) {
      if (!n.alive) continue;
      if (RES[n.type].nightOnly && !night) continue;
      const dx = n.x - pos.x, dz = n.z - pos.z;
      const d = Math.hypot(dx, dz);
      const reach = maxDist + (n.collider ? n.collider.r : 0.2);
      if (d > reach || Math.abs(n.y - pos.y) > 2.5) continue;
      const dot = d > 0.01 ? (dx * forward.x + dz * forward.z) / d : 1;
      if (dot < 0.2) continue;
      const score = d - dot * 1.2;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    return best;
  }

  hit(n: ResNode) {
    n.hp--;
    n.shake = 0.35;
    this.shaking.add(n);
    return n.hp <= 0;
  }

  harvest(n: ResNode, now: number, fromDir: THREE.Vector3) {
    n.alive = false;
    n.respawnAt = now + RES[n.type].respawn;
    const isTree = isTreeType(n.type);
    if (isTree) this.spawnFalling(n, fromDir);
    for (const p of n.parts) p.set.setVisible(p.idx, false);
    for (const p of n.soft ?? []) p.set.setVisible(p.idx, false);
    if (n.stump) n.stump.set.setVisible(n.stump.idx, true);
    // the body of a bush/cactus stays, so its collider too
    if (n.collider && !isTree && !n.soft) n.collider.active = false;
    if (n.collider && isTree) { n.collider.r *= 0.9; n.collider.top = n.y + 0.5; n.collider.walkable = true; }
  }

  private spawnFalling(n: ResNode, dir: THREE.Vector3) {
    const g = new THREE.Group();
    for (const p of n.parts) {
      const m = new THREE.Mesh(p.set.mesh.geometry, p.set.mesh.material);
      m.castShadow = true;
      g.add(m);
    }
    const base = n.parts[0].set.base(n.parts[0].idx);
    base.decompose(g.position, g.quaternion, g.scale);
    const pivot = new THREE.Group();
    pivot.position.copy(g.position);
    g.position.set(0, 0, 0);
    pivot.add(g);
    // fall away from the player
    const axis = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
    this.group.add(pivot);
    this.falling.push({ mesh: pivot, t: 0, axis });
  }

  respawn(n: ResNode) {
    n.alive = true; n.hp = RES[n.type].hits;
    for (const p of n.parts) p.set.setVisible(p.idx, true);
    for (const p of n.soft ?? []) p.set.setVisible(p.idx, true);
    if (n.stump) n.stump.set.setVisible(n.stump.idx, false);
    if (n.collider) {
      n.collider.active = true;
      if (isTreeType(n.type)) { n.collider.r = (this.kit[n.type]?.colliderK ?? 0.45) * n.scale; n.collider.top = n.y + 4; n.collider.walkable = false; }
    }
  }

  private shakeM = new THREE.Matrix4();
  update(dt: number, now: number, night: number, nearPlayer: THREE.Vector3) {
    for (const n of this.shaking) {
      n.shake -= dt;
      const k = Math.max(0, n.shake) / 0.35;
      const w = Math.sin(now * 60) * 0.06 * k;
      this.shakeM.makeRotationFromEuler(new THREE.Euler(w, 0, w * 0.7));
      for (const p of [...n.parts, ...(n.soft ?? [])]) if (n.alive) p.set.setOffset(p.idx, this.shakeM);
      if (n.shake <= 0) {
        this.shaking.delete(n);
        if (n.alive) for (const p of [...n.parts, ...(n.soft ?? [])]) p.set.setVisible(p.idx, true);
      }
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      const ang = Math.min(Math.PI / 2, f.t * f.t * 1.6);
      f.mesh.quaternion.setFromAxisAngle(f.axis, ang);
      if (f.t > 1.6) {
        const k = Math.max(0, 1 - (f.t - 1.6) / 0.6);
        f.mesh.scale.setScalar(k);
        if (k <= 0) { this.group.remove(f.mesh); this.falling.splice(i, 1); }
      }
    }
    // respawn far from the player's eyes
    for (const n of this.nodes) {
      if (!n.alive && RES[n.type].respawn > 0 && now > n.respawnAt && Math.hypot(n.x - nearPlayer.x, n.z - nearPlayer.z) > 25) this.respawn(n);
    }
    // glow flowers fade in at night
    this.glowMat.emissiveIntensity = 0.15 + night * 2.2;
    for (const s of this.group.children) if (s.name.startsWith('flor_lume')) s.visible = night > 0.3;
  }

  toJSON(now: number) {
    return this.nodes.filter((n) => !n.alive && !n.batch).map((n) => [n.id, Math.max(0, n.respawnAt - now)]);
  }
  load(data: [number, number][] | undefined, now: number) {
    if (!data) return;
    const map = new Map(data);
    for (const n of this.nodes) {
      const rem = map.get(n.id);
      if (rem !== undefined) {
        this.harvestSilently(n);
        n.respawnAt = now + rem;
      }
    }
  }
  private harvestSilently(n: ResNode) {
    n.alive = false;
    for (const p of n.parts) p.set.setVisible(p.idx, false);
    for (const p of n.soft ?? []) p.set.setVisible(p.idx, false);
    if (n.stump) n.stump.set.setVisible(n.stump.idx, true);
    if (n.collider) n.collider.active = false;
  }
}

/**
 * Quaternius palms (CC0) baked into the island palette: warm banded trunk, bright fronds, coconuts.
 * Re-oriented so they lean along +X like the procedural ones (placement turns that side to the sea).
 */
function beachPalms(): { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry; height: number }[] | null {
  const palette: Record<string, [string, number]> = {
    Wood: ['trunk', 0xa27450], Coconuts: ['trunk', 0x7a4e2e],
    Green: ['leaves', 0x86bd5c], DarkGreen: ['leaves', 0x5a9450],
  };
  const out: { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry; height: number }[] = [];
  // [model, scale to island size, turn so the lean points +X]
  const list: [PropName, number, number][] = [['PalmTree_1', 1.35, 0], ['PalmTree_2', 1.55, Math.PI / 2], ['PalmTree_3', 1.4, 0], ['PalmTree_4', 1.5, 0]];
  for (const [name, k, turn] of list) {
    const pre = new THREE.Matrix4().makeRotationY(turn).premultiply(new THREE.Matrix4().makeScale(k, k, k));
    const g = bakeProp(name, palette, pre);
    if (!g?.trunk || !g.leaves) continue;
    // a touch of light/dark banding on the trunk, like the hand-made palms
    const pos = g.trunk.attributes.position, col = g.trunk.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const band = Math.sin(pos.getY(i) * 7) > 0 ? 1.08 : 0.88;
      col.setXYZ(i, col.getX(i) * band, col.getY(i) * band, col.getZ(i) * band);
    }
    // frond tips a little lighter
    const lp = g.leaves.attributes.position, lc = g.leaves.attributes.color;
    const top = g.leaves.boundingBox!.max.y;
    for (let i = 0; i < lp.count; i++) {
      const t = Math.max(0, 1 - (top - lp.getY(i)) / 2.5) * 0.25;
      lc.setXYZ(i, lc.getX(i) + t * 0.2, lc.getY(i) + t * 0.2, lc.getZ(i) + t * 0.05);
    }
    out.push({ trunk: g.trunk, leaves: g.leaves, height: g.leaves.boundingBox!.max.y });
  }
  return out.length ? out : null;
}
