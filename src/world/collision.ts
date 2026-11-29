// Lightweight kinematic collision world: heightfield + vertical cylinders + oriented boxes.
// Chosen over a full rigid-body engine (Rapier) because the game only needs a robust character
// controller on a heightfield with static props: no stacking, no ragdolls. See docs/TECNICO.md.
import * as THREE from 'three';
import { heightAt } from './terrain';

export interface Collider {
  id: number;
  kind: 'circle' | 'box';
  x: number; z: number;
  r: number; // circle radius
  hw: number; hd: number; rot: number; // box half extents + yaw
  bottom: number; top: number;
  /** if true the top can be stood upon */
  walkable: boolean;
  active: boolean;
  tag?: string;
}

const CELL = 8;
/** how far past the edge of a walkable top a foot still stands on it (m) */
export const GROUND_EDGE = 0.03;
let nextId = 1;

export class CollisionWorld {
  private cells = new Map<string, Collider[]>();
  readonly all: Collider[] = [];

  private key(i: number, j: number) { return i + ',' + j; }
  private boundsOf(c: Collider) {
    const ext = c.kind === 'circle' ? c.r : Math.hypot(c.hw, c.hd);
    return [Math.floor((c.x - ext) / CELL), Math.floor((c.z - ext) / CELL), Math.floor((c.x + ext) / CELL), Math.floor((c.z + ext) / CELL)];
  }
  private insert(c: Collider) {
    const [i0, j0, i1, j1] = this.boundsOf(c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j);
      let arr = this.cells.get(k);
      if (!arr) this.cells.set(k, (arr = []));
      arr.push(c);
    }
  }
  addCircle(x: number, z: number, r: number, bottom: number, top: number, opts: Partial<Collider> = {}): Collider {
    const c: Collider = { id: nextId++, kind: 'circle', x, z, r, hw: 0, hd: 0, rot: 0, bottom, top, walkable: false, active: true, ...opts };
    this.all.push(c); this.insert(c); return c;
  }
  addBox(x: number, z: number, hw: number, hd: number, rot: number, bottom: number, top: number, opts: Partial<Collider> = {}): Collider {
    const c: Collider = { id: nextId++, kind: 'box', x, z, r: 0, hw, hd, rot, bottom, top, walkable: true, active: true, ...opts };
    this.all.push(c); this.insert(c); return c;
  }

  /** Takes a collider out of the world for good (procedural islands unloading their trees and rocks). */
  remove(c: Collider) {
    const [i0, j0, i1, j1] = this.boundsOf(c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j);
      const arr = this.cells.get(k);
      if (!arr) continue;
      const at = arr.indexOf(c);
      if (at >= 0) arr.splice(at, 1);
      if (!arr.length) this.cells.delete(k);
    }
    const at = this.all.indexOf(c);
    if (at >= 0) this.all.splice(at, 1);
    c.active = false;
  }

  private seen = new Set<number>();
  private out: Collider[] = [];
  query(x: number, z: number, radius: number): Collider[] {
    this.out.length = 0; this.seen.clear();
    const i0 = Math.floor((x - radius) / CELL), i1 = Math.floor((x + radius) / CELL);
    const j0 = Math.floor((z - radius) / CELL), j1 = Math.floor((z + radius) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const arr = this.cells.get(this.key(i, j));
      if (!arr) continue;
      for (const c of arr) if (c.active && !this.seen.has(c.id)) { this.seen.add(c.id); this.out.push(c); }
    }
    return this.out;
  }

  /** Signed distance in XZ from point to collider footprint (negative inside). Writes push normal. */
  static sdf(c: Collider, x: number, z: number, n?: { x: number; z: number }): number {
    if (c.kind === 'circle') {
      const dx = x - c.x, dz = z - c.z;
      const d = Math.hypot(dx, dz) || 1e-5;
      if (n) { n.x = dx / d; n.z = dz / d; }
      return d - c.r;
    }
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const dx = x - c.x, dz = z - c.z;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    const qx = Math.abs(lx) - c.hw, qz = Math.abs(lz) - c.hd;
    let nx = 0, nz = 0, d: number;
    if (qx > 0 || qz > 0) {
      const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
      d = Math.hypot(ox, oz);
      nx = (ox * Math.sign(lx)) / (d || 1); nz = (oz * Math.sign(lz)) / (d || 1);
    } else {
      d = Math.max(qx, qz);
      if (qx > qz) nx = Math.sign(lx); else nz = Math.sign(lz);
    }
    if (n) { n.x = nx * cs + nz * sn; n.z = -nx * sn + nz * cs; }
    return d;
  }

  /**
   * Highest supporting surface under (x,z) that is not above footY+step.
   * The point counts as "on" a walkable top up to its very edge (plus a hair), so two blocks that touch — like the
   * steps of a stair — leave no seam in between where the foot would drop to the ground below.
   */
  groundAt(x: number, z: number, footY: number, step = 0.5, radius = 0.25): { y: number; onCollider: Collider | null } {
    let y = heightAt(x, z);
    let on: Collider | null = null;
    for (const c of this.query(x, z, radius + 1)) {
      if (!c.walkable) continue;
      if (CollisionWorld.sdf(c, x, z) < GROUND_EDGE && c.top <= footY + step && c.top > y) { y = c.top; on = c; }
    }
    return { y, onCollider: on };
  }

  /** Push a vertical capsule (feet at pos.y) out of colliders. Returns true if anything was hit. */
  resolve(pos: THREE.Vector3, radius: number, height: number, step = 0.5): boolean {
    let hit = false;
    const n = { x: 0, z: 0 };
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of this.query(pos.x, pos.z, radius + 1)) {
        if (pos.y >= c.top - (c.walkable ? step : 0.05) || pos.y + height <= c.bottom) continue;
        const d = CollisionWorld.sdf(c, pos.x, pos.z, n);
        if (d < radius) {
          const push = radius - d;
          pos.x += n.x * push; pos.z += n.z * push;
          moved = hit = true;
        }
      }
      if (!moved) break;
    }
    return hit;
  }

  /** Is a point inside solid geometry (used by the camera)? */
  pointBlocked(p: THREE.Vector3, radius: number): boolean {
    if (p.y < heightAt(p.x, p.z) + radius) return true;
    for (const c of this.query(p.x, p.z, radius + 1)) {
      if (p.y > c.top + radius || p.y < c.bottom - radius) continue;
      if (CollisionWorld.sdf(c, p.x, p.z) < radius) return true;
    }
    return false;
  }
}
