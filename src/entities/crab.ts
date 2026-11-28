import * as THREE from 'three';
import { clamp, damp, dampAngle, range, rng, wrapAngle } from '../core/math';
import { COL, facet, merge, mergeStaticChildren, paint, solid, tf } from '../render/geo';
import { MAT, std } from '../render/materials';
import { symbolPlate } from '../world/structures';
import type { CollisionWorld } from '../world/collision';

export type CrabState = 'disguised' | 'idle' | 'wander' | 'chase' | 'windup' | 'strike' | 'recover' | 'stunned' | 'hurt' | 'dead';

/** The stone-shell crab: a hermit crab wearing a ruin stone, moss, coral and barnacles. Eyes glow. */
function buildCrabModel(seed: number, guardian: boolean) {
  const r = rng(seed);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shellCol = new THREE.Color(0xb3a8a8);
  const crabRed = std(0xd2573e, { roughness: 0.7 });
  const crabLight = std(0xeaa064, { roughness: 0.7 });
  // body
  const torso = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(0.5, 1), seed, 0.03).scale(1.15, 0.6, 1.0), crabRed);
  torso.position.set(0, 0.42, 0.18);
  torso.castShadow = true;
  body.add(torso);
  // stone shell (ruin stone with the spiral)
  const shellGeo = facet(new THREE.IcosahedronGeometry(0.85, 1), seed + 1, 0.12).scale(1.1, 0.85, 1.05);
  paint(shellGeo, (c, n) => {
    const h = Math.abs(Math.sin(c.x * 9 + c.y * 5 + c.z * 7));
    const col = shellCol.clone().lerp(h > 0.5 ? COL.rockLight : COL.rockDark, h * 0.5);
    if (n.y > 0.6 && h > 0.55) col.copy(h > 0.8 ? COL.moss : new THREE.Color(0x9fbf4a));
    else if (n.y > 0.1 && h > 0.9) col.copy(COL.moss);
    return col;
  });
  const shell = new THREE.Mesh(shellGeo, MAT.painted);
  shell.position.set(0, 0.95, -0.25);
  shell.castShadow = true;
  body.add(shell);
  // moss drips (simple hanging facets)
  const drips: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.3;
    const g = facet(new THREE.ConeGeometry(0.08, range(r, 0.25, 0.45), 4));
    g.rotateX(Math.PI);
    g.translate(Math.cos(a) * 0.86, 0.68, Math.sin(a) * 0.82 - 0.25);
    drips.push(solid(g, 0x8fbf4a));
  }
  // coral branches on top
  for (let i = 0; i < 2; i++) {
    const base = new THREE.Vector3(range(r, -0.3, 0.3), 1.65, -0.35 + i * 0.2);
    for (let b = 0; b < 4; b++) {
      const h = range(r, 0.25, 0.5);
      const g = facet(new THREE.CylinderGeometry(0.035, 0.06, h, 5));
      g.translate(0, h / 2, 0);
      g.rotateZ(range(r, -0.6, 0.6)); g.rotateX(range(r, -0.4, 0.4));
      g.translate(base.x, base.y - 0.05, base.z);
      drips.push(solid(g, 0xf2665a));
    }
  }
  // barnacles + a starfish
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    const g = facet(new THREE.CylinderGeometry(0.05, 0.08, 0.09, 6));
    g.lookAt(new THREE.Vector3(Math.cos(a), 0.4, Math.sin(a)));
    g.rotateX(Math.PI / 2);
    g.translate(Math.cos(a) * 0.8, 1.2 + r() * 0.2, Math.sin(a) * 0.78 - 0.25);
    drips.push(solid(g, 0xe8d8b8));
  }
  const deco = new THREE.Mesh(merge(drips), MAT.painted);
  deco.castShadow = true;
  body.add(deco);
  const spiral = symbolPlate('espiral', 0.8);
  spiral.position.set(0.93, 1.0, -0.25);
  spiral.rotation.y = Math.PI / 2;
  body.add(spiral);
  // face plate + eyes
  const face = new THREE.Mesh(facet(new THREE.BoxGeometry(0.55, 0.3, 0.2), seed, 0.02), crabRed);
  face.position.set(0, 0.55, 0.62);
  body.add(face);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc21a, emissiveIntensity: 2.2, roughness: 0.3 });
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMat);
    e.scale.set(1.2, 0.8, 0.6);
    e.position.set(0.13 * s, 0.66, 0.72);
    body.add(e);
    eyes.push(e);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), crabRed);
    brow.position.set(0.13 * s, 0.75, 0.73);
    brow.rotation.z = 0.35 * s;
    body.add(brow);
  }
  // mouth plates
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.05), crabLight);
    t.position.set((i - 1) * 0.11, 0.46, 0.72);
    body.add(t);
  }
  // claws
  const claws: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.42 * s, 0.45, 0.45);
    body.add(arm);
    const upper = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6)), crabRed);
    upper.rotation.x = Math.PI / 2.5; upper.position.set(0.05 * s, 0, 0.15);
    arm.add(upper);
    const claw = new THREE.Group();
    claw.position.set(0.1 * s, -0.02, 0.4);
    arm.add(claw);
    const palm = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(0.2, 1), seed + s, 0.02).scale(0.9, 1, 1.25), crabRed);
    palm.castShadow = true;
    claw.add(palm);
    const pincerTop = new THREE.Mesh(facet(new THREE.ConeGeometry(0.09, 0.32, 5)).rotateX(Math.PI / 2), crabLight);
    pincerTop.position.set(0, 0.07, 0.25);
    claw.add(pincerTop);
    const pincer = new THREE.Group();
    pincer.position.set(0, -0.05, 0.12);
    const pb = new THREE.Mesh(facet(new THREE.ConeGeometry(0.07, 0.26, 5)).rotateX(Math.PI / 2), crabLight);
    pb.position.z = 0.12;
    pincer.add(pb);
    claw.add(pincer);
    claw.userData.pincer = pincer;
    claws.push(arm);
  }
  // legs (3 per side, two segments)
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const hip = new THREE.Group();
    hip.position.set(0.45 * s, 0.42, 0.15 - i * 0.28);
    hip.rotation.y = s * (Math.PI / 2 + (i - 1) * 0.35);
    body.add(hip);
    const thigh = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 5)).translate(0, 0.21, 0), crabRed);
    thigh.rotation.x = Math.PI / 2 - 0.7;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.set(0, 0.28, 0.3);
    hip.add(knee);
    const shin = new THREE.Mesh(facet(new THREE.ConeGeometry(0.05, 0.5, 5)).translate(0, -0.25, 0), crabLight);
    shin.rotation.x = 0.35;
    knee.add(shin);
    hip.userData.side = s; hip.userData.i = i;
    legs.push(hip);
  }
  if (guardian) root.scale.setScalar(1.6);
  mergeStaticChildren(root, new Set<THREE.Object3D>([...eyes, shell]));
  // shadow-free tf to avoid unused import
  void tf;
  return { root, body, shell, eyes, eyeMat, claws, legs };
}

export class Crab {
  readonly model: ReturnType<typeof buildCrabModel>;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  state: CrabState = 'disguised';
  private stateT = 0;
  hp: number; maxHp: number;
  readonly radius: number;
  private wanderTarget = new THREE.Vector3();
  private flash = 0;
  private walkPhase = 0;
  respawnAt = 0;
  private hitsTaken = 0;
  lastHitByPlayer = 0;
  aggroRange: number;
  onAttack: (crab: Crab) => void = () => {};
  onDeath: (crab: Crab) => void = () => {};
  onAlert: (crab: Crab) => void = () => {};
  private knock = new THREE.Vector3();
  private _toP = new THREE.Vector3();
  private _fwd = new THREE.Vector3();
  readonly home: THREE.Vector3;
  nightBoost = 1;

  constructor(home: THREE.Vector3, readonly guardian = false, seed = 1) {
    this.model = buildCrabModel(seed, guardian);
    this.home = home.clone();
    this.pos.copy(home);
    this.maxHp = this.hp = guardian ? 160 : 55;
    this.radius = guardian ? 1.5 : 0.95;
    this.aggroRange = guardian ? 11 : 7.5;
    this.yaw = Math.random() * 6;
  }
  get object() { return this.model.root; }
  get alive() { return this.state !== 'dead'; }
  get damage() { return (this.guardian ? 18 : 11) * this.nightBoost; }

  private set(s: CrabState) { this.state = s; this.stateT = 0; }

  takeHit(dmg: number, from: THREE.Vector3, stoneBonus: number): number {
    if (!this.alive) return 0;
    // stone shell resists sharp blows from behind, blunt tools crack it
    const toAttacker = Math.atan2(from.x - this.pos.x, from.z - this.pos.z);
    const facing = Math.abs(wrapAngle(toAttacker - this.yaw)) < Math.PI / 2;
    const shellHit = !facing;
    let final = dmg * (this.state === 'stunned' ? 1.8 : 1);
    if (this.state === 'disguised' || this.state === 'idle') final *= 1.3;
    if (shellHit) final *= 0.55 * stoneBonus;
    final = Math.round(final / Math.sqrt(this.nightBoost));
    this.hp -= final;
    this.flash = 1;
    this.hitsTaken++;
    const away = new THREE.Vector3(this.pos.x - from.x, 0, this.pos.z - from.z).normalize();
    this.knock.copy(away).multiplyScalar(this.guardian ? 2 : 4);
    if (this.hp <= 0) { this.set('dead'); this.onDeath(this); }
    else if (this.state === 'disguised' || this.state === 'idle' || this.state === 'wander') { this.set('chase'); this.onAlert(this); }
    else if (this.state !== 'stunned' && this.state !== 'strike') this.set('hurt');
    return final;
  }
  stun() { if (this.alive) { this.set('stunned'); this.flash = 0.5; } }

  update(dt: number, player: THREE.Vector3, playerAlive: boolean, collision: CollisionWorld, groundAt: (x: number, z: number) => number, active: boolean, _waterLevel?: number) {
    this.stateT += dt;
    const toP = this._toP.set(player.x - this.pos.x, 0, player.z - this.pos.z);
    const dist = toP.length();
    const m = this.model;
    let moveSpeed = 0;
    let targetYaw = this.yaw;
    const reach = this.radius + 1.0;
    switch (this.state) {
      case 'disguised':
        if (active && playerAlive && dist < this.aggroRange * 0.75) { this.set('chase'); this.onAlert(this); }
        break;
      case 'idle':
        if (active && playerAlive && dist < this.aggroRange) { this.set('chase'); this.onAlert(this); }
        else if (this.stateT > 3) {
          this.wanderTarget.set(this.home.x + range(Math.random, -6, 6), 0, this.home.z + range(Math.random, -6, 6));
          this.set('wander');
        } else if (this.stateT > 2.5 && Math.random() < 0.01) this.set('disguised');
        break;
      case 'wander': {
        const d = new THREE.Vector3(this.wanderTarget.x - this.pos.x, 0, this.wanderTarget.z - this.pos.z);
        if (d.length() < 0.5 || this.stateT > 6) this.set(Math.random() < 0.4 ? 'disguised' : 'idle');
        targetYaw = Math.atan2(d.x, d.z);
        moveSpeed = 1.2;
        if (active && playerAlive && dist < this.aggroRange) { this.set('chase'); this.onAlert(this); }
        break;
      }
      case 'chase':
        targetYaw = Math.atan2(toP.x, toP.z);
        moveSpeed = (this.guardian ? 2.6 : 3.1) * (this.nightBoost > 1 ? 1.2 : 1);
        if (!playerAlive || !active || dist > this.aggroRange * 2.2 || this.pos.distanceTo(this.home) > 30) this.set('idle');
        else if (dist < reach + 0.3) this.set('windup');
        break;
      case 'windup':
        targetYaw = Math.atan2(toP.x, toP.z);
        if (this.stateT > (this.guardian ? 0.75 : 0.6) / Math.sqrt(this.nightBoost)) this.set('strike');
        break;
      case 'strike':
        moveSpeed = this.stateT < 0.15 ? 5 : 0;
        if (this.stateT > 0.12 && this.stateT - dt <= 0.12) this.onAttack(this);
        if (this.stateT > 0.35) this.set('recover');
        break;
      case 'recover':
        if (this.stateT > (this.guardian ? 0.9 : 0.75)) this.set(dist < this.aggroRange ? 'chase' : 'idle');
        break;
      case 'stunned':
        if (this.stateT > 1.8) this.set('chase');
        break;
      case 'hurt':
        if (this.stateT > 0.35) this.set('chase');
        break;
      case 'dead':
        break;
    }
    if (this.alive) this.yaw = dampAngle(this.yaw, targetYaw, this.state === 'windup' ? 6 : 8, dt);
    // crabs scuttle sideways-ish: move along facing with a slight sideways bias
    const fwd = this._fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const step = moveSpeed * dt;
    this.pos.x += fwd.x * step + this.knock.x * dt;
    this.pos.z += fwd.z * step + this.knock.z * dt;
    this.knock.multiplyScalar(Math.exp(-6 * dt));
    if (this.alive) collision.resolve(this.pos, this.radius * 0.8, 1.2, 0.5);
    // keep out of the player
    if (this.alive && dist < this.radius + 0.35 && dist > 0.001) {
      const push = (this.radius + 0.35 - dist);
      this.pos.x -= (toP.x / dist) * push; this.pos.z -= (toP.z / dist) * push;
    }
    this.pos.y = groundAt(this.pos.x, this.pos.z);

    // ---- animation ----
    this.walkPhase += dt * (moveSpeed * 6 + (this.state === 'chase' ? 2 : 0));
    const root = m.root;
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    const tuck = this.state === 'disguised' ? 1 : 0;
    const k = this.state === 'dead' ? Math.min(1, this.stateT * 2) : 0;
    m.body.position.y = damp(m.body.position.y, -tuck * 0.42 - k * 0.3, 6, dt);
    m.body.rotation.z = this.state === 'dead' ? Math.min(Math.PI * 0.9, this.stateT * 4) : this.state === 'stunned' ? Math.sin(this.stateT * 12) * 0.12 : 0;
    m.body.rotation.x = this.state === 'windup' ? -0.15 : this.state === 'strike' ? 0.2 : 0;
    for (const leg of m.legs) {
      const i = leg.userData.i as number, s = leg.userData.side as number;
      const ph = this.walkPhase + i * 2.1 + (s > 0 ? Math.PI : 0);
      leg.rotation.z = (Math.sin(ph) * 0.35 * Math.min(1, moveSpeed)) + tuck * 0.9 * s;
      leg.rotation.x = Math.max(0, Math.cos(ph)) * 0.3 * Math.min(1, moveSpeed);
      leg.scale.setScalar(1 - tuck * 0.5);
    }
    const raise = this.state === 'windup' ? clamp(this.stateT * 3, 0, 1) : this.state === 'strike' ? 1 - this.stateT * 2 : 0;
    m.claws.forEach((c, i) => {
      c.rotation.x = -raise * 1.1 + (this.state === 'chase' ? Math.sin(this.walkPhase + i) * 0.1 : 0);
      c.rotation.y = (i ? -1 : 1) * raise * 0.3;
      c.scale.setScalar(1 - tuck * 0.7);
      const pin = c.children[1]?.userData.pincer as THREE.Object3D | undefined;
      if (pin) pin.rotation.x = this.state === 'strike' ? 0 : 0.35 + Math.sin(this.walkPhase * 2) * 0.15;
    });
    this.flash = Math.max(0, this.flash - dt * 4);
    const eyeGlow = this.state === 'disguised' ? 0 : this.state === 'windup' ? 4 + Math.sin(this.stateT * 40) * 2 : 2.2;
    m.eyeMat.emissiveIntensity = (eyeGlow + this.flash * 3) * (this.nightBoost > 1 ? 1.4 : 1) * (this.state === 'dead' ? 0 : 1);
    m.eyes.forEach((e) => (e.visible = this.state !== 'disguised'));
    m.shell.rotation.z = this.flash * 0.08 * Math.sin(this.stateT * 60);
  }

  revive() {
    this.hp = this.maxHp;
    this.pos.copy(this.home);
    this.set('disguised');
    this.model.body.rotation.set(0, 0, 0);
    this.model.root.visible = true;
  }
}
