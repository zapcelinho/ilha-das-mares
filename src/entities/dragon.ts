// The cave dragon: the island's big boss. Built and animated by code like the crabs (faceted low-poly, painted
// colours in the island palette: coral scales, peach belly, lilac wings, cream horns, golden eyes).
//
// It sleeps on its hoard until the player comes close (or hits it), roars, then fights inside its cave:
//   • bite when the player is close (blockable and parryable, like every other monster attack);
//   • fire breath at mid range: it breathes in (throat glows), then sweeps a cone of flames for ~2.4 s, turning
//     slowly after the player. Side-stepping out of the cone, rolling through it or blocking (better with a
//     shield) are the counters. After the breath it pants for a moment: the best time to strike.
// It never leaves the cave; if the player does, it walks back to the hoard, heals and falls asleep again.
//
// The same combat surface as Crab/Creature (pos, radius, alive, takeHit, stun…), so melee, arrows, thrown stones
// and spells hit it unchanged.
import * as THREE from 'three';
import { clamp, damp, dampAngle, smoothstep, wrapAngle } from '../core/math';
import { facet } from '../render/geo';
import type { CollisionWorld } from '../world/collision';

export type DragonState = 'sleeping' | 'waking' | 'idle' | 'chase' | 'windup' | 'strike' | 'inhale' | 'breath'
  | 'recover' | 'stunned' | 'hurt' | 'returning' | 'dead';

export interface DragonSfx { roar(scale?: number): void; fire(): void; inhale(): void; snore(): void; bite(): void }

const BREATH = { range: 10, halfAngle: 0.5, dur: 2.4, inhale: 1.0, tick: 0.25 };

const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...o });

/** a tapered faceted segment lying along +Z from 0 to len */
function segGeo(r0: number, r1: number, len: number, seed: number, sides = 7) {
  const g = facet(new THREE.CylinderGeometry(r1, r0, len, sides, 1), seed, Math.min(r0, r1) * 0.08);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, len / 2);
  return g;
}
function cone(r: number, h: number, sides = 4) {
  return facet(new THREE.ConeGeometry(r, h, sides));
}

function buildDragon() {
  const scales = std(0xc94a3c), belly = std(0xf3b98a), horn = std(0xf1e6d0), claw = std(0x4f3f4a);
  const wingMat = std(0x8f6aa8, { side: THREE.DoubleSide, roughness: 0.85 });
  const spikeMat = std(0xf6c08e);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb21a, emissiveIntensity: 2.4, roughness: 0.3 });
  const throatMat = new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff6a1a, emissiveIntensity: 0, roughness: 0.4 });
  const m = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, p: [number, number, number] = [0, 0, 0]) => {
    const x = new THREE.Mesh(g, mat);
    x.position.set(...p); x.castShadow = true;
    parent.add(x);
    return x;
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 2.3;
  root.add(body);
  // torso + belly
  m(facet(new THREE.IcosahedronGeometry(1, 1), 5, 0.06).scale(1.35, 1.15, 2.45), scales, body);
  m(facet(new THREE.IcosahedronGeometry(1, 1), 6, 0.04).scale(1.05, 0.85, 2.1), belly, body, [0, -0.38, 0.15]);
  // back spikes
  for (let i = 0; i < 6; i++) {
    const s = m(cone(0.16, 0.55 - i * 0.04), spikeMat, body, [0, 1.12 - Math.abs(i - 2) * 0.05, 1.4 - i * 0.6]);
    s.rotation.x = -0.35;
  }

  // ---- neck (4 segments) + head ----
  const neck: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  let at = new THREE.Vector3(0, 0.55, 1.95);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.position.copy(at);
    parent.add(g);
    m(segGeo(0.62 - i * 0.08, 0.54 - i * 0.08, 0.95, 20 + i), scales, g);
    m(segGeo(0.42 - i * 0.06, 0.36 - i * 0.06, 0.95, 30 + i), belly, g, [0, -0.2, 0.02]);
    const sp = m(cone(0.11, 0.38), spikeMat, g, [0, 0.55 - i * 0.07, 0.45]);
    sp.rotation.x = -0.4;
    neck.push(g);
    parent = g;
    at = new THREE.Vector3(0, 0, 0.82);
  }
  const head = new THREE.Group();
  head.position.set(0, 0, 0.85);
  head.scale.setScalar(1.35);
  parent.add(head);
  m(facet(new THREE.IcosahedronGeometry(1, 1), 40, 0.04).scale(0.6, 0.52, 0.72), scales, head, [0, 0.12, 0.25]);
  m(facet(new THREE.BoxGeometry(0.72, 0.4, 0.95, 2, 1, 2), 41, 0.04), scales, head, [0, 0.02, 0.95]);
  // brow ridges + horns (swept back)
  for (const s of [-1, 1]) {
    const brow = m(facet(new THREE.BoxGeometry(0.22, 0.12, 0.5)), scales, head, [0.24 * s, 0.4, 0.62]);
    brow.rotation.set(0.25, 0, -0.25 * s);
    const h1 = m(cone(0.12, 0.9, 5), horn, head, [0.3 * s, 0.55, 0.05]);
    h1.rotation.set(-1.9, 0, 0.35 * s);
    const h2 = m(cone(0.07, 0.45, 4), horn, head, [0.48 * s, 0.25, 0.1]);
    h2.rotation.set(-1.6, 0, 0.9 * s);
    // nostrils (a dark dot each)
    m(new THREE.SphereGeometry(0.06, 6, 4), claw, head, [0.15 * s, 0.2, 1.42]);
  }
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = m(new THREE.SphereGeometry(0.1, 10, 8), eyeMat, head, [0.33 * s, 0.28, 0.6]);
    e.scale.set(0.7, 0.75, 1.1);
    e.castShadow = false;
    eyes.push(e);
  }
  // teeth along the upper jaw
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
    const t = m(cone(0.04, 0.16, 3), horn, head, [0.3 * s, -0.2, 0.7 + k * 0.17]);
    t.rotation.x = Math.PI;
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.18, 0.4);
  head.add(jaw);
  m(facet(new THREE.BoxGeometry(0.62, 0.18, 1.05, 2, 1, 2), 42, 0.03), belly, jaw, [0, -0.06, 0.5]);
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) m(cone(0.035, 0.13, 3), horn, jaw, [0.25 * s, 0.07, 0.4 + k * 0.17]);
  const throat = m(new THREE.SphereGeometry(0.28, 8, 6), throatMat, head, [0, -0.1, 0.75]);
  throat.castShadow = false;
  const mouth = new THREE.Object3D();
  mouth.position.set(0, -0.12, 1.45);
  head.add(mouth);

  // ---- tail (7 segments, spade at the tip) ----
  const tail: THREE.Group[] = [];
  parent = body;
  at = new THREE.Vector3(0, 0.15, -2.1);
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    g.position.copy(at);
    g.rotation.y = Math.PI; // segments point backwards
    parent.add(g);
    const r0 = 0.62 - i * 0.075, r1 = r0 - 0.075;
    m(segGeo(r0, r1, 0.85, 50 + i), scales, g);
    if (i % 2 === 0) { const sp = m(cone(0.1, 0.34), spikeMat, g, [0, r0 + 0.08, 0.4]); sp.rotation.x = -0.4; }
    tail.push(g);
    parent = g;
    at = new THREE.Vector3(0, 0, 0.8);
  }
  const spade = m(facet(new THREE.ConeGeometry(0.42, 0.8, 4)).scale(1, 0.25, 1), spikeMat, parent, [0, 0, 1.05]);
  spade.rotation.x = Math.PI / 2;

  // ---- legs ----
  const legs: { hip: THREE.Group; knee: THREE.Group; front: boolean; side: number }[] = [];
  for (const [front, z] of [[true, 1.25], [false, -1.25]] as const) for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(1.02 * s, -0.35, z);
    body.add(hip);
    m(facet(new THREE.IcosahedronGeometry(1, 0), 60, 0.02).scale(0.42, 0.55, 0.5), scales, hip, [0, -0.15, 0]);
    const thigh = m(segGeo(0.34, 0.26, 1.05, 61), scales, hip);
    thigh.rotation.x = Math.PI / 2; // along -Y
    const knee = new THREE.Group();
    knee.position.set(0, -1.05, 0);
    hip.add(knee);
    const shin = m(segGeo(0.24, 0.2, 0.85, 62), scales, knee);
    shin.rotation.x = Math.PI / 2;
    const foot = m(facet(new THREE.BoxGeometry(0.46, 0.14, 0.62)), scales, knee, [0, -0.88, 0.14]);
    foot.castShadow = true;
    for (let k = -1; k <= 1; k++) {
      const c = m(cone(0.05, 0.2, 3), claw, knee, [k * 0.15, -0.9, 0.5]);
      c.rotation.x = Math.PI / 2;
    }
    legs.push({ hip, knee, front, side: s });
  }

  // ---- wings ----
  const wings: { g: THREE.Group; side: number }[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(0.85 * s, 0.85, 0.85);
    body.add(g);
    // membrane: a fan from the shoulder to the finger tips
    const pts = [[0, 0, 0], [2.2 * s, 1.0, 0.25], [4.4 * s, 0.6, -0.45], [3.7 * s, 0.05, -1.7], [2.7 * s, -0.15, -2.5], [1.3 * s, -0.25, -2.3], [0, -0.2, -1.3]];
    const pos: number[] = [];
    for (let k = 1; k < pts.length - 1; k++) pos.push(...pts[0], ...(s > 0 ? pts[k] : pts[k + 1]), ...(s > 0 ? pts[k + 1] : pts[k]));
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mg.computeVertexNormals();
    m(mg, wingMat, g);
    // bones along the leading edge and fingers
    const bone = (a: number[], b: number[], r: number) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
      const len = A.distanceTo(B);
      const x = m(segGeo(r, r * 0.6, len, 70), scales, g, [A.x, A.y, A.z]);
      x.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), B.clone().sub(A).normalize());
    };
    bone(pts[0], pts[1], 0.14); bone(pts[1], pts[2], 0.1);
    for (const k of [3, 4, 5]) bone(pts[1], pts[k], 0.05);
    const tip = m(cone(0.06, 0.3, 3), horn, g, [pts[1][0], pts[1][1] + 0.18, pts[1][2]]);
    tip.rotation.z = -0.3 * s;
    wings.push({ g, side: s });
  }
  return { root, body, neck, head, jaw, mouth, tail, legs, wings, eyes, eyeMat, throatMat, scales };
}

/** Faceted fire/smoke blobs in world space (one pool, normal blending, bright untonemapped colours). */
export class DragonFire {
  readonly mesh: THREE.InstancedMesh;
  private n: number;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private max: Float32Array;
  private size: Float32Array; private smoke: Uint8Array;
  private next = 0;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  private static readonly ramp = [new THREE.Color(0xfff2a0), new THREE.Color(0xffb347), new THREE.Color(0xff6a2a), new THREE.Color(0xd23c2a), new THREE.Color(0x5e5266)];
  private alive = 0;

  constructor(capacity = 260) {
    this.n = capacity;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pos = new Float32Array(capacity * 3); this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity); this.max = new Float32Array(capacity); this.size = new Float32Array(capacity);
    this.smoke = new Uint8Array(capacity);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) { this.mesh.setMatrixAt(i, zero); this.mesh.setColorAt(i, this.c.set(0xffffff)); }
  }

  /** flames from `at` along `dir` (unit) */
  emit(at: THREE.Vector3, dir: THREE.Vector3, count: number, speed = 13, spread = 0.16, smoke = false) {
    for (let k = 0; k < count; k++) {
      const i = this.next; this.next = (this.next + 1) % this.n;
      this.pos[i * 3] = at.x; this.pos[i * 3 + 1] = at.y; this.pos[i * 3 + 2] = at.z;
      const sp = speed * (0.75 + Math.random() * 0.4);
      this.vel[i * 3] = (dir.x + (Math.random() - 0.5) * spread * 2) * sp;
      this.vel[i * 3 + 1] = (dir.y + (Math.random() - 0.5) * spread * 2) * sp;
      this.vel[i * 3 + 2] = (dir.z + (Math.random() - 0.5) * spread * 2) * sp;
      this.max[i] = this.life[i] = smoke ? 1.6 + Math.random() * 0.8 : 0.55 + Math.random() * 0.25;
      this.size[i] = smoke ? 0.25 : 0.3 + Math.random() * 0.2;
      this.smoke[i] = smoke ? 1 : 0;
    }
    this.alive = 3;
  }

  update(dt: number, groundY: number) {
    if (this.alive <= 0) return;
    this.alive -= dt;
    const R = DragonFire.ramp;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      const drag = Math.exp(-(this.smoke[i] ? 0.8 : 1.6) * dt);
      this.vel[j] *= drag; this.vel[j + 2] *= drag;
      this.vel[j + 1] = this.vel[j + 1] * drag + (this.smoke[i] ? 0.9 : 2.2) * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const t = 1 - Math.max(0, this.life[i]) / this.max[i]; // 0 → 1 over its life
      const sz = this.smoke[i] ? this.size[i] * (1 + t * 3) : this.size[i] * (1 + t * 3.2) * (t > 0.85 ? (1 - t) / 0.15 : 1);
      // flames spread along the floor instead of going through it
      if (this.pos[j + 1] < groundY + sz * 0.4) { this.pos[j + 1] = groundY + sz * 0.4; this.vel[j + 1] = Math.abs(this.vel[j + 1]) * 0.2; }
      if (this.smoke[i]) this.c.copy(R[4]).lerp(R[0], 0.08);
      else {
        const f = t * 4, k = Math.min(3, Math.floor(f));
        this.c.copy(R[k]).lerp(R[k + 1], f - k);
      }
      this.mesh.setColorAt(i, this.c);
      this.q.setFromEuler(this.e.set(t * 5 + i, t * 3, i));
      this.s.setScalar(this.life[i] > 0 ? sz : 0);
      this.m4.compose(this.v.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Dragon {
  readonly model = buildDragon();
  readonly fire = new DragonFire();
  /** a light the flames may borrow (the cave's glow); world space */
  fireLight: THREE.PointLight | null = null;
  /** true while the flames are using fireLight */
  lightBusy = false;
  readonly pos = new THREE.Vector3();
  readonly home = new THREE.Vector3();
  readonly name = 'Dragão da Caverna';
  yaw: number;
  state: DragonState = 'sleeping';
  private stateT = 0;
  hp = 480; maxHp = 480;
  readonly radius = 3.1;
  /** how far past its radius the bite reaches */
  readonly reach = 2.6;
  readonly guardian = true;
  aggroRange = 12;
  nightBoost = 1;
  respawnAt = 0;
  onAttack: (d: Dragon) => void = () => {};
  onDeath: (d: Dragon) => void = () => {};
  onAlert: (d: Dragon) => void = () => {};
  /** the player stands in the flames (called every BREATH.tick seconds) */
  onFire: (d: Dragon) => void = () => {};
  /** a noisy moment (roar, landing a bite): the game shakes the camera */
  onShake: (amount: number) => void = () => {};
  private breathCd = 3;
  private biteCd = 0;
  private fireTick = 0;
  private sfxT = 0;
  private flash = 0;
  private walk = 0;
  private moveSpeed = 0;
  private knock = new THREE.Vector3();
  /** smoothed pose parameters */
  private p = { curl: 1, rear: 0, lift: 0.4, pull: 0, jaw: 0, spread: 0, flap: 0, glow: 0, dead: 0, sweep: 0, aimPitch: 0, flinch: 0 };
  readonly aim = new THREE.Vector3(0, 0, 1);
  readonly mouthPos = new THREE.Vector3();
  private _v = new THREE.Vector3(); private _w = new THREE.Vector3();

  constructor(home: THREE.Vector3, yaw: number, private leash: { x: number; z: number; r: number }, private sfx: DragonSfx) {
    this.home.copy(home);
    this.pos.copy(home);
    this.yaw = yaw;
  }
  get object() { return this.model.root; }
  get alive() { return this.state !== 'dead'; }
  get damage() { return 24 * this.nightBoost; }
  /** the dragon is up and fighting (not asleep, not walking home, not dead) */
  get engaged() { return this.alive && this.state !== 'sleeping' && this.state !== 'returning' && this.state !== 'idle'; }
  get breathing() { return this.state === 'breath'; }

  private set(s: DragonState) { this.state = s; this.stateT = 0; }

  takeHit(dmg: number, from: THREE.Vector3, _stoneBonus: number): number {
    if (!this.alive) return 0;
    let final = dmg * (this.state === 'stunned' ? 1.6 : this.state === 'recover' ? 1.3 : 1);
    if (this.state === 'sleeping') final *= 1.5;
    final = Math.round(final / Math.sqrt(this.nightBoost));
    this.hp -= final;
    this.flash = 1;
    this._v.set(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    this.knock.copy(this._v).multiplyScalar(0.6);
    if (this.hp <= 0) {
      this.hp = 0;
      this.set('dead');
      this.sfx.roar(1.4);
      this.onShake(0.6);
      this.onDeath(this);
    } else if (this.state === 'sleeping' || this.state === 'idle' || this.state === 'returning') this.wake();
    else if (this.state === 'chase' && final > 20) this.set('hurt');
    return final;
  }
  stun() { if (this.alive && this.state !== 'sleeping') { this.set('stunned'); this.flash = 0.5; } }
  private wake() { this.set('waking'); this.sfx.roar(); this.onShake(0.45); this.onAlert(this); this.breathCd = 2.5; }

  revive() {
    this.hp = this.maxHp;
    this.pos.copy(this.home);
    this.set('sleeping');
    this.model.root.visible = true;
  }

  /**
   * @param active the player is inside the cave and the game is being played
   */
  update(dt: number, player: THREE.Vector3, playerAlive: boolean, collision: CollisionWorld, groundAt: (x: number, z: number) => number, active: boolean) {
    this.stateT += dt;
    this.breathCd -= dt; this.biteCd -= dt;
    const dx = player.x - this.pos.x, dz = player.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const toP = Math.atan2(dx, dz);
    const facing = Math.abs(wrapAngle(toP - this.yaw));
    const hunt = active && playerAlive;
    let targetYaw = this.yaw, speed = 0, turn = 3;
    switch (this.state) {
      case 'sleeping':
        this.hp = Math.min(this.maxHp, this.hp + 30 * dt);
        if ((this.sfxT -= dt) < 0) { this.sfxT = 3.6; if (active && dist < 30) this.sfx.snore(); this.snorePuff(); }
        if (hunt && dist < this.aggroRange) this.wake();
        break;
      case 'waking':
        targetYaw = toP; turn = 1.5;
        if (this.stateT > 2.1) this.set('chase');
        break;
      case 'idle':
        this.hp = Math.min(this.maxHp, this.hp + 20 * dt);
        if (hunt && dist < this.aggroRange) this.set('chase');
        else if (this.stateT > 8) this.set('sleeping');
        targetYaw = this.homeYaw();
        break;
      case 'returning': {
        const hx = this.home.x - this.pos.x, hz = this.home.z - this.pos.z;
        targetYaw = Math.atan2(hx, hz); speed = 2.2;
        if (Math.hypot(hx, hz) < 0.6) this.set('idle');
        if (hunt && dist < this.aggroRange) this.set('chase');
        break;
      }
      case 'chase':
        targetYaw = toP;
        if (!hunt) { this.set('returning'); break; }
        if (dist < this.radius + this.reach - 0.3 && facing < 0.7 && this.biteCd <= 0) this.set('windup');
        else if (dist > 5.5 && dist < BREATH.range - 0.5 && this.breathCd <= 0 && facing < 0.6) { this.set('inhale'); this.sfx.inhale(); }
        else if (dist > this.radius + 1.6) speed = dist > 9 ? 3.4 : 2.4;
        break;
      case 'windup':
        targetYaw = toP; turn = 4;
        if (this.stateT > 0.55) this.set('strike');
        break;
      case 'strike':
        speed = this.stateT < 0.18 ? 5 : 0;
        if (this.stateT > 0.14 && this.stateT - dt <= 0.14) {
          this.sfx.bite();
          if (facing < 1.0) this.onAttack(this);
        }
        if (this.stateT > 0.5) { this.biteCd = 1.2; this.set('recover'); }
        break;
      case 'inhale':
        targetYaw = toP; turn = 2.5;
        if (this.stateT > BREATH.inhale) { this.set('breath'); this.fireTick = 0; this.sfxT = 0; }
        break;
      case 'breath':
        // turns after the player, but slowly: a side-step gets out of the cone
        targetYaw = toP; turn = 0.75;
        if ((this.sfxT -= dt) < 0) { this.sfxT = 0.3; this.sfx.fire(); }
        if (this.stateT > BREATH.dur) { this.breathCd = 5 + Math.random() * 3; this.set('recover'); }
        break;
      case 'recover':
        if (this.stateT > 1.4) this.set(hunt ? 'chase' : 'returning');
        break;
      case 'hurt':
        if (this.stateT > 0.45) this.set('chase');
        break;
      case 'stunned':
        if (this.stateT > 2.2) this.set('chase');
        break;
      case 'dead':
        break;
    }
    if (this.alive) this.yaw = dampAngle(this.yaw, targetYaw, turn, dt);
    this.moveSpeed = damp(this.moveSpeed, speed, 6, dt);
    this.pos.x += Math.sin(this.yaw) * this.moveSpeed * dt + this.knock.x * dt;
    this.pos.z += Math.cos(this.yaw) * this.moveSpeed * dt + this.knock.z * dt;
    this.knock.multiplyScalar(Math.exp(-5 * dt));
    if (this.alive) {
      collision.resolve(this.pos, this.radius * 0.7, 3, 0.5);
      // it stays in its cave
      const lx = this.pos.x - this.leash.x, lz = this.pos.z - this.leash.z, ld = Math.hypot(lx, lz);
      if (ld > this.leash.r) { this.pos.x = this.leash.x + (lx / ld) * this.leash.r; this.pos.z = this.leash.z + (lz / ld) * this.leash.r; }
      // and never stands inside the player
      if (dist < this.radius + 0.4 && dist > 0.001) {
        const push = this.radius + 0.4 - dist;
        this.pos.x -= (dx / dist) * push; this.pos.z -= (dz / dist) * push;
      }
    }
    this.pos.y = groundAt(this.pos.x, this.pos.z);
    this.animate(dt, player);
    // flames: emit along the aim; hurt the player inside the cone
    const mouth = this.model.mouth.getWorldPosition(this.mouthPos);
    if (this.state === 'breath') {
      const ramp = smoothstep(0, 0.25, this.stateT) * (1 - smoothstep(BREATH.dur - 0.3, BREATH.dur, this.stateT));
      this.fire.emit(mouth, this.aim, Math.ceil(110 * dt * ramp + 0.3), 13, 0.15);
      const L = this.fireLight;
      if (L) {
        L.position.copy(mouth).addScaledVector(this.aim, 3);
        L.color.setHex(0xff8a3a); L.distance = 20;
        L.intensity = (14 + Math.random() * 6) * Math.max(0.4, ramp);
      }
      this.lightBusy = true;
      if ((this.fireTick -= dt) <= 0) {
        this.fireTick = BREATH.tick;
        const chest = this._v.set(player.x, player.y + 1, player.z).sub(mouth);
        const d = chest.length();
        if (ramp > 0.3 && d < BREATH.range && chest.normalize().dot(this.aim) > Math.cos(BREATH.halfAngle)) this.onFire(this);
      }
    } else this.lightBusy = false;
    this.fire.update(dt, groundAt(this.pos.x, this.pos.z));
  }

  private homeYaw() { return Math.atan2(this.leash.x - this.pos.x, this.leash.z - this.pos.z); }

  /** two wisps of smoke from the nostrils while it sleeps */
  private snorePuff() {
    const at = this.model.mouth.getWorldPosition(this._w);
    this.fire.emit(at, this._v.set(Math.sin(this.yaw), 0.4, Math.cos(this.yaw)).normalize(), 5, 1.2, 0.3, true);
  }

  private animate(dt: number, player: THREE.Vector3) {
    const M = this.model, p = this.p, s = this.state, t = this.stateT;
    const tgt = {
      curl: s === 'sleeping' ? 1 : 0,
      rear: s === 'waking' ? (t < 1.8 ? 1 : 0) : s === 'inhale' ? 0.55 : 0,
      lift: s === 'sleeping' ? 0 : s === 'recover' ? 0.15 : s === 'windup' || s === 'inhale' ? 0.9 : s === 'strike' ? 0.1 : 0.6,
      pull: s === 'windup' ? 1 : s === 'strike' ? -1 : s === 'inhale' ? 0.8 : 0,
      jaw: s === 'waking' ? (t > 0.3 && t < 1.8 ? 1 : 0) : s === 'breath' ? 1 : s === 'windup' ? 0.6 : s === 'strike' ? (t < 0.14 ? 1 : 0) : s === 'recover' ? 0.35 : s === 'dead' ? 0.5 : 0,
      spread: s === 'waking' ? 1 : s === 'breath' || s === 'inhale' ? 0.55 : s === 'chase' && this.moveSpeed > 3 ? 0.35 : 0,
      glow: s === 'inhale' ? smoothstep(0, BREATH.inhale, t) : s === 'breath' ? 1 : 0,
      dead: s === 'dead' ? 1 : 0,
      flinch: s === 'hurt' ? 1 : 0,
    };
    const rate = s === 'strike' ? 18 : s === 'windup' ? 9 : 4;
    p.curl = damp(p.curl, tgt.curl, 2, dt);
    p.rear = damp(p.rear, tgt.rear, 4, dt);
    p.lift = damp(p.lift, tgt.lift, rate * 0.6, dt);
    p.pull = damp(p.pull, tgt.pull, rate, dt);
    p.jaw = damp(p.jaw, tgt.jaw, s === 'strike' ? 25 : 8, dt);
    p.spread = damp(p.spread, tgt.spread, 3, dt);
    p.glow = damp(p.glow, tgt.glow, 6, dt);
    p.dead = damp(p.dead, tgt.dead, 1.6, dt);
    p.flinch = damp(p.flinch, tgt.flinch, 12, dt);
    this.flash = Math.max(0, this.flash - dt * 4);

    M.root.position.copy(this.pos);
    M.root.rotation.y = this.yaw;
    // breathing (slow asleep), walking bob
    this.walk += dt * this.moveSpeed * 1.6;
    const breathe = Math.sin(performance.now() * 0.001 * (p.curl > 0.5 ? 1.2 : 2.6));
    const step = Math.sin(this.walk * 2);
    const body = M.body;
    body.position.y = 2.3 - p.curl * 1.15 - p.dead * 1.2 + Math.abs(step) * 0.06 * Math.min(1, this.moveSpeed);
    body.rotation.x = -p.rear * 0.45 + p.dead * 0.1 + p.flinch * 0.12;
    body.rotation.z = p.dead * 1.15 + Math.sin(this.walk) * 0.03 * Math.min(1, this.moveSpeed);
    body.scale.set(1 + breathe * 0.015 + p.glow * 0.05, 1 + breathe * 0.02 + p.glow * 0.06, 1);
    // legs: diagonal gait; folded under when curled up or dead
    for (const L of M.legs) {
      const ph = this.walk * 2 + (L.front ? 0 : Math.PI) + (L.side > 0 ? Math.PI : 0);
      const sw = Math.sin(ph) * 0.45 * Math.min(1, this.moveSpeed / 2);
      const fold = Math.max(p.curl, p.dead);
      L.hip.rotation.x = sw + (L.front ? -p.rear * 0.5 : p.rear * 0.25) - fold * (L.front ? 1.1 : -0.9);
      L.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.5 * Math.min(1, this.moveSpeed / 2) + fold * (L.front ? 1.6 : -1.7) + (L.front ? p.rear * 0.6 : 0);
      L.hip.rotation.z = L.side * fold * 0.4;
    }
    // aim (fire): towards the player's chest, swept a little sideways, limited by the slow turn of the body
    const mouthY = this.mouthPos.y || this.pos.y + 3;
    const hd = Math.max(0.8, Math.hypot(player.x - this.mouthPos.x, player.z - this.mouthPos.z));
    const wantPitch = clamp(Math.atan2(player.y + 0.9 - mouthY, hd), -1.0, 0.2);
    p.aimPitch = damp(p.aimPitch, s === 'breath' ? wantPitch : -0.15, 5, dt);
    p.sweep = s === 'breath' ? Math.sin(t * 2.4) * 0.22 : damp(p.sweep, 0, 4, dt);
    const ay = this.yaw + p.sweep;
    this.aim.set(Math.sin(ay) * Math.cos(p.aimPitch), Math.sin(p.aimPitch), Math.cos(ay) * Math.cos(p.aimPitch));
    // neck: an S-curve up, pulled back before a bite/breath, thrust forward on the bite;
    // asleep it lies curled to the side with the head on the floor
    const n = M.neck.length;
    for (let i = 0; i < n; i++) {
      const g = M.neck[i];
      const up = -(0.5 - i * 0.22) * (p.lift + 0.2) - p.pull * (i < 2 ? 0.25 : -0.15) - p.rear * 0.2;
      g.rotation.x = up * (1 - p.curl) + p.curl * (i === 0 ? 0.35 : 0.12) + p.dead * 0.25;
      g.rotation.y = p.curl * 0.42 + p.sweep * 0.3 + Math.sin(performance.now() * 0.0011 + i) * 0.03 * (1 - p.curl);
    }
    // head: level-ish, pitched to the aim while breathing; eyes shut asleep
    let neckPitch = 0;
    for (const g of M.neck) neckPitch += g.rotation.x;
    M.head.rotation.x = -neckPitch - body.rotation.x - p.aimPitch * (s === 'breath' ? 1 : 0.3) + p.curl * 0.2 - p.jaw * 0.15;
    M.head.rotation.z = s === 'stunned' ? Math.sin(t * 9) * 0.25 : 0;
    M.jaw.rotation.x = p.jaw * 0.75;
    const shut = Math.max(p.curl, p.dead);
    for (const e of M.eyes) e.scale.y = 0.75 * (1 - shut * 0.9);
    M.eyeMat.emissiveIntensity = (2.4 + p.glow * 2 + this.flash * 2) * (1 - p.dead) * (s === 'stunned' ? 0.4 : 1);
    M.throatMat.emissiveIntensity = p.glow * 4;
    M.scales.emissive.setRGB(this.flash * 0.6, this.flash * 0.15, 0);
    // tail sways; curls around the body when asleep
    for (let i = 0; i < M.tail.length; i++) {
      const g = M.tail[i];
      const sway = Math.sin(performance.now() * 0.0016 - i * 0.6) * (0.08 + Math.min(1, this.moveSpeed) * 0.08);
      g.rotation.y = Math.PI * (i === 0 ? 1 : 0) + sway * (1 - p.curl) + p.curl * 0.38;
      g.rotation.x = (i === 0 ? 0.12 : 0.04) * (1 - p.curl) - p.dead * 0.05;
    }
    // wings: folded on the back, spread and beating when it roars, half open while breathing fire
    p.flap += dt * (3 + p.spread * 5);
    for (const W of M.wings) {
      const fold = 1 - p.spread;
      const beat = Math.sin(p.flap) * 0.45 * p.spread;
      // folded: span shortened, swept slightly back and drooping along the flank
      W.g.scale.x = 0.42 + 0.58 * p.spread;
      W.g.rotation.set(0, W.side * (0.3 * fold + 0.05), W.side * (-0.5 * fold + 0.4 * p.spread + beat - p.dead * 0.4));
    }
  }
}
