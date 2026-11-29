import * as THREE from 'three';
import { distToPolyline, distToSegment, rng, type Rng } from '../core/math';
import { DRAGON_CAVE, MANUELLA, PATHS, POI, type V2 } from './layout';
import { heightAt, normalAt } from './terrain';

export interface ScatterRule {
  count: number;
  seed: number;
  minH: number; maxH: number;
  minNormalY?: number;
  maxNormalY?: number;
  /** optional density mask 0..1 */
  mask?: (x: number, z: number, h: number) => number;
  area?: { center: V2; radius: number };
  avoidPaths?: number;
  minSpacing?: number;
  keepOut?: { p: V2; r: number }[];
}

/** Areas kept clear of random clutter (built structures). */
export const KEEP_OUT: { p: V2; r: number }[] = [
  { p: POI.camp, r: 15 },
  { p: POI.sunDoor, r: 14 },
  { p: POI.plaza, r: 12 },
  { p: POI.pier, r: 5 },
  { p: [POI.pier[0], POI.pier[1] + 12], r: 5 },
  { p: MANUELLA.corral, r: MANUELLA.radius + 5 },
  { p: DRAGON_CAVE.center, r: DRAGON_CAVE.radius + DRAGON_CAVE.wall + 4 },
];

const _n = new THREE.Vector3();
export function scatter(rule: ScatterRule): { x: number; z: number; y: number; r: Rng }[] {
  const r = rng(rule.seed);
  const out: { x: number; z: number; y: number; r: Rng }[] = [];
  const attempts = rule.count * 30;
  const area = rule.area ?? { center: [0, 0] as V2, radius: 200 };
  const spacing2 = (rule.minSpacing ?? 0) ** 2;
  const keep = [...KEEP_OUT, ...(rule.keepOut ?? [])];
  for (let i = 0; i < attempts && out.length < rule.count; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * area.radius;
    const x = area.center[0] + Math.cos(a) * d, z = area.center[1] + Math.sin(a) * d;
    const h = heightAt(x, z);
    if (h < rule.minH || h > rule.maxH) continue;
    const ny = normalAt(x, z, _n).y;
    if (ny < (rule.minNormalY ?? 0.8)) continue;
    if (rule.maxNormalY !== undefined && ny > rule.maxNormalY) continue;
    if (rule.mask && r() > rule.mask(x, z, h)) continue;
    if (keep.some((k) => Math.hypot(x - k.p[0], z - k.p[1]) < k.r)) continue;
    if (rule.avoidPaths && PATHS.some((p) => distToPolyline(x, z, p) < rule.avoidPaths!)) continue;
    if (distToSegment(x, z, POI.pier[0], POI.pier[1], POI.pierEnd[0], POI.pierEnd[1]) < 3) continue;
    if (spacing2 > 0 && out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < spacing2)) continue;
    out.push({ x, z, y: h, r });
  }
  return out;
}

export const forestMask = (x: number, z: number) => {
  const d = Math.hypot(x - POI.forest[0], z - POI.forest[1]);
  return d < 50 ? 1 : d < 90 ? 0.45 : 0.18;
};

/** Instanced mesh with simple per-instance show/hide/shake. */
export class InstancedSet {
  readonly mesh: THREE.InstancedMesh;
  private mats: THREE.Matrix4[] = [];
  count = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, capacity: number, opts: { cast?: boolean; receive?: boolean; name?: string } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, capacity));
    this.mesh.count = 0;
    this.mesh.castShadow = opts.cast ?? true;
    this.mesh.receiveShadow = opts.receive ?? true;
    this.mesh.name = opts.name ?? 'instanced';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  add(m: THREE.Matrix4, color?: THREE.Color): number {
    const i = this.count++;
    this.mats[i] = m.clone();
    this.mesh.setMatrixAt(i, m);
    if (color) { this.mesh.setColorAt(i, color); if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
    this.mesh.count = this.count;
    return i;
  }
  setVisible(i: number, v: boolean) {
    this.mesh.setMatrixAt(i, v ? this.mats[i] : ZERO);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  setOffset(i: number, offset: THREE.Matrix4) {
    _m.multiplyMatrices(this.mats[i], offset);
    this.mesh.setMatrixAt(i, _m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  base(i: number) { return this.mats[i]; }
  finalize() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4();

export const composeM = (x: number, y: number, z: number, rotY: number, s: number | THREE.Vector3, tiltX = 0, tiltZ = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, rotY, tiltZ)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : s,
  );
