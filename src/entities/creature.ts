// Animated wild creatures (Quaternius CC0 models): wolves in the woods, spiders by the cliff, snakes in the grass.
// They expose the same surface as Crab (pos, radius, takeHit, stun, update…) so every combat system
// already written for crabs — melee, abilities, thrown stones, arrows, parry — works on them unchanged.
import * as THREE from 'three';
import { damp, dampAngle, range } from '../core/math';
import { fitHeight, prop, propClips, type PropName } from '../render/assets';
import type { CollisionWorld } from '../world/collision';
import type { ItemId } from '../gameplay/items';

export type CreatureKind = 'lobo' | 'aranha' | 'cobra';
export type CreatureState = 'idle' | 'wander' | 'chase' | 'windup' | 'strike' | 'recover' | 'stunned' | 'hurt' | 'dead' | 'disguised';

interface Spec {
  name: string; prop: PropName; height: number; hp: number; dmg: number; radius: number;
  run: number; walk: number; aggroDay: number; aggroNight: number; reach: number; windup: number; recover: number;
  clips: { idle: string; walk: string; run: string; attack: string; death?: string; hit?: string };
  drops: [ItemId, number, number][]; // item, min, max
  xp: number; respawn: number; recolor?: Record<string, number>;
}

export const CREATURES: Record<CreatureKind, Spec> = {
  lobo: {
    name: 'Lobo', prop: 'Wolf', height: 1.05, hp: 45, dmg: 10, radius: 0.75, run: 5.6, walk: 1.5, aggroDay: 9, aggroNight: 16,
    reach: 1.7, windup: 0.32, recover: 0.75,
    clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack', death: 'Death', hit: 'Idle_HitReact_Left' },
    drops: [['couro', 1, 2]], xp: 22, respawn: 180,
    recolor: { Main: 0x7d7186, Main_Light: 0xc9bfc8 }, // lilac-grey coat, in the island palette
  },
  aranha: {
    name: 'Aranha do penhasco', prop: 'Spider', height: 0.62, hp: 32, dmg: 8, radius: 0.65, run: 3.8, walk: 1.2, aggroDay: 7, aggroNight: 12,
    reach: 1.4, windup: 0.4, recover: 0.6,
    clips: { idle: 'Spider_Idle', walk: 'Spider_Walk', run: 'Spider_Walk', attack: 'Spider_Attack', death: 'Spider_Death' },
    drops: [['seda', 1, 2]], xp: 18, respawn: 160,
  },
  cobra: {
    name: 'Cobra do capim', prop: 'Snake', height: 0.42, hp: 22, dmg: 13, radius: 0.5, run: 3.2, walk: 0.9, aggroDay: 5.5, aggroNight: 7,
    reach: 1.5, windup: 0.5, recover: 0.8,
    clips: { idle: 'Snake_Idle', walk: 'Snake_Walk', run: 'Snake_Walk', attack: 'Snake_Attack' },
    drops: [['couro', 0, 1]], xp: 14, respawn: 140,
  },
};

export class Creature {
  readonly spec: Spec;
  readonly root = new THREE.Group();
  private model: THREE.Object3D | null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = '';
  readonly pos = new THREE.Vector3();
  yaw = Math.random() * 6;
  state: CreatureState = 'idle';
  private stateT = 0;
  hp: number; maxHp: number;
  readonly radius: number;
  readonly guardian = false;
  aggroRange: number;
  nightBoost = 1;
  respawnAt = 0;
  readonly home: THREE.Vector3;
  private wanderTarget = new THREE.Vector3();
  private knock = new THREE.Vector3();
  private flash = 0;
  private _toP = new THREE.Vector3();
  private _fwd = new THREE.Vector3();
  onAttack: (c: Creature) => void = () => {};
  onDeath: (c: Creature) => void = () => {};
  onAlert: (c: Creature) => void = () => {};

  constructor(readonly kind: CreatureKind, home: THREE.Vector3) {
    this.spec = CREATURES[kind];
    this.home = home.clone();
    this.pos.copy(home);
    this.maxHp = this.hp = this.spec.hp;
    this.radius = this.spec.radius;
    this.aggroRange = this.spec.aggroDay;
    this.model = prop(this.spec.prop, { recolor: this.spec.recolor });
    if (this.model) {
      fitHeight(this.model, this.spec.height);
      this.model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
      this.root.add(this.model);
      const clips = propClips(this.spec.prop);
      if (clips.length) {
        this.mixer = new THREE.AnimationMixer(this.model);
        for (const c of clips) this.actions.set(c.name.split('|').pop()!, this.mixer.clipAction(c));
      }
    } else {
      // file missing: a simple stand-in so the game keeps working
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(this.radius, 1), new THREE.MeshStandardMaterial({ color: 0x7d7186, flatShading: true }));
      m.position.y = this.radius; this.root.add(m);
    }
    this.play(this.spec.clips.idle);
  }
  get object() { return this.root; }
  get alive() { return this.state !== 'dead'; }
  get damage() { return this.spec.dmg * this.nightBoost; }
  get name() { return this.spec.name; }

  private play(name: string | undefined, once = false, fade = 0.2) {
    if (!name || name === this.current || !this.mixer) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.actions.get(this.current);
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    this.current = name;
  }
  private set(s: CreatureState) { this.state = s; this.stateT = 0; }

  takeHit(dmg: number, from: THREE.Vector3, _stoneBonus: number): number {
    if (!this.alive) return 0;
    const final = Math.round(dmg * (this.state === 'stunned' ? 1.6 : 1) / Math.sqrt(this.nightBoost));
    this.hp -= final;
    this.flash = 1;
    const away = new THREE.Vector3(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    this.knock.copy(away).multiplyScalar(3.5);
    if (this.hp <= 0) {
      this.set('dead');
      if (this.spec.clips.death) this.play(this.spec.clips.death, true, 0.1);
      this.onDeath(this);
    } else if (this.state === 'idle' || this.state === 'wander') { this.set('chase'); this.onAlert(this); }
    else if (this.state !== 'stunned' && this.state !== 'strike') { this.set('hurt'); if (this.spec.clips.hit) this.play(this.spec.clips.hit, true, 0.08); }
    return final;
  }
  stun() { if (this.alive) { this.set('stunned'); this.flash = 0.5; } }

  update(dt: number, player: THREE.Vector3, playerAlive: boolean, collision: CollisionWorld, groundAt: (x: number, z: number) => number, active: boolean, waterLevel = -99) {
    this.stateT += dt;
    this.mixer?.update(dt);
    const sp = this.spec;
    const toP = this._toP.set(player.x - this.pos.x, 0, player.z - this.pos.z);
    const dist = toP.length();
    let moveSpeed = 0;
    let targetYaw = this.yaw;
    const reach = this.radius + sp.reach * 0.6;
    switch (this.state) {
      case 'idle':
      case 'disguised':
        if (active && playerAlive && dist < this.aggroRange) { this.set('chase'); this.onAlert(this); }
        else if (this.stateT > 2.5 + Math.random() * 3) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 9;
          this.wanderTarget.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.set('wander');
        }
        break;
      case 'wander': {
        const dx = this.wanderTarget.x - this.pos.x, dz = this.wanderTarget.z - this.pos.z;
        if (Math.hypot(dx, dz) < 0.6 || this.stateT > 7) this.set('idle');
        targetYaw = Math.atan2(dx, dz);
        moveSpeed = sp.walk;
        if (active && playerAlive && dist < this.aggroRange) { this.set('chase'); this.onAlert(this); }
        break;
      }
      case 'chase':
        targetYaw = Math.atan2(toP.x, toP.z);
        moveSpeed = sp.run * (this.nightBoost > 1 ? 1.12 : 1);
        if (!playerAlive || !active || dist > this.aggroRange * 2.4 || this.pos.distanceTo(this.home) > 45) this.set('idle');
        else if (dist < reach + 0.4) this.set('windup');
        break;
      case 'windup':
        targetYaw = Math.atan2(toP.x, toP.z);
        if (this.stateT > sp.windup / Math.sqrt(this.nightBoost)) { this.set('strike'); this.play(sp.clips.attack, true, 0.08); }
        break;
      case 'strike':
        moveSpeed = this.stateT < 0.15 ? sp.run * 0.8 : 0;
        if (this.stateT > 0.18 && this.stateT - dt <= 0.18) this.onAttack(this);
        if (this.stateT > 0.5) this.set('recover');
        break;
      case 'recover':
        if (this.stateT > sp.recover) this.set(dist < this.aggroRange ? 'chase' : 'idle');
        break;
      case 'stunned':
        if (this.stateT > 1.6) this.set('chase');
        break;
      case 'hurt':
        if (this.stateT > 0.3) this.set('chase');
        break;
      case 'dead':
        break;
    }
    if (this.alive) this.yaw = dampAngle(this.yaw, targetYaw, this.state === 'chase' ? 9 : 6, dt);
    // locomotion, avoiding the sea
    const fwd = this._fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const nx = this.pos.x + fwd.x * moveSpeed * dt + this.knock.x * dt;
    const nz = this.pos.z + fwd.z * moveSpeed * dt + this.knock.z * dt;
    if (groundAt(nx, nz) > waterLevel - 0.3 || !this.alive) { this.pos.x = nx; this.pos.z = nz; }
    else if (this.state === 'wander') this.set('idle');
    this.knock.multiplyScalar(Math.exp(-6 * dt));
    if (this.alive) {
      collision.resolve(this.pos, this.radius * 0.8, 1.0, 0.5);
      if (dist < this.radius + 0.4 && dist > 0.001) {
        const push = this.radius + 0.4 - dist;
        this.pos.x -= (toP.x / dist) * push; this.pos.z -= (toP.z / dist) * push;
      }
    }
    this.pos.y = groundAt(this.pos.x, this.pos.z);

    // animation choice
    if (this.alive && this.state !== 'strike' && this.state !== 'hurt') {
      this.play(moveSpeed > sp.walk * 1.5 ? sp.clips.run : moveSpeed > 0.1 ? sp.clips.walk : sp.clips.idle);
    }
    if (this.state === 'stunned' && this.mixer) this.mixer.timeScale = 0.25; else if (this.mixer) this.mixer.timeScale = 1;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    // windup tell: the creature crouches and flashes
    this.flash = Math.max(0, this.flash - dt * 4);
    const crouch = this.state === 'windup' ? Math.min(1, this.stateT * 4) : 0;
    this.root.scale.set(1 + crouch * 0.06, 1 - crouch * 0.12 - this.flash * 0.05, 1 + crouch * 0.06);
    if (this.state === 'dead' && !sp.clips.death) this.root.scale.y = damp(this.root.scale.y, 0.05, 6, dt);
  }

  revive() {
    this.hp = this.maxHp;
    this.pos.copy(this.home);
    this.set('idle');
    this.current = '';
    this.play(this.spec.clips.idle);
    this.root.scale.setScalar(1);
    this.root.visible = true;
  }

  rollDrops(): [ItemId, number][] {
    return this.spec.drops.map(([id, a, b]) => [id, a + Math.floor(Math.random() * (b - a + 1))] as [ItemId, number]).filter(([, n]) => n > 0);
  }
  static randomHome(center: THREE.Vector3, spread: number) {
    return new THREE.Vector3(center.x + range(Math.random, -spread, spread), 0, center.z + range(Math.random, -spread, spread));
  }
}
