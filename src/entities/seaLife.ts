// Life in the sea around the island, from the Quaternius fish pack (CC0), repainted in the island palette:
// a pod of dolphins leaping off the cove by day, a manta ray gliding in deep water, a shark fin circling
// further out after dark and, once in a while, a whale surfacing on the horizon.
import * as THREE from 'three';
import { prop, propClips, type PropName } from '../render/assets';
import { heightAt } from '../world/terrain';

interface Swimmer {
  obj: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  /** circle the animal swims along */
  c: THREE.Vector2; r: number; speed: number; a: number;
  kind: 'dolphin' | 'manta' | 'shark' | 'whale';
  ph: number;
  /** blowhole, in the holder's local space (whale only) */
  blow?: THREE.Vector3;
}

const COLORS: Record<string, Record<string, number>> = {
  Dolphin: { Top: 0x6f8fae, Bottom: 0xdfe8ef },
  Manta_ray: { Top: 0x3d5878, Bottom: 0xeef0f2 },
  Shark: { Top: 0x5d7389, Bottom: 0xdde3e8 },
  Whale: { Top: 0x3f4f7a, Bottom: 0xd8c8ae },
};

/** the pack models already face +Z after import (head forward), so no extra turn */
const FACING = 0;

export class SeaLife {
  readonly group = new THREE.Group();
  private list: Swimmer[] = [];
  private tmp = new THREE.Vector3();
  private spout = new Spout();

  constructor() {
    this.group.name = 'seaLife';
    // pod of three dolphins off the pier, in front of the camp
    for (let i = 0; i < 3; i++) this.add('Dolphin', 2.3, 'dolphin', deep([-34, 182], 20), 20, 0.16, -i * 0.11, i * 1.7);
    // manta ray over the deep water between the cove and the ruins
    this.add('Manta_ray', 3.2, 'manta', deep([20, 180], 16), 16, -0.07, 0, 0);
    // shark fin further out
    this.add('Shark', 3.4, 'shark', deep([75, 205], 14), 14, 0.11, 0, 0);
    // whale on the horizon
    this.add('Whale', 16, 'whale', new THREE.Vector2(-120, 255), 40, 0.018, 0, 0);
    this.group.add(this.spout.group);
  }

  private add(name: PropName, len: number, kind: Swimmer['kind'], c: THREE.Vector2 | null, r: number, speed: number, a: number, ph: number) {
    if (!c) return;
    const model = prop(name, { recolor: COLORS[name] });
    if (!model) return;
    // fit length (horizontal extent) and centre the model on the holder
    model.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(model);
    const size = bb.getSize(this.tmp);
    const k = len / Math.max(size.x, size.z, 1e-6);
    model.scale.multiplyScalar(k);
    const ctr = bb.getCenter(new THREE.Vector3()).multiplyScalar(k);
    model.position.sub(ctr);
    const pivot = new THREE.Group();
    pivot.rotation.y = FACING;
    pivot.add(model);
    const obj = new THREE.Group();
    obj.add(pivot);
    obj.traverse((o) => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) o.castShadow = kind !== 'whale'; });
    this.group.add(obj);
    let mixer: THREE.AnimationMixer | null = null;
    const clip = propClips(name)[0];
    if (clip) {
      mixer = new THREE.AnimationMixer(model);
      const act = mixer.clipAction(clip);
      act.time = ph;
      act.timeScale = kind === 'whale' ? 0.35 : kind === 'manta' ? 0.5 : 1;
      act.play();
    }
    // blowhole: on top of the back, a little behind the head
    const blow = kind === 'whale' ? new THREE.Vector3(0, size.y * k * 0.42, len * 0.2) : undefined;
    this.list.push({ obj, mixer, c, r, speed, a: a + ph * 0.37, kind, ph, blow });
  }

  update(dt: number, time: number, night: number, water: number) {
    for (const s of this.list) {
      s.a += s.speed * dt;
      const x = s.c.x + Math.cos(s.a) * s.r, z = s.c.y + Math.sin(s.a) * s.r;
      // heading along the circle tangent
      const dir = Math.sign(s.speed);
      const yaw = Math.atan2(-Math.sin(s.a) * dir, Math.cos(s.a) * dir);
      let y = water, pitch = 0, show = true, blowing = 0;
      if (s.kind === 'dolphin') {
        // leap every few seconds: a short arc out of the water, then a stretch just under the surface
        show = night < 0.6;
        const T = 4.2, t = ((time + s.ph) % T) / T;
        const jump = t < 0.32 ? Math.sin((t / 0.32) * Math.PI) : 0;
        y = water - 0.7 + jump * 2.2;
        pitch = t < 0.32 ? Math.cos((t / 0.32) * Math.PI) * 0.75 : 0;
      } else if (s.kind === 'manta') {
        y = water - 0.45 + Math.sin(time * 0.5) * 0.1;
      } else if (s.kind === 'shark') {
        // only the dorsal fin breaks the surface
        show = night > 0.35;
        y = water - 0.62 + Math.sin(time * 1.3) * 0.03;
      } else {
        // the whale surfaces for ~20 s out of every 100 s, otherwise it is deep below
        const T = 100, t = (time % T) / T;
        const up = t < 0.2 ? Math.sin((t / 0.2) * Math.PI) : 0;
        y = water - 6 + up * 5.4;
        pitch = t < 0.2 ? Math.cos((t / 0.2) * Math.PI) * 0.12 : 0;
        show = up > 0.02;
        // two breaths while it is up: a tall plume of spray from the blowhole
        const b1 = (t - 0.06) / 0.035, b2 = (t - 0.115) / 0.035;
        blowing = b1 > 0 && b1 < 1 ? Math.sin(b1 * Math.PI) : b2 > 0 && b2 < 1 ? Math.sin(b2 * Math.PI) * 0.8 : 0;
      }
      s.obj.visible = show;
      if (!show) { if (s.blow) this.spout.emit(dt, this.tmp, 0); continue; }
      s.obj.position.set(x, y, z);
      s.obj.rotation.set(0, 0, 0);
      s.obj.rotateY(yaw);
      s.obj.rotateX(-pitch);
      if (s.kind === 'manta') s.obj.rotateZ(Math.sin(time * 0.7) * 0.1);
      s.mixer?.update(dt);
      if (s.blow) {
        s.obj.updateMatrixWorld();
        this.spout.emit(dt, s.obj.localToWorld(this.tmp.copy(s.blow)), blowing);
      }
    }
    this.spout.update(dt, water, night);
  }
}

/** Whale spout: a misty column plus a fountain of droplets that rise, spread with the wind and fall back. */
class Spout {
  readonly group = new THREE.Group();
  private N = 160;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private points: THREE.Points;
  private column: THREE.Mesh;
  private colMat: THREE.MeshBasicMaterial;
  private dropMat: THREE.PointsMaterial;
  private next = 0;
  private acc = 0;
  private strength = 0;

  constructor() {
    this.group.name = 'whaleSpout';
    this.pos = new Float32Array(this.N * 3).fill(-999);
    this.vel = new Float32Array(this.N * 3);
    this.life = new Float32Array(this.N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    // soft round droplet sprite
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const cx = cv.getContext('2d')!;
    const grad = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = grad; cx.fillRect(0, 0, 32, 32);
    this.dropMat = new THREE.PointsMaterial({ color: 0xf2faff, size: 1.6, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.9, depthWrite: false });
    this.points = new THREE.Points(geo, this.dropMat);
    this.points.frustumCulled = false;
    this.colMat = new THREE.MeshBasicMaterial({ color: 0xeef7ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    // open cone widening upwards, pivot at the base
    this.column = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.25, 1, 10, 1, true).translate(0, 0.5, 0), this.colMat);
    this.column.visible = false;
    // draw after the (transparent) sea, or the water paints over the base of the plume
    this.points.renderOrder = this.column.renderOrder = 10;
    this.group.add(this.points, this.column);
  }

  emit(dt: number, at: THREE.Vector3, strength: number) {
    this.strength = strength;
    this.column.visible = strength > 0.02;
    if (!this.column.visible) return;
    this.column.position.copy(at);
    this.column.scale.set(0.6 + strength * 0.6, 0.5 + strength * 6.5, 0.6 + strength * 0.6);
    this.acc += dt * 90 * strength;
    while (this.acc >= 1) {
      this.acc -= 1;
      const i = this.next, j = i * 3;
      this.next = (this.next + 1) % this.N;
      this.pos[j] = at.x + (Math.random() - 0.5) * 0.4;
      this.pos[j + 1] = at.y;
      this.pos[j + 2] = at.z + (Math.random() - 0.5) * 0.4;
      const a = Math.random() * Math.PI * 2, spread = 0.6 + Math.random() * 1.6;
      this.vel[j] = Math.cos(a) * spread + 0.8; // a little sea breeze
      this.vel[j + 1] = 9.5 + Math.random() * 4 * strength;
      this.vel[j + 2] = Math.sin(a) * spread;
      this.life[i] = 1.6 + Math.random() * 0.8;
    }
  }

  update(dt: number, water: number, night: number) {
    this.colMat.opacity = this.strength * 0.38;
    this.dropMat.opacity = 0.9 - night * 0.45;
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      this.vel[j + 1] -= 7 * dt;
      // air drag, so the plume fans out at the top
      this.vel[j] *= 1 - dt * 0.4; this.vel[j + 2] *= 1 - dt * 0.4;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.life[i] <= 0 || this.pos[j + 1] < water) { this.life[i] = 0; this.pos[j + 1] = -999; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

/** keep a swimming circle only if it stays over deep water (seabed well below the lowest tide) */
function deep(c: [number, number], r: number): THREE.Vector2 | null {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (heightAt(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r) > -3) {
      console.warn('[seaLife] raso demais em', c);
      return null;
    }
  }
  return new THREE.Vector2(c[0], c[1]);
}
