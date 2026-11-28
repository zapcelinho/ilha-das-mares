import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { CollisionWorld } from '../world/collision';
import { heightAt } from '../world/terrain';

const _pivot = new THREE.Vector3(), _dir = new THREE.Vector3(), _eye = new THREE.Vector3(), _p = new THREE.Vector3(), _look = new THREE.Vector3(), _fp = new THREE.Vector3();

/** Third-person orbit camera with collision, zoom and optional first-person mode. */
export class CameraRig {
  yaw = Math.PI; // camera looks along -yaw... (see update)
  pitch = 0.22;
  distance = 5.2;
  private curDist = 5.2;
  firstPerson = false;
  /** over-the-shoulder offsets (meters) */
  shoulderSide = 0.65;
  shoulderUp = 0.45;
  /** the player is diving: the camera may follow below the surface */
  allowUnderwater = false;
  /** drawing the bow: camera tucks closer over the shoulder */
  aiming = false;
  aimK = 0;
  /** extra pull-back (e.g. on horseback) */
  extraDist = 0;
  private extraK = 0;
  private target = new THREE.Vector3();
  private shake = 0;
  private shakeT = 0;
  readonly lookDir = new THREE.Vector3();
  constructor(readonly camera: THREE.PerspectiveCamera, private collision: CollisionWorld) {}

  addShake(v: number) { this.shake = Math.min(1, this.shake + v); }

  snap(focus: THREE.Vector3) {
    this.target.copy(focus);
    this.curDist = this.distance;
  }

  update(dt: number, focus: THREE.Vector3, look: { dx: number; dy: number; zoom: number }, waterLevel: number, headVisible: (v: boolean) => void) {
    this.yaw -= look.dx;
    // can look straight up (~89°; exactly 90° makes lookAt degenerate) and well down
    this.pitch = clamp(this.pitch + look.dy, -1.55, 1.3);
    if (!this.firstPerson) this.distance = clamp(this.distance + look.zoom * 0.6, 2.2, 10);
    // smooth focus (keeps motion soft but responsive)
    this.target.x = damp(this.target.x, focus.x, 18, dt);
    this.target.z = damp(this.target.z, focus.z, 18, dt);
    this.target.y = damp(this.target.y, focus.y, 10, dt);

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // direction from target to camera
    const dir = _dir.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);
    this.lookDir.copy(dir).negate();
    const eye = _eye.copy(this.target); eye.y += this.firstPerson ? 1.45 : 1.55;
    if (this.firstPerson) {
      this.camera.position.copy(eye).addScaledVector(this.lookDir, 0.12);
      this.camera.lookAt(_fp.copy(eye).addScaledVector(this.lookDir, 10));
      headVisible(false);
    } else {
      // over-the-shoulder pivot: above and to the right of the head, so the hero sits lower-left
      // on screen and the crosshair in the middle stays clear (classic third-person framing)
      this.aimK = damp(this.aimK, this.aiming ? 1 : 0, 10, dt);
      const zoomK = clamp((this.distance - 2.2) / 3, 0.45, 1) * (1 + 0.35 * this.aimK);
      const pivot = _pivot.copy(eye);
      pivot.y += this.shoulderUp * zoomK;
      pivot.x += -this.lookDir.z * this.shoulderSide * zoomK;
      pivot.z += this.lookDir.x * this.shoulderSide * zoomK;
      // keep the pivot itself out of walls/terrain
      if (this.collision.pointBlocked(pivot, 0.2)) pivot.copy(eye);
      // collision: march out until blocked
      this.extraK = damp(this.extraK, this.extraDist, 3, dt);
      const want = (this.distance + this.extraK) * (1 - 0.42 * this.aimK);
      let allowed = want;
      const p = _p;
      for (let d = 0.4; d <= want; d += 0.2) {
        p.copy(pivot).addScaledVector(dir, d);
        if (this.collision.pointBlocked(p, 0.25)) { allowed = Math.max(0.6, d - 0.25); break; }
      }
      this.curDist = allowed < this.curDist ? allowed : damp(this.curDist, allowed, 4, dt);
      this.camera.position.copy(pivot).addScaledVector(dir, this.curDist);
      const minY = Math.max(heightAt(this.camera.position.x, this.camera.position.z) + 0.3, this.allowUnderwater ? -999 : waterLevel + 0.25);
      if (this.camera.position.y < minY) this.camera.position.y = minY;
      // look straight along the aim direction through the pivot
      const lookAt = _look.copy(pivot).addScaledVector(this.lookDir, 6);
      this.camera.lookAt(lookAt);
      headVisible(this.curDist > 0.9);
    }
    // shake
    if (this.shake > 0) {
      this.shakeT += dt * 40;
      const s = this.shake * this.shake * 0.12;
      this.camera.position.x += Math.sin(this.shakeT * 1.3) * s;
      this.camera.position.y += Math.sin(this.shakeT * 1.7 + 1) * s;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
  }
  /** yaw the player should face to look where the camera looks */
  get aimYaw() { return Math.atan2(this.lookDir.x, this.lookDir.z); }
}
