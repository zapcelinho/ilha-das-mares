import * as THREE from 'three';
import { FlameFx } from '../render/flame';
import { facet, rockGeo } from '../render/geo';
import { MAT, std } from '../render/materials';
import { CollisionWorld } from '../world/collision';
import { heightAt } from '../world/terrain';
import { FIRE } from './items';

export type FireKind = 'pedra' | 'madeira';

export interface Fire {
  id: number;
  kind: FireKind;
  main: boolean;
  pos: THREE.Vector3;
  /** game hours of fuel left */
  fuel: number;
  fx: FlameFx;
  root: THREE.Object3D;
  ember: THREE.MeshBasicMaterial;
  light: THREE.PointLight | null;
  collider: ReturnType<CollisionWorld['addCircle']> | null;
  drowned: boolean;
}

export interface FireSave { kind: FireKind; x: number; z: number; fuel: number }

const EMBER_ON = new THREE.Color(0xff7a3a), EMBER_OFF = new THREE.Color(0x3a302c);

/** Every fire on the island: the camp's stone fire plus the ones the player builds. Fuel is finite. */
export class FireSystem {
  readonly group = new THREE.Group();
  readonly fires: Fire[] = [];
  /** shared lights handed to the nearest burning built fires (fixed count: no shader recompiles) */
  private pool: THREE.PointLight[] = [];
  private nextId = 1;
  static readonly MAX_BUILT = 6;

  constructor(private collision: CollisionWorld, poolSize = 2) {
    this.group.name = 'fires';
    for (let i = 0; i < poolSize; i++) {
      const l = new THREE.PointLight(0xff9a4a, 0, 16, 1.6);
      l.castShadow = false;
      this.pool.push(l);
      this.group.add(l);
    }
  }

  /** Wrap the camp's existing stone ring (its light already exists). */
  addMain(pos: THREE.Vector3, light: THREE.PointLight, ember: THREE.MeshBasicMaterial | null, fuel: number): Fire {
    const fx = new FlameFx(1.05);
    fx.group.position.set(pos.x, pos.y + 0.12, pos.z);
    this.group.add(fx.group);
    const f: Fire = { id: this.nextId++, kind: 'pedra', main: true, pos: pos.clone(), fuel, fx, root: fx.group, ember: ember ?? new THREE.MeshBasicMaterial(), light, collider: null, drowned: false };
    this.fires.push(f);
    return f;
  }

  get built() { return this.fires.filter((f) => !f.main); }

  /** Can a fire be built at (x,z)? Returns a reason when not. */
  canPlace(x: number, z: number, waterLevel: number): string | null {
    const h = heightAt(x, z);
    if (h < waterLevel + 0.15) return 'Aqui está molhado demais para acender fogo.';
    if (h < 0.4) return 'A maré alta chega até aqui. Monte a fogueira mais longe do mar.';
    const s = 1.2;
    const slope = Math.max(Math.abs(heightAt(x + s, z) - heightAt(x - s, z)), Math.abs(heightAt(x, z + s) - heightAt(x, z - s)));
    if (slope > 1.1) return 'O chão é inclinado demais aqui.';
    for (const f of this.fires) if (Math.hypot(f.pos.x - x, f.pos.z - z) < 4) return 'Já existe uma fogueira bem aqui perto.';
    for (const c of this.collision.query(x, z, 1.2)) {
      if (c.tag === 'fire' || c.top <= h + 0.3 || c.bottom >= h + 1.5) continue;
      if (CollisionWorld.sdf(c, x, z) < 0.9) return 'Não há espaço livre aqui.';
    }
    if (this.built.length >= FireSystem.MAX_BUILT) return `Você já tem ${FireSystem.MAX_BUILT} fogueiras montadas. Desmonte uma antes.`;
    return null;
  }

  place(kind: FireKind, x: number, z: number, fuel: number = FIRE[kind].start): Fire {
    const y = heightAt(x, z);
    const root = new THREE.Group();
    root.position.set(x, y, z);
    if (kind === 'pedra') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const st = new THREE.Mesh(rockGeo(700 + this.nextId * 13 + i, 0.24, 0.1), MAT.painted);
        st.position.set(Math.cos(a) * 0.72, -0.04, Math.sin(a) * 0.72);
        st.rotation.y = a;
        st.castShadow = true;
        root.add(st);
      }
      for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 6)), std(i % 2 ? 0x6e4630 : 0x8b5a3c));
        log.rotation.set(0, (i / 3) * Math.PI, Math.PI / 2 - 0.3);
        log.position.y = 0.16;
        root.add(log);
      }
    } else {
      // wooden teepee
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const log = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6), i), std(i % 2 ? 0x7a4e32 : 0x9a6a44));
        log.position.set(Math.cos(a) * 0.26, 0.42, Math.sin(a) * 0.26);
        log.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        log.castShadow = true;
        root.add(log);
      }
      for (let i = 0; i < 2; i++) {
        const base = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6)), std(0x6e4630));
        base.rotation.set(0, i * 1.6 + 0.4, Math.PI / 2);
        base.position.y = 0.07;
        root.add(base);
      }
    }
    const ember = new THREE.MeshBasicMaterial({ color: EMBER_ON.clone() });
    const emberMesh = new THREE.Mesh(new THREE.CircleGeometry(kind === 'pedra' ? 0.42 : 0.3, 10).rotateX(-Math.PI / 2), ember);
    emberMesh.position.y = 0.03;
    root.add(emberMesh);
    const fx = new FlameFx(kind === 'pedra' ? 0.95 : 0.8);
    fx.group.position.y = 0.1;
    root.add(fx.group);
    this.group.add(root);
    const collider = this.collision.addCircle(x, z, kind === 'pedra' ? 0.8 : 0.5, y - 1, y + 0.3, { walkable: false, tag: 'fire' });
    const f: Fire = { id: this.nextId++, kind, main: false, pos: new THREE.Vector3(x, y, z), fuel, fx, root, ember, light: null, collider, drowned: false };
    this.fires.push(f);
    return f;
  }

  remove(f: Fire) {
    if (f.main) return;
    const i = this.fires.indexOf(f);
    if (i >= 0) this.fires.splice(i, 1);
    this.group.remove(f.root);
    if (f.collider) f.collider.active = false;
    f.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.type !== 'PlaneGeometry') m.geometry.dispose(); });
  }

  /** Add one log: returns hours actually added (0 when already full). */
  addLog(f: Fire): number {
    const def = FIRE[f.kind];
    const add = Math.min(def.perLog, def.max - f.fuel);
    if (add < 0.25) return 0;
    f.fuel += add;
    f.drowned = false;
    return add;
  }

  lit(f: Fire) { return f.fuel > 0 && !f.drowned; }

  nearest(p: THREE.Vector3, r: number): Fire | null {
    let best: Fire | null = null, bd = r;
    for (const f of this.fires) {
      const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z);
      if (d < bd && Math.abs(f.pos.y - p.y) < 2.5) { bd = d; best = f; }
    }
    return best;
  }

  /** dHours: game hours elapsed since last frame (rest skips burn fuel too). */
  update(dHours: number, time: number, waterLevel: number, focus: THREE.Vector3, night: number, sparks: (at: THREE.Vector3) => void): string[] {
    const events: string[] = [];
    const flick = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 7.3) * 0.07;
    for (const f of this.fires) {
      if (f.fuel > 0) {
        f.fuel = Math.max(0, f.fuel - dHours * FIRE[f.kind].burn);
        if (f.fuel === 0) events.push(`${f.main ? 'A fogueira do acampamento' : FIRE[f.kind].name} apagou: a lenha acabou.`);
      }
      // the tide drowns fires built too low
      if (!f.drowned && f.fuel > 0 && waterLevel > f.pos.y + 0.05) { f.drowned = true; f.fuel = 0; events.push(`A maré alcançou a ${FIRE[f.kind].name.toLowerCase()} e apagou o fogo.`); }
      const burning = this.lit(f);
      // dim the last hour
      const target = burning ? Math.min(1, 0.35 + f.fuel * 0.65) : 0;
      f.fx.power += (target - f.fx.power) * Math.min(1, dHours > 0.05 ? 1 : 0.05);
      f.fx.update(time);
      f.ember.color.copy(EMBER_OFF).lerp(EMBER_ON, Math.min(1, f.fx.power * 1.2 + (f.fuel > 0 ? 0 : 0)));
      if (f.main && f.light) f.light.intensity = (2.5 + night * 9) * flick * f.fx.power;
      const near = Math.hypot(f.pos.x - focus.x, f.pos.z - focus.z) < 60;
      if (burning && near && Math.random() < 0.13 * f.fx.power) sparks(new THREE.Vector3(f.pos.x, f.pos.y + 0.6, f.pos.z));
    }
    // hand the pooled lights to the nearest burning built fires
    const cands = this.fires.filter((x) => !x.main && x.fx.power > 0.05)
      .map((x) => ({ f: x, d: Math.hypot(x.pos.x - focus.x, x.pos.z - focus.z) }))
      .filter((x) => x.d < 45).sort((a, b) => a.d - b.d);
    this.pool.forEach((l, i) => {
      const c = cands[i];
      if (!c) { l.intensity = 0; return; }
      l.position.set(c.f.pos.x, c.f.pos.y + 1.0, c.f.pos.z);
      l.intensity = (1.6 + night * 7) * flick * c.f.fx.power * (c.f.kind === 'pedra' ? 1 : 0.8);
    });
    return events;
  }

  toJSON(): { main: number; built: FireSave[] } {
    const main = this.fires.find((f) => f.main);
    return { main: main ? main.fuel : 0, built: this.built.map((f) => ({ kind: f.kind, x: f.pos.x, z: f.pos.z, fuel: f.fuel })) };
  }
  load(d: { main: number; built: FireSave[] } | undefined, defaultMain: number) {
    for (const f of [...this.built]) this.remove(f);
    const main = this.fires.find((f) => f.main);
    if (main) { main.fuel = d ? d.main : defaultMain; main.drowned = false; }
    for (const b of d?.built ?? []) if (b && FIRE[b.kind]) this.place(b.kind, b.x, b.z, b.fuel);
    for (const f of this.fires) f.fx.power = this.lit(f) ? 1 : 0;
  }
}
