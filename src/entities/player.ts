import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { CharacterRig, EXPLORER, type ActionKind } from './characterRig';
import { useExplorerModel } from './skinnedModel';
import { useExplorerRig } from './mixamoBody';
import { buildArrow, buildBow, buildShield, buildTool, buildTorchModel } from './toolModels';
import { FlameFx } from '../render/flame';
import type { CollisionWorld } from '../world/collision';
import { heightAt, normalAt } from '../world/terrain';
import { WORLD } from '../world/layout';
import { TOOLS, type ToolId } from '../gameplay/items';
import { BOW, bowStaminaCost } from '../gameplay/archery';

export interface MoveIntent {
  x: number; z: number; // world-space desired direction (len 0..1)
  sprint: boolean; jump: boolean; crouch: boolean;
  aimYaw: number; // camera yaw, used when attacking/blocking
  /** in water: held to swim up (Space) / dive down (C or Ctrl) */
  rise?: boolean; dive?: boolean;
}

/** Swimming tuning (seconds / per-second rates). Stamina pays for swimming; breath only drains with the head underwater. */
export const SWIM = {
  maxBreath: 100,
  breathDrain: 4.5, // ≈22 s with the head underwater
  breathRefill: 35,
  drownDps: 10,
  staminaMove: 6, staminaSprint: 11, staminaVertical: 4,
  staminaIdleRegen: 10, staminaSurfaceRegen: 15,
  /** stamina needed to swim again after running out */
  recoverAt: 35,
  sinkSpeed: 0.75, diveSpeed: 2.3, riseSpeed: 2.6,
};

const ACTION_DUR: Record<ActionKind, number> = {
  none: 0, attack: 0.55, gather: 0.6, roll: 0.55, hurt: 0.35, interact: 0.7, block: 999, drink: 0.9, wave: 1.5, fish: 999, aim: 999, whistle: 1.1,
};

export class Player {
  readonly rig = new CharacterRig(EXPLORER);
  readonly object = this.rig.root;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  swimming = false;
  wading = 0;
  crouching = false;
  sprinting = false;
  hp = 100; maxHp = 100;
  stamina = 100; maxStamina = 100;
  staminaLock = 0;
  /** air held underwater */
  breath = SWIM.maxBreath;
  /** head below the surface */
  underwater = false;
  /** ran out of stamina in deep water: sinks until it recovers */
  exhausted = false;
  /** losing health for lack of air */
  drowning = false;
  /** set by the game: callback when exhaustion starts (for a hint) */
  onExhausted: () => void = () => {};
  /** riding a horse: the game places the player on the saddle and skips normal physics */
  mounted = false;
  /** horse speed while mounted (drives the riding bounce) */
  rideSpeed = 0;
  equipped: ToolId = 'mao';
  action: ActionKind = 'none';
  actionT = 0; // 0..1
  private actionTime = 0;
  private actionDur = 0;
  combo = 0;
  private comboWindow = 0;
  strikeFired = false;
  invuln = 0;
  blockStart = -1;
  dead = false;
  surfaceY = 0;
  private stepPhase = 0;
  onStep: (strength: number) => void = () => {};
  onStrike: (kind: ActionKind, combo: number) => void = () => {};
  onLand: (speed: number) => void = () => {};
  onSplash: () => void = () => {};
  private toolMeshes = new Map<ToolId, THREE.Object3D | null>();
  private time = 0;
  private wasSwimming = false;
  readonly forward = new THREE.Vector3(0, 0, 1);
  frozen = false;
  sitting = false;
  /** class-tree modifiers */
  speedMul = 1;
  rollCostMul = 1;
  parryWindow = 0.28;
  readonly torch = buildTorchModel();
  readonly torchFlame = new FlameFx(0.32, 0xfff0b0, 0xff7a24, 2);
  torchLit = false;
  /** wooden shield: owned → shown on the left forearm while blocking */
  readonly shield = buildShield();
  hasShield = false;
  /** world-space tip of the fishing rod (line start) */
  readonly rodTip = new THREE.Vector3();

  constructor(private collision: CollisionWorld) {
    // explorer made in Meshy: the rigged one with its clips, else the static one skinned to this rig,
    // else the procedural body stays
    if (!useExplorerRig(this.rig)) useExplorerModel(this.rig);
    for (const id of Object.keys(TOOLS) as ToolId[]) {
      const m = buildTool(id);
      if (m) { m.visible = false; this.rig.handR.add(m); }
      this.toolMeshes.set(id, m);
    }
    this.rig.handL.add(this.torch.root);
    this.torch.tip.add(this.torchFlame.group);
    this.torch.root.visible = false;
    this.rig.handL.add(this.shield);
    this.rig.handL.add(this.bow);
    this.bow.visible = false;
    // the nocked arrow lives on the body, along the aim line at chest height (robust against arm poses)
    this.object.add(this.nocked);
    this.nocked.position.set(0.1, 1.38, 0.1);
    this.nocked.visible = false;
    // held up in the left fist, studded face toward the enemy
    this.shield.position.set(0.06, -0.04, 0.1);
    this.shield.rotation.set(0, Math.PI, 0);
    this.shield.visible = false;
  }

  /** cast the line: stands still holding the rod out until reeled in */
  startFishing() {
    if (this.dead || this.swimming || this.equipped !== 'vara') return false;
    if (this.action !== 'none') return false;
    this.action = 'fish'; this.actionT = 0; this.actionTime = 0;
    return true;
  }
  stopFishing() { if (this.action === 'fish') { this.action = 'none'; this.actionT = 0; } }
  get fishing() { return this.action === 'fish'; }

  setTorch(lit: boolean) { this.torchLit = lit; this.torch.root.visible = lit; }

  equip(id: ToolId) {
    this.equipped = id;
    for (const [k, m] of this.toolMeshes) if (m) m.visible = k === id && k !== 'arco';
    this.bow.visible = id === 'arco';
    if (id !== 'arco' && this.action === 'aim') this.cancelAim();
  }

  // ---- archery: hold the right button to aim (the string comes back), left button looses the arrow ----
  /** bow in the left fist and the arrow nocked in the right hand while drawing */
  readonly bow = buildBow();
  readonly nocked = buildArrow();
  /** seconds spent drawing (full draw at 0.9 s) */
  drawTime = 0;
  get draw() { return this.action === 'aim' ? Math.min(1, this.drawTime / 0.9) : 0; }
  /** called when holding the drawn bow used up all the energy (the arms give in) */
  onBowTired: () => void = () => {};
  startAim(hasArrow: boolean) {
    if (this.dead || this.swimming || this.equipped !== 'arco' || !hasArrow) return false;
    if (this.staminaLock > 0 || this.stamina < BOW.minStamina) return false;
    if (this.action !== 'none' && this.action !== 'aim') return false;
    this.action = 'aim'; this.actionTime = 0; this.actionT = 0; this.drawTime = 0;
    return true;
  }
  /** let go of the string: returns the draw (0..1) or null when not aiming */
  releaseAim(): number | null {
    if (this.action !== 'aim') return null;
    const d = this.draw;
    this.action = 'none'; this.actionT = 0; this.drawTime = 0;
    return d;
  }
  cancelAim() { if (this.action === 'aim') { this.action = 'none'; this.actionT = 0; this.drawTime = 0; } }
  /** shoot while staying in aim: returns the draw used, and a new arrow starts coming back from zero */
  loose(): number | null {
    if (this.action !== 'aim') return null;
    const d = this.draw;
    this.drawTime = 0; this.actionT = 0;
    return d;
  }
  /** energy spent per second while the bow is up: a little while pulling, more the harder it is held */
  private bowDrain(dt: number) {
    this.useStamina(bowStaminaCost(this.draw, dt));
    if (this.stamina <= 0) { this.cancelAim(); this.onBowTired(); }
  }

  teleport(x: number, z: number, yaw = this.yaw) {
    this.pos.set(x, this.collision.groundAt(x, z, 999).y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.object.position.copy(this.pos);
    this.object.rotation.y = yaw;
  }

  startAction(kind: ActionKind): boolean {
    if (this.dead) return false;
    const busy = this.action !== 'none' && this.action !== 'block' && this.actionT < (this.action === 'attack' ? 0.62 : 1);
    if (busy && !(kind === 'roll' && this.action !== 'roll')) return false;
    // stamina is only spent running (and swimming): rolling, attacking and jumping are free
    if (kind === 'roll') {
      if (this.swimming || this.mounted) return false;
      this.invuln = 0.4;
    }
    if (kind === 'attack') {
      if (this.swimming || this.mounted) return false;
      this.combo = this.comboWindow > 0 ? (this.combo + 1) % 3 : 0;
      if (this.equipped === 'lanca') this.combo = 2;
    }
    if (kind === 'gather' && this.swimming) return false;
    if (kind === 'block') this.blockStart = this.time;
    this.action = kind;
    this.actionTime = 0;
    this.actionDur = kind === 'attack' || kind === 'gather' ? TOOLS[this.equipped].speed / 0.55 * ACTION_DUR[kind] : ACTION_DUR[kind];
    this.actionT = 0;
    this.strikeFired = false;
    return true;
  }
  endBlock() { if (this.action === 'block') { this.action = 'none'; this.blockStart = -1; } }
  get blocking() { return this.action === 'block'; }
  /** true if the block began recently (parry window) */
  get parrying() { return this.action === 'block' && this.time - this.blockStart < this.parryWindow; }

  useStamina(v: number) {
    this.stamina = Math.max(0, this.stamina - v);
    if (this.stamina <= 0) this.staminaLock = 1.2;
  }

  damage(amount: number) {
    if (this.invuln > 0 || this.dead) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = 0.5;
    if (this.hp <= 0) { this.dead = true; this.action = 'none'; }
    else if (this.action !== 'block') { this.action = 'hurt'; this.actionTime = 0; this.actionDur = ACTION_DUR.hurt; }
    return true;
  }

  update(dt: number, intent: MoveIntent, waterLevel: number) {
    this.time += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.staminaLock = Math.max(0, this.staminaLock - dt);

    // ---- action timeline ----
    if (this.action !== 'none' && this.action !== 'block' && this.action !== 'fish' && this.action !== 'aim') {
      this.actionTime += dt;
      this.actionT = clamp(this.actionTime / this.actionDur, 0, 1);
      if ((this.action === 'attack' || this.action === 'gather') && !this.strikeFired && this.actionT > 0.48) {
        this.strikeFired = true;
        this.onStrike(this.action, this.combo);
      }
      if (this.actionT >= 1) {
        if (this.action === 'attack') this.comboWindow = 0.45;
        this.action = 'none';
      }
    } else if (this.action === 'block') {
      this.actionTime += dt; this.actionT = this.actionTime;
    } else if (this.action === 'aim') {
      this.drawTime += dt; this.actionT = this.draw;
      this.bowDrain(dt);
    }
    if (this.mounted) {
      // on horseback the game drives position and yaw; only the pose (and the bow) update here
      this.object.position.copy(this.pos);
      this.object.rotation.y = this.yaw;
      if (this.action === 'aim') this.yaw = dampAngle(this.yaw, intent.aimYaw, 14, dt);
      this.rig.animate(dt, { speed: this.rideSpeed, grounded: true, swimming: false, crouch: false, vy: 0, action: this.action, actionT: this.actionT, combo: 0, riding: true });
      this.nocked.visible = this.action === 'aim';
      this.nocked.position.z = 0.62 - 0.52 * this.draw;
      this.torch.root.visible = this.torchLit && this.equipped !== 'arco';
      if (this.torchLit) this.torchFlame.update(this.time);
      if (this.action !== 'aim') this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
      this.breath = SWIM.maxBreath; this.swimming = false; this.underwater = false; this.drowning = false;
      return;
    }

    const frozen = this.frozen || this.dead || this.sitting;
    // ---- desired velocity ----
    let ix = frozen ? 0 : intent.x, iz = frozen ? 0 : intent.z;
    const mag = Math.min(1, Math.hypot(ix, iz));
    this.crouching = !frozen && intent.crouch && !this.swimming;
    const canSprint = intent.sprint && this.staminaLock <= 0 && this.stamina > 1 && mag > 0.1 && !this.crouching;
    this.sprinting = canSprint;
    let speed = (this.swimming ? (canSprint ? 3.6 : 2.4) : this.crouching ? 1.8 : canSprint ? 6.4 : 3.5) * this.speedMul;
    // out of stamina in deep water: the arms give up, you barely drift
    if (this.swimming && this.exhausted) speed = 0.35;
    if (this.wading > 0) speed *= 1 - this.wading * 0.35;
    const acting = this.action === 'attack' || this.action === 'gather' || this.action === 'interact' || this.action === 'drink';
    if (acting) speed *= 0.25;
    if (this.action === 'block') speed *= 0.45;
    if (this.action === 'fish') speed = 0;
    if (this.action === 'aim') speed *= 0.5;
    if (this.action === 'hurt') speed *= 0.3;
    let tx = ix * speed, tz = iz * speed;
    if (this.action === 'roll') {
      const s = 7.5 * (1 - this.actionT * 0.6);
      tx = Math.sin(this.yaw) * s; tz = Math.cos(this.yaw) * s;
    }
    const accel = this.grounded || this.swimming ? (mag > 0.05 ? 11 : 14) : 2.5;
    this.vel.x = damp(this.vel.x, tx, accel, dt);
    this.vel.z = damp(this.vel.z, tz, accel, dt);

    // facing
    if (this.action === 'attack' || this.action === 'block' || this.action === 'gather' || this.action === 'aim') {
      this.yaw = dampAngle(this.yaw, intent.aimYaw, 14, dt);
    } else if (mag > 0.05 && this.action !== 'roll') {
      this.yaw = dampAngle(this.yaw, Math.atan2(ix, iz), this.swimming ? 6 : 12, dt);
    }
    if (this.action === 'roll' && this.actionTime < 0.05 && mag > 0.05) this.yaw = Math.atan2(ix, iz);
    this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    // ---- vertical ----
    const ground = this.collision.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.55, 0.3);
    const depth = waterLevel - ground.y;
    this.wading = clamp((depth - 0.25) / 0.9, 0, 1);
    this.swimming = depth > 1.15;
    const swimInput = !frozen && (mag > 0.1 || !!intent.rise || !!intent.dive);

    // stamina: on land only running costs; in deep water every stroke costs, floating still recovers
    if (this.swimming) {
      if (!this.exhausted && swimInput) {
        const rate = (this.sprinting ? SWIM.staminaSprint : SWIM.staminaMove) + (intent.rise || intent.dive ? SWIM.staminaVertical : 0);
        this.stamina = Math.max(0, this.stamina - rate * this.rollCostMul * dt);
        if (this.stamina <= 0) { this.exhausted = true; this.onExhausted(); }
      } else if (!swimInput) {
        this.stamina = Math.min(this.maxStamina, this.stamina + (this.underwater ? SWIM.staminaIdleRegen : SWIM.staminaSurfaceRegen) * dt);
      }
      if (this.exhausted && this.stamina >= SWIM.recoverAt) this.exhausted = false;
    } else {
      this.exhausted = false;
      if (this.sprinting && Math.hypot(this.vel.x, this.vel.z) > 2) this.useStamina(9 * this.rollCostMul * dt);
      else if (this.action !== 'block' && this.action !== 'aim') this.stamina = Math.min(this.maxStamina, this.stamina + 20 * dt);
    }

    if (this.swimming) {
      if (!this.wasSwimming) this.onSplash();
      const surfaceY = waterLevel - 1.05;
      let vy: number;
      if (this.exhausted) vy = -SWIM.sinkSpeed; // no strength left: sinks
      else if (intent.dive && !frozen && depth > 2.2) vy = -SWIM.diveSpeed;
      else if (intent.rise && !frozen) vy = SWIM.riseSpeed;
      else vy = clamp((surfaceY - this.pos.y) * 1.6, -1, 1.8); // natural buoyancy
      this.vel.y = vy;
      this.pos.y = clamp(this.pos.y + vy * dt, ground.y, surfaceY);
      this.grounded = false;
      // climbing out on a shallow shore
      if (intent.jump && !frozen && !this.exhausted && depth < 1.5 && this.pos.y > surfaceY - 0.3) { this.vel.y = 5; this.pos.y += 0.1; this.swimming = false; }
    } else {
      if (this.grounded && intent.jump && !frozen && this.action !== 'roll') {
        this.vel.y = 7.2; this.grounded = false;
      }
      this.vel.y -= 24 * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= ground.y + 0.001) {
        if (!this.grounded && this.vel.y < -4) this.onLand(-this.vel.y);
        this.pos.y = ground.y; this.vel.y = 0; this.grounded = true;
      } else if (this.grounded && this.pos.y - ground.y < 0.45 && this.vel.y <= 0) {
        // stick to slopes / steps down
        this.pos.y = ground.y; this.vel.y = 0;
      } else {
        this.grounded = false;
      }
    }
    this.wasSwimming = this.swimming;

    // ---- breath: only the head underwater uses air; no air → drowning ----
    this.underwater = this.swimming && this.pos.y + 1.5 < waterLevel - 0.05;
    if (this.underwater) this.breath = Math.max(0, this.breath - SWIM.breathDrain * dt);
    else this.breath = Math.min(SWIM.maxBreath, this.breath + SWIM.breathRefill * dt);
    this.drowning = this.underwater && this.breath <= 0 && !this.dead;
    if (this.drowning) {
      this.hp = Math.max(0, this.hp - SWIM.drownDps * dt);
      if (this.hp <= 0) { this.dead = true; this.action = 'none'; }
    }

    // ---- horizontal move with slope + collider handling ----
    const startX = this.pos.x, startZ = this.pos.z;
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const nGround = this.collision.groundAt(nx, nz, this.pos.y, 0.55, 0.3);
    const rise = nGround.y - this.pos.y;
    const n = normalAt(nx, nz);
    const tooSteep = !nGround.onCollider && n.y < 0.6 && rise > 0.05 && !this.swimming;
    if (rise > 0.6 && !this.swimming && !(this.grounded === false && rise < 0.9)) {
      // wall-like step: slide along it
      this.vel.x *= 0.2; this.vel.z *= 0.2;
    } else if (tooSteep) {
      // slide along the slope contour
      const along = new THREE.Vector3(-n.z, 0, n.x).normalize();
      const d = this.vel.x * along.x + this.vel.z * along.z;
      this.pos.x += along.x * d * dt; this.pos.z += along.z * d * dt;
      this.vel.x = along.x * d; this.vel.z = along.z * d;
    } else {
      this.pos.x = nx; this.pos.z = nz;
    }
    this.collision.resolve(this.pos, 0.32, 1.5, 0.55);

    // world boundary: the current pushes back
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > WORLD.boundaryRadius) {
      const k = WORLD.boundaryRadius / r;
      this.pos.x *= k; this.pos.z *= k;
    }
    // safety: never below terrain
    const th = heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < th - 0.05 && !this.swimming) this.pos.y = th;
    if (this.torchLit) this.torchFlame.update(this.time);

    this.surfaceY = this.swimming ? waterLevel : ground.y;

    // ---- footsteps: from the real movement, so pushing against a wall makes no steps (nor splashes) ----
    const hs = dt > 0 ? Math.min(Math.hypot(this.vel.x, this.vel.z), Math.hypot(this.pos.x - startX, this.pos.z - startZ) / dt) : 0;
    if ((this.grounded || this.swimming) && hs > 0.5) {
      const prev = this.stepPhase;
      this.stepPhase += dt * hs * (this.swimming ? 0.45 : 0.62);
      if (Math.floor(prev) !== Math.floor(this.stepPhase)) this.onStep(clamp(hs / 6, 0.3, 1));
    }

    // ---- apply to rig ----
    this.object.position.copy(this.pos);
    this.object.rotation.y = this.yaw;
    this.rig.animate(dt, {
      speed: hs, grounded: this.grounded, swimming: this.swimming, crouch: this.crouching, vy: this.vel.y,
      action: this.action, actionT: this.actionT, combo: this.combo, sitting: this.sitting,
    });
    // shield comes out to block; the torch goes behind it meanwhile
    const shieldUp = this.hasShield && this.action === 'block';
    this.shield.visible = shieldUp;
    this.torch.root.visible = this.torchLit && !shieldUp && this.equipped !== 'arco';
    this.nocked.visible = this.action === 'aim';
    // bow hangs vertical along the arm at rest, turns upright towards the target while drawing
    this.bow.rotation.x = damp(this.bow.rotation.x, this.action === 'aim' ? Math.PI / 2 : 0.15, 12, dt);
    this.nocked.position.z = 0.62 - 0.52 * this.draw;
    if (this.equipped === 'vara') {
      const tip = this.toolMeshes.get('vara')?.getObjectByName('rodTip');
      this.object.updateMatrixWorld(true);
      if (tip) tip.getWorldPosition(this.rodTip);
      else this.rig.handR.getWorldPosition(this.rodTip);
    }
  }

  get reach() { return TOOLS[this.equipped].reach; }
}
