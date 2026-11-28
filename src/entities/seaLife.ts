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
    this.list.push({ obj, mixer, c, r, speed, a: a + ph * 0.37, kind, ph });
  }

  update(dt: number, time: number, night: number, water: number) {
    for (const s of this.list) {
      s.a += s.speed * dt;
      const x = s.c.x + Math.cos(s.a) * s.r, z = s.c.y + Math.sin(s.a) * s.r;
      // heading along the circle tangent
      const dir = Math.sign(s.speed);
      const yaw = Math.atan2(-Math.sin(s.a) * dir, Math.cos(s.a) * dir);
      let y = water, pitch = 0, show = true;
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
      }
      s.obj.visible = show;
      if (!show) continue;
      s.obj.position.set(x, y, z);
      s.obj.rotation.set(0, 0, 0);
      s.obj.rotateY(yaw);
      s.obj.rotateX(-pitch);
      if (s.kind === 'manta') s.obj.rotateZ(Math.sin(time * 0.7) * 0.1);
      s.mixer?.update(dt);
    }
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
