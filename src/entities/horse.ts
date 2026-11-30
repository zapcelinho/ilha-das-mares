// Caju, Manuella's horse — the first mount. Quaternius "Horse" (CC0) with its own animations,
// a painted saddle and blanket, and a small kinematic controller that respects the terrain and the sea.
import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { fitHeight, prop, propClips } from '../render/assets';
import type { CollisionWorld } from '../world/collision';
import { heightAt, normalAt } from '../world/terrain';
import { isSafeGround, nearestSafeGround } from '../gameplay/horseSafety';

export interface RideInput { x: number; z: number; sprint: boolean; jump: boolean }

export const HORSE = {
  name: 'Caju',
  height: 2.35,
  walk: 4.6, gallop: 12.5,
  turnWalk: 3.4, turnGallop: 2.1,
  accel: 3.2, brake: 6,
  jump: 6.4,
  /** deepest water the horse will wade into when ridden or grazing */
  maxDepth: 0.95,
  /** in deeper water it swims: the body floats this far below the surface, head and neck out */
  swimDepth: 1.25,
};

export class Horse {
  readonly root = new THREE.Group();
  private model: THREE.Object3D | null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = '';
  readonly pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  private vy = 0;
  grounded = true;
  mode: 'free' | 'follow' | 'ridden' = 'free';
  readonly home = new THREE.Vector3();
  private idleT = 0;
  private target = new THREE.Vector3();
  /** saddle point in world space (where the rider sits) */
  readonly saddle = new THREE.Vector3();
  private saddleAnchor = new THREE.Object3D();
  /** safe ground it is heading for (out of the sea / off ground the high tide will cover); null = none needed */
  private rescue: { x: number; z: number } | null = null;
  private safetyT = 0;
  /** true while its body is in water too deep to stand in */
  swimming = false;

  constructor(private collision: CollisionWorld) {
    this.model = prop('Horse', { recolor: { Main: 0xb8743e, Main_Dark: 0x7a4626, Main_Light: 0xe8c9a0, Hair: 0x3a2418 } });
    if (this.model) {
      fitHeight(this.model, HORSE.height);
      this.model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
      this.root.add(this.model);
      const clips = propClips('Horse');
      if (clips.length) {
        this.mixer = new THREE.AnimationMixer(this.model);
        for (const c of clips) this.actions.set(c.name.split('|').pop()!, this.mixer.clipAction(c));
      }
      this.attachSaddle();
    } else {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.2, 4, 8), new THREE.MeshStandardMaterial({ color: 0xb8743e, flatShading: true }));
      body.rotation.x = Math.PI / 2; body.position.y = 1.2;
      this.root.add(body);
      this.saddleAnchor.position.set(0, 1.62, 0);
      this.root.add(this.saddleAnchor);
    }
    this.play('Idle');
  }
  get object() { return this.root; }

  /** saddle + coral blanket, parented to the spine bone so they ride along with the gallop */
  private attachSaddle() {
    let bone: THREE.Object3D | null = null;
    this.model!.traverse((o) => {
      if (bone || !(o as THREE.Bone).isBone) return;
      if (/spine|body|torso|chest|back/i.test(o.name)) bone = o;
    });
    const host = bone ?? this.root;
    const saddle = new THREE.Group();
    const leather = new THREE.MeshStandardMaterial({ color: 0x7a4626, roughness: 0.75, flatShading: true });
    // (the flat coral blanket was removed: on the animated spine it stuck out sideways like a red board)
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.12, 10, 1), leather); seat.scale.set(1, 1, 1.45);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.14, 6), leather); pommel.position.set(0, 0.1, 0.3);
    const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.06), leather); cantle.position.set(0, 0.08, -0.36);
    for (const m of [seat, pommel, cantle]) { m.castShadow = true; saddle.add(m); }
    // place the saddle at the middle of the back, measured on the posed model
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.model!);
    const top = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + (box.max.y - box.min.y) * 0.69, (box.min.z + box.max.z) / 2);
    if (host !== this.root) {
      host.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(host.matrixWorld).invert();
      const local = top.clone().applyMatrix4(inv);
      saddle.position.copy(local);
      // undo the bone's world scale/rotation so the saddle keeps its size and stays level at rest
      const ws = new THREE.Vector3(); const wq = new THREE.Quaternion(); host.matrixWorld.decompose(new THREE.Vector3(), wq, ws);
      saddle.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
      saddle.quaternion.copy(wq).invert();
      this.saddleAnchor.position.set(0, 0.12, 0);
      saddle.add(this.saddleAnchor);
      host.add(saddle);
    } else {
      saddle.position.copy(top);
      this.saddleAnchor.position.set(0, 0.12, 0);
      saddle.add(this.saddleAnchor);
      this.root.add(saddle);
    }
  }

  private play(name: string, fade = 0.25) {
    if (name === this.current || !this.mixer) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.actions.get(this.current);
    next.reset(); next.enabled = true; next.setLoop(THREE.LoopRepeat, Infinity); next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    this.current = name;
  }

  place(x: number, z: number, yaw: number) {
    this.pos.set(x, this.collision.groundAt(x, z, 999).y, z);
    this.yaw = yaw; this.speed = 0; this.vy = 0;
    this.root.position.copy(this.pos);
    this.root.rotation.y = yaw;
  }
  call(to: THREE.Vector3) { if (this.mode !== 'ridden') { this.mode = 'follow'; this.target.copy(to); this.rescue = null; } }

  /**
   * Left alone, Caju never stays where the sea can reach: if it stands in water, or its grazing spot is ground the
   * high tide will cover (dry sand at low tide), it heads for the nearest ground the tide never reaches.
   */
  private keepSafe(dt: number, waterLevel: number) {
    this.safetyT -= dt;
    if (this.safetyT > 0 || this.mode !== 'free') return;
    this.safetyT = 1.5;
    if (this.rescue) return;
    const wet = waterLevel - this.pos.y > 0.25;
    if (!wet && isSafeGround(heightAt, this.home.x, this.home.z)) return;
    const to = nearestSafeGround(heightAt, this.pos.x, this.pos.z);
    if (to && Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 1.2) this.rescue = to;
    else if (to) this.home.set(to.x, 0, to.z);
  }
  /** after a save is loaded or the rider gets off: graze here, unless the tide can reach this spot */
  settle() { this.home.copy(this.pos); this.rescue = null; this.safetyT = 0; }

  update(dt: number, waterLevel: number, ride: RideInput | null, followTarget: THREE.Vector3) {
    this.mixer?.update(dt);
    let wantSpeed = 0, wantYaw = this.yaw, turn = HORSE.turnWalk;
    if (this.mode === 'ridden' && ride) {
      const mag = Math.min(1, Math.hypot(ride.x, ride.z));
      if (mag > 0.1) {
        wantYaw = Math.atan2(ride.x, ride.z);
        wantSpeed = mag * (ride.sprint ? HORSE.gallop : HORSE.walk);
      }
      turn = this.speed > 7 ? HORSE.turnGallop : HORSE.turnWalk;
      if (ride.jump && this.grounded) { this.vy = HORSE.jump; this.grounded = false; }
    } else if (this.rescue && this.mode === 'free') {
      // walking (or swimming) back to dry ground
      const dx = this.rescue.x - this.pos.x, dz = this.rescue.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.2) { this.home.set(this.rescue.x, 0, this.rescue.z); this.rescue = null; this.idleT = 3; }
      else { wantYaw = Math.atan2(dx, dz); wantSpeed = this.swimming ? 2.4 : HORSE.walk; }
    } else if (this.mode === 'follow') {
      this.target.copy(followTarget);
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.5) this.mode = 'free';
      else { wantYaw = Math.atan2(dx, dz); wantSpeed = this.swimming ? 2.4 : d > 20 ? HORSE.gallop * 0.8 : HORSE.walk; }
      this.home.copy(this.pos);
    } else {
      // grazing: tiny wanders around its spot
      this.idleT -= dt;
      if (this.idleT < 0) {
        this.idleT = 4 + Math.random() * 6;
        const tx = this.home.x + (Math.random() - 0.5) * 5, tz = this.home.z + (Math.random() - 0.5) * 5;
        // never wander down to where the tide comes in
        this.target.set(isSafeGround(heightAt, tx, tz) ? tx : this.home.x, 0, isSafeGround(heightAt, tx, tz) ? tz : this.home.z);
      }
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
      if (Math.hypot(dx, dz) > 0.8 && this.idleT > 2) { wantYaw = Math.atan2(dx, dz); wantSpeed = 1.2; }
    }
    // steering: a horse turns its body gradually, it can't strafe
    const dyaw = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += clamp(dyaw, -turn * dt, turn * dt);
    if (Math.abs(dyaw) > 1.6) wantSpeed *= 0.35; // sharp turn: slow down first
    this.speed = damp(this.speed, wantSpeed, wantSpeed > this.speed ? HORSE.accel : HORSE.brake, dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const nx = this.pos.x + fx * this.speed * dt, nz = this.pos.z + fz * this.speed * dt;
    const g = this.collision.groundAt(nx, nz, this.pos.y + 0.6, 0.6, 0.6);
    const n = normalAt(nx, nz);
    const tooSteep = !g.onCollider && n.y < 0.7 && g.y > this.pos.y + 0.05;
    const mayswim = this.mode === 'follow' || (this.mode === 'free' && !!this.rescue);
    const tooDeep = !mayswim && waterLevel - g.y > HORSE.maxDepth && waterLevel - g.y > waterLevel - this.pos.y;
    if (tooSteep || tooDeep || g.y - this.pos.y > 0.8) {
      this.speed *= 0.3;
    } else { this.pos.x = nx; this.pos.z = nz; }
    this.collision.resolve(this.pos, 0.75, 1.6, 0.55);
    // vertical
    const seabed = this.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6, 0.6, 0.6).y;
    this.swimming = waterLevel - seabed > HORSE.swimDepth;
    const ground = this.swimming ? waterLevel - HORSE.swimDepth : seabed;
    this.vy -= 22 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; this.grounded = true; }
    else if (this.grounded && this.pos.y - ground < 0.5 && this.vy <= 0) { this.pos.y = ground; this.vy = 0; }
    else this.grounded = false;

    if (this.mode !== 'ridden') this.keepSafe(dt, waterLevel);

    // animation
    if (!this.grounded) this.play('Gallop_Jump', 0.12);
    else if (this.speed > 7) this.play('Gallop');
    else if (this.speed > 0.3) this.play('Walk');
    else if (this.mode === 'free' && this.idleT < 2.5) this.play('Eating');
    else this.play('Idle');
    const walkAct = this.actions.get('Walk'), galAct = this.actions.get('Gallop');
    if (walkAct) walkAct.timeScale = clamp(this.speed / 2.6, 0.5, 1.8);
    if (galAct) galAct.timeScale = clamp(this.speed / 11, 0.7, 1.3);

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    this.saddleAnchor.getWorldPosition(this.saddle);
  }
}
