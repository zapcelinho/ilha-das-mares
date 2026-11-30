// Crafting workbenches: the camp's (fixed, beside the fire: where the first tools are made) and the portable ones the
// player crafts, sets down anywhere, uses, and packs back into the bag. Crafting only works within reach of one.
import * as THREE from 'three';
import { facet, merge, rockGeo, solid, tf } from '../render/geo';
import { MAT } from '../render/materials';
import { CollisionWorld, type Collider } from './collision';
import { POI } from './layout';
import { heightAt } from './terrain';

const WOOD = 0xc98a52, WOOD_DARK = 0x9a6338, WOOD_LIGHT = 0xe0ad72, IRON = 0x6c6478, ROPE = 0xe6d3a0;
const box = (w: number, h: number, d: number, c: number, seed = 1) => solid(facet(new THREE.BoxGeometry(w, h, d), seed, Math.min(w, h, d) * 0.04), c);

let geoCache: THREE.BufferGeometry | null = null;
/** The bench: a thick plank top on four legs, a lower shelf, and a hammer, a log and a stone waiting on it (1.5 × 0.9 m). */
export function workbenchGeo(): THREE.BufferGeometry {
  if (geoCache) return geoCache;
  const parts: THREE.BufferGeometry[] = [];
  // top: three planks side by side
  for (let i = 0; i < 3; i++) parts.push(tf(box(1.5, 0.09, 0.24, i === 1 ? WOOD_LIGHT : WOOD, 3 + i), [0, 0.86, (i - 1) * 0.245]));
  // legs, slightly splayed, and the rails that hold them
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(tf(box(0.1, 0.84, 0.1, WOOD_DARK, 9), [sx * 0.64, 0.42, sz * 0.27], [sz * 0.05, 0, -sx * 0.05]));
  for (const sz of [-1, 1]) parts.push(tf(box(1.3, 0.07, 0.06, WOOD_DARK, 12), [0, 0.3, sz * 0.27]));
  parts.push(tf(box(1.26, 0.05, 0.5, WOOD, 14), [0, 0.32, 0])); // shelf
  // on the shelf: a bundle of fibre and two short logs
  parts.push(tf(solid(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 7), ROPE), [-0.35, 0.42, 0], [0, 0, Math.PI / 2]));
  for (let i = 0; i < 2; i++) parts.push(tf(solid(facet(new THREE.CylinderGeometry(0.08, 0.09, 0.5, 7), 20 + i, 0.01), WOOD_DARK), [0.3, 0.42 + i * 0.13, i * 0.08 - 0.04], [0, 0.2 * i, Math.PI / 2]));
  // on the top: a stone hammer, a log being shaped, a stone and a coil of rope
  parts.push(tf(box(0.06, 0.05, 0.44, WOOD_LIGHT, 31), [0.38, 0.935, 0.05], [0, 0.5, 0]));
  parts.push(tf(solid(rockGeo(33, 0.11, 0.05), 0xb5abab), [0.25, 0.96, -0.13]));
  parts.push(tf(solid(facet(new THREE.CylinderGeometry(0.09, 0.1, 0.62, 8), 35, 0.01), WOOD), [-0.3, 0.995, 0.02], [0, -0.3, Math.PI / 2]));
  parts.push(tf(solid(rockGeo(37, 0.12, 0.2), 0xa99fb5), [-0.62, 0.97, -0.18]));
  parts.push(tf(solid(new THREE.TorusGeometry(0.08, 0.025, 5, 9), ROPE), [0.58, 0.925, 0.2], [Math.PI / 2, 0, 0]));
  // a little iron-grey stone vice at one end
  parts.push(tf(box(0.12, 0.14, 0.2, IRON, 40), [-0.7, 0.98, 0.18]));
  geoCache = merge(parts);
  geoCache.computeBoundingBox();
  return geoCache;
}

export interface Bench { portable: boolean; pos: THREE.Vector3; yaw: number; root: THREE.Mesh; collider: Collider }
export interface BenchSave { x: number; z: number; yaw: number }

export class Workbenches {
  readonly group = new THREE.Group();
  readonly list: Bench[] = [];
  static readonly MAX_PORTABLE = 3;
  /** how close you must stand to craft at a bench (m) */
  static readonly REACH = 3.2;

  constructor(private collision: CollisionWorld) {
    this.group.name = 'workbenches';
  }

  /** the camp's bench beside the fire, its front towards the fire */
  addCamp() {
    const [x, z] = POI.workbench, [fx, fz] = POI.campfire;
    return this.add(x, z, Math.atan2(fx - x, fz - z), false);
  }

  add(x: number, z: number, yaw: number, portable: boolean): Bench {
    const y = heightAt(x, z) - 0.02;
    const root = new THREE.Mesh(workbenchGeo(), MAT.painted);
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    root.castShadow = root.receiveShadow = true;
    this.group.add(root);
    const collider = this.collision.addBox(x, z, 0.78, 0.4, yaw, y - 0.5, y + 1.0, { tag: 'bench' });
    const b: Bench = { portable, pos: new THREE.Vector3(x, y, z), yaw, root, collider };
    this.list.push(b);
    return b;
  }

  remove(b: Bench) {
    const i = this.list.indexOf(b);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.group.remove(b.root);
    this.collision.remove(b.collider);
  }

  get portables() { return this.list.filter((b) => b.portable); }

  nearest(pos: THREE.Vector3, r: number = Workbenches.REACH): Bench | null {
    let best: Bench | null = null, bd = r;
    for (const b of this.list) {
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d < bd && Math.abs(b.pos.y - pos.y) < 2.5) { bd = d; best = b; }
    }
    return best;
  }

  /** Can a portable bench be set down at (x, z)? Returns the reason when not. */
  canPlace(x: number, z: number, waterLevel: number): string | null {
    const h = heightAt(x, z);
    if (h < waterLevel + 0.2 || h < 0.3) return 'Aqui está molhado demais para montar a bancada.';
    const s = 0.9;
    const slope = Math.max(Math.abs(heightAt(x + s, z) - heightAt(x - s, z)), Math.abs(heightAt(x, z + s) - heightAt(x, z - s)));
    if (slope > 0.8) return 'O chão é inclinado demais aqui.';
    for (const b of this.list) if (Math.hypot(b.pos.x - x, b.pos.z - z) < 3) return 'Já existe uma bancada aqui perto.';
    for (const c of this.collision.query(x, z, 1.4)) {
      if (c.top <= h + 0.3 || c.bottom >= h + 1.5) continue;
      if (CollisionWorld.sdf(c, x, z) < 0.95) return 'Não há espaço livre aqui.';
    }
    if (this.portables.length >= Workbenches.MAX_PORTABLE) return `Você já tem ${Workbenches.MAX_PORTABLE} bancadas montadas. Guarde uma antes.`;
    return null;
  }

  toJSON(): BenchSave[] { return this.portables.map((b) => ({ x: +b.pos.x.toFixed(2), z: +b.pos.z.toFixed(2), yaw: +b.yaw.toFixed(3) })); }
  /** restores the player's benches (the camp's one is always there) */
  load(saved: BenchSave[] | undefined) {
    for (const b of this.portables) this.remove(b);
    for (const s of saved ?? []) if (Number.isFinite(s?.x) && Number.isFinite(s?.z)) this.add(s.x, s.z, s.yaw || 0, true);
  }
}
