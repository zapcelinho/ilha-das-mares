// Arrows in flight: gravity, hits against creatures, sticking into the ground (recoverable).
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
}

const GRAVITY = 9.8 * 0.55; // arrows float a little: readable arcs, forgiving aim
const _prev = new THREE.Vector3(), _seg = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _fwd = new THREE.Vector3(0, 0, 1);

export class Archery {
  readonly group = new THREE.Group();
  private arrows: Arrow[] = [];

  constructor() { this.group.name = 'arrows'; }

  fire(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number) {
    const obj = buildArrow();
    this.group.add(obj);
    const a: Arrow = { obj, pos: origin.clone(), vel: dir.clone().normalize().multiplyScalar(speed), dmg, stuck: 0, life: 6, recoverable: Math.random() < 0.6 };
    this.orient(a);
    this.arrows.push(a);
  }

  private orient(a: Arrow) {
    a.obj.position.copy(a.pos);
    _q.setFromUnitVectors(_fwd, _c.copy(a.vel).normalize());
    a.obj.quaternion.copy(_q);
  }

  /**
   * Advance arrows. `hit` is called with the first target whose sphere the arrow passes through this frame.
   * Returns how many stuck arrows the player picked up.
   */
  update(dt: number, groundAt: (x: number, z: number) => number, targets: Iterable<ArrowTarget>,
    hit: (t: ArrowTarget, dmg: number, at: THREE.Vector3) => void, player: THREE.Vector3): number {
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
        const k = segLen2 > 0 ? Math.max(0, Math.min(1, _c.clone().sub(_prev).dot(_seg) / segLen2)) : 0;
        const closest = _prev.clone().addScaledVector(_seg, k);
        if (closest.distanceTo(_c) < t.radius + 0.25) {
          hit(t, a.dmg, closest);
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
        this.orient(a);
        continue;
      }
      if (a.life <= 0) { this.remove(i); continue; }
      this.orient(a);
    }
    return picked;
  }

  private remove(i: number) {
    const a = this.arrows[i];
    this.group.remove(a.obj);
    this.arrows.splice(i, 1);
  }
}
