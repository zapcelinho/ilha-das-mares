// Arrows in flight: gravity, hits against creatures, sticking into the ground (recoverable), and a light trail.
import * as THREE from 'three';
import { buildArrow } from '../entities/toolModels';

export interface ArrowTarget {
  pos: THREE.Vector3;
  radius: number;
  alive: boolean;
  object: THREE.Object3D;
}

interface Arrow {
  obj: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  dmg: number;
  stuck: number; // seconds left stuck in the ground (0 = flying)
  life: number;
  recoverable: boolean;
  trail: Trail | null;
}

/** Bow handling: energy cost of keeping the string pulled. */
export const BOW = {
  /** energy per second just holding the bow up (draw 0) */
  holdCost: 3,
  /** extra energy per second at full draw */
  drawCost: 9,
  /** below this energy the bow cannot be raised */
  minStamina: 8,
};
/** Energy spent in `dt` seconds with the string pulled `draw` (0..1). Full draw costs 12/s: ~8 s with 100 of energy. */
export function bowStaminaCost(draw: number, dt: number): number {
  const d = Math.max(0, Math.min(1, draw));
  return (BOW.holdCost + BOW.drawCost * d) * dt;
}

const GRAVITY = 9.8 * 0.55; // arrows float a little: readable arcs, forgiving aim
const _prev = new THREE.Vector3(), _seg = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _fwd = new THREE.Vector3(0, 0, 1);
const _closest = new THREE.Vector3(), _toC = new THREE.Vector3();

// ---- trail: a camera-facing ribbon through the last positions of the arrow, thin and faded at the tail ----
const TRAIL_POINTS = 18;    // samples kept
const TRAIL_STEP = 0.32;    // meters between samples (≈ 5.5 m of trail at most)
const TRAIL_WIDTH = 0.055;   // half width at the head
const TRAIL_FADE = 0.35;    // seconds to vanish after the arrow stops

class Trail {
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private count = 0;
  private pos: Float32Array;
  private col: Float32Array;
  /** 1 while following the arrow, then fades to 0 */
  fade = 1;
  following = true;

  constructor(mat: THREE.Material, start: THREE.Vector3) {
    for (let i = 0; i < TRAIL_POINTS; i++) this.pts.push(new THREE.Vector3());
    this.pts[0].copy(start); this.count = 1;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(TRAIL_POINTS * 2 * 3);
    this.col = new Float32Array(TRAIL_POINTS * 2 * 4);
    const idx: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** the head follows the arrow; a new sample is kept every TRAIL_STEP meters */
  push(head: THREE.Vector3) {
    if (this.count > 1 && this.pts[1].distanceToSquared(head) < TRAIL_STEP * TRAIL_STEP) { this.pts[0].copy(head); return; }
    const last = this.pts[TRAIL_POINTS - 1];
    for (let i = TRAIL_POINTS - 1; i > 0; i--) this.pts[i] = this.pts[i - 1];
    this.pts[0] = last.copy(head);
    this.count = Math.min(TRAIL_POINTS, this.count + 1);
  }

  /** after the arrow stops, the tail catches up with the head */
  shrink() { if (this.count > 1) this.count--; }

  build(cam: THREE.Vector3) {
    const n = this.count;
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      // tangent from neighbours, side = tangent × view direction
      const a = this.pts[Math.max(0, Math.min(i - 1, n - 1))], b = this.pts[Math.min(i + 1, n - 1)];
      _seg.subVectors(a, b);
      if (_seg.lengthSq() < 1e-8) _seg.set(0, 0, 1);
      _toC.subVectors(cam, p);
      _c.crossVectors(_seg, _toC).normalize();
      const t = n > 1 ? Math.min(1, i / (n - 1)) : 1; // 0 at the head, 1 at the tail
      const w = TRAIL_WIDTH * (1 - t) * (0.4 + 0.6 * this.fade);
      const k = i * 6;
      this.pos[k] = p.x + _c.x * w; this.pos[k + 1] = p.y + _c.y * w; this.pos[k + 2] = p.z + _c.z * w;
      this.pos[k + 3] = p.x - _c.x * w; this.pos[k + 4] = p.y - _c.y * w; this.pos[k + 5] = p.z - _c.z * w;
      const alpha = i >= n ? 0 : (1 - t) * (1 - t) * 0.6 * this.fade;
      for (let s = 0; s < 2; s++) {
        const c = (i * 2 + s) * 4;
        // warm white head, golden tail (the island's light)
        this.col[c] = 1; this.col[c + 1] = 0.97 - 0.15 * t; this.col[c + 2] = 0.88 - 0.35 * t; this.col[c + 3] = alpha;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}

export class Archery {
  readonly group = new THREE.Group();
  private arrows: Arrow[] = [];
  private trails: Trail[] = [];
  private trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: true });

  constructor() { this.group.name = 'arrows'; }

  fire(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number) {
    const obj = buildArrow();
    this.group.add(obj);
    const trail = new Trail(this.trailMat, origin);
    this.group.add(trail.mesh);
    this.trails.push(trail);
    const a: Arrow = { obj, pos: origin.clone(), vel: dir.clone().normalize().multiplyScalar(speed), dmg, stuck: 0, life: 6, recoverable: Math.random() < 0.6, trail };
    this.orient(a);
    this.arrows.push(a);
  }

  /** arrows currently flying (for tests and debug) */
  get flying() { return this.arrows.filter((a) => a.stuck <= 0).length; }

  private orient(a: Arrow) {
    a.obj.position.copy(a.pos);
    _q.setFromUnitVectors(_fwd, _c.copy(a.vel).normalize());
    a.obj.quaternion.copy(_q);
  }

  private release(a: Arrow) {
    if (a.trail) a.trail.following = false;
    a.trail = null;
  }

  /**
   * Advance arrows. `hit` is called with the first target whose sphere the arrow passes through this frame.
   * Returns how many stuck arrows the player picked up.
   */
  update(dt: number, groundAt: (x: number, z: number) => number, targets: Iterable<ArrowTarget>,
    hit: (t: ArrowTarget, dmg: number, at: THREE.Vector3) => void, player: THREE.Vector3, camera?: THREE.Vector3): number {
    let picked = 0;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      if (a.stuck > 0) {
        a.stuck -= dt;
        // walking over a stuck arrow picks it up
        if (a.recoverable && Math.hypot(a.pos.x - player.x, a.pos.z - player.z) < 1.3 && Math.abs(a.pos.y - player.y) < 2) { picked++; a.stuck = 0; }
        if (a.stuck <= 0) this.remove(i);
        continue;
      }
      a.life -= dt;
      _prev.copy(a.pos);
      a.vel.y -= GRAVITY * dt;
      a.pos.addScaledVector(a.vel, dt);
      // creature hit: segment vs sphere around the body
      let struck = false;
      _seg.subVectors(a.pos, _prev);
      const segLen2 = _seg.lengthSq();
      for (const t of targets) {
        if (!t.alive || !t.object.visible) continue;
        _c.copy(t.pos); _c.y += t.radius * 0.8;
        const k = segLen2 > 0 ? Math.max(0, Math.min(1, _toC.copy(_c).sub(_prev).dot(_seg) / segLen2)) : 0;
        _closest.copy(_prev).addScaledVector(_seg, k);
        if (_closest.distanceTo(_c) < t.radius + 0.25) {
          a.trail?.push(_closest);
          hit(t, a.dmg, _closest.clone());
          struck = true;
          break;
        }
      }
      if (struck) { this.remove(i); continue; }
      // ground: stick in, tilted along the flight
      const g = groundAt(a.pos.x, a.pos.z);
      if (a.pos.y <= g + 0.05) {
        a.pos.y = g + 0.12;
        a.stuck = 12;
        a.trail?.push(a.pos);
        this.release(a);
        this.orient(a);
        continue;
      }
      if (a.life <= 0) { this.remove(i); continue; }
      a.trail?.push(a.pos);
      this.orient(a);
    }
    // trails: follow, then shrink and fade once their arrow stopped
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      if (!t.following) {
        t.fade -= dt / TRAIL_FADE;
        t.shrink();
        if (t.fade <= 0) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); this.trails.splice(i, 1); continue; }
      }
      if (camera) t.build(camera);
    }
    return picked;
  }

  private remove(i: number) {
    const a = this.arrows[i];
    this.release(a);
    this.group.remove(a.obj);
    this.arrows.splice(i, 1);
  }
}
