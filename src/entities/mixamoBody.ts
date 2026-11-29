// The rigged characters made in Meshy (the explorer, Manuella), with its own Mixamo skeleton and keyframed clips (idle, walk, run, swim).
// Locomotion comes from those clips. Everything else (attacks, roll, aim, block, jump, crouch, riding, whistle…)
// is still posed by the procedural CharacterRig, which keeps running invisibly: each frame its joint rotations are
// retargeted onto the Mixamo bones and blended over the clips. Upper-body actions (attack, aim, block, whistle…)
// only take the spine, head and arms, so the legs keep walking or running with the clips underneath.
//
// Retargeting works on rotations relative to each skeleton's own bind pose (both in the model's A-pose), so it
// doesn't care that Mixamo bones and the rig's groups have different axes:
//   boneWorld = rigJointWorld · rigJointRestWorld⁻¹ · boneBindWorld
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clamp, damp, smoothstep } from '../core/math';
import { addRim, type AnimInput, type CharacterRig } from './characterRig';
import { fitRigToPoints } from './skinnedModel';

type Loco = 'idle' | 'idle2' | 'walk' | 'run' | 'swim';
const CLIP_NAMES: Record<Loco, string> = { idle: 'Idle_3', idle2: 'Idle_4', walk: 'Walking', run: 'Running', swim: 'Swim_Forward' };

/** A rigged Meshy character. Height is in rig units: the rig's own look.scale scales it again (Manuella is 1.03). */
interface ModelSpec {
  file: string;
  height: number;
  /** a backpack box (model units, metres, model 1.70 tall facing +Z) whose vertices ride on the upper spine only */
  backpack?: { halfWidth: number; y0: number; y1: number; zBehind: number };
}
export const MODELS = {
  explorador: { file: 'explorador-rig.glb', height: 1.72, backpack: { halfWidth: 0.22, y0: 0.72, y1: 1.17, zBehind: -0.11 } },
  manuella: { file: 'manuella-rig.glb', height: 1.72 },
} satisfies Record<string, ModelSpec>;
export type ModelKey = keyof typeof MODELS;

const loaded: Partial<Record<ModelKey, { scene: THREE.Group; clips: THREE.AnimationClip[] }>> = {};

/** Loads the rigged explorer once (boot). False if it failed (the player then keeps the procedural body). */
export const loadExplorerRig = () => loadRigModel('explorador');
/** Puts (a copy of) the rigged explorer on this rig. */
export const useExplorerRig = (rig: CharacterRig) => useRigModel('explorador', rig);

export async function loadRigModel(key: ModelKey): Promise<boolean> {
  try {
    const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/personagem/${MODELS[key].file}`);
    let ok = false;
    g.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      ok = true;
      m.castShadow = true; m.receiveShadow = true;
      m.frustumCulled = false; // a single character; its bounds move with the bones
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.roughness = 0.8; mat.metalness = 0;
      if (mat.map) mat.map.anisotropy = 4;
      addRim(mat); // same sun-tinted rim light as the other characters
    });
    if (!ok) return false;
    loaded[key] = { scene: g.scene, clips: g.animations };
    return true;
  } catch (e) {
    console.warn(`[personagem] ${MODELS[key].file} não carregou`, e);
    return false;
  }
}

export const hasExplorerRig = () => !!loaded.explorador;

/** Puts (a copy of) a loaded rigged model on this rig; null (the rig stays procedural) if it isn't loaded. */
export function useRigModel(key: ModelKey, rig: CharacterRig): MixamoBody | null {
  const m = loaded[key];
  if (!m) return null;
  return new MixamoBody(rig, SkeletonUtils.clone(m.scene) as THREE.Group, m.clips, MODELS[key]);
}

type Group = 'upper' | 'lower' | 'free';
interface BoneInfo {
  bone: THREE.Bone;
  parent: number;
  group: Group;
  bindLocal: THREE.Quaternion;
  bindWorld: THREE.Quaternion;
  /** rig joint that drives this bone, and the inverse of its rest rotation (root space) */
  src: THREE.Object3D | null;
  srcRestInv: THREE.Quaternion;
}

const baseName = (b: THREE.Object3D) => b.name.replace(/^mixamorig:?/, '');

/** the clip's hip drift (Swim_Forward swims forward ~1.6 m): pin the hips' X/Z to their first key */
function pinHips(clip: THREE.AnimationClip) {
  for (const t of clip.tracks) {
    if (!/Hips\.position$/.test(t.name)) continue;
    const v = t.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
}

export class MixamoBody {
  readonly holder = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private act = {} as Record<Loco, THREE.AnimationAction | null>;
  private w = { idle: 1, idle2: 0, walk: 0, run: 0, swim: 0, upper: 0, lower: 0, missing: 0 };
  private bones: BoneInfo[] = [];
  private world: THREE.Quaternion[] = [];
  private hips!: BoneInfo;
  private hipsBindPos = new THREE.Vector3();
  private rigHipsRest = new THREE.Vector3();
  private armQ = new THREE.Quaternion();
  private headBone: THREE.Bone | null = null;
  private scale = 1;
  private walkSpeed = 1.3;
  private runSpeed = 4;
  private idleSwap = 8;
  // temporaries
  private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private clipQ = new THREE.Quaternion();
  private v = new THREE.Vector3(); private v2 = new THREE.Vector3();

  constructor(private rig: CharacterRig, scene: THREE.Group, clips: THREE.AnimationClip[], spec: ModelSpec) {
    for (const m of rig.procedural) m.parent?.remove(m);
    const saved = { p: rig.root.position.clone(), q: rig.root.quaternion.clone(), s: rig.root.scale.clone() };
    rig.root.position.set(0, 0, 0); rig.root.quaternion.identity(); rig.root.scale.setScalar(1);

    // ---------- model at the explorer's height, soles on the ground ----------
    let skinned: THREE.SkinnedMesh | null = null;
    scene.traverse((o) => { if (!skinned && (o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh; });
    const sk = skinned! as THREE.SkinnedMesh;
    sk.geometry.computeBoundingBox();
    const bb = sk.geometry.boundingBox!;
    this.scale = spec.height / (bb.max.y - bb.min.y);
    this.holder.scale.setScalar(this.scale);
    this.holder.position.y = -bb.min.y * this.scale;
    this.holder.add(scene);
    rig.root.add(this.holder);
    rig.skinned = sk;
    rig.root.updateMatrixWorld(true);

    // the backpack is auto-weighted partly to the arms and head: arms up (swimming, aiming) squashed it.
    // It rides on the upper spine only (a box behind the back, in the model's own units).
    const pack = sk.skeleton.bones.findIndex((b) => baseName(b) === 'Spine2');
    const BACKPACK = spec.backpack;
    if (BACKPACK && pack >= 0) {
      const pos = sk.geometry.attributes.position, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (Math.abs(x) > BACKPACK.halfWidth || y < BACKPACK.y0 || y > BACKPACK.y1 || z > BACKPACK.zBehind) continue;
        si.setXYZW(i, pack, 0, 0, 0); sw.setXYZW(i, 1, 0, 0, 0);
      }
      si.needsUpdate = true; sw.needsUpdate = true;
    }

    // ---------- bones (parents first) ----------
    const all = sk.skeleton.bones.slice();
    const depth = (b: THREE.Object3D) => { let d = 0; for (let o = b.parent; o; o = o.parent) d++; return d; };
    all.sort((a, b) => depth(a) - depth(b));
    const byName = new Map(all.map((b) => [baseName(b), b]));
    const get = (n: string) => byName.get(n) ?? null;
    const wpos = (b: THREE.Object3D | null) => (b ? b.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3());
    // which Mixamo side is the character's left (+X)?
    const leftIsPlusX = wpos(get('LeftArm')).x > 0;
    const L = leftIsPlusX ? 'Left' : 'Right', R = leftIsPlusX ? 'Right' : 'Left';
    const pair = (n: string): [THREE.Vector3, THREE.Vector3] => [wpos(get(L + n)), wpos(get(R + n))];
    const palm = (side: string) => {
      // with finger bones: towards the middle finger's base; without (only the fingertip end bone): a third of the way
      const hand = wpos(get(side + 'Hand')), mid = get(side + 'HandMiddle1'), tip = get(side + 'HandMiddle4');
      return mid ? hand.lerp(wpos(mid), 0.6) : tip ? hand.lerp(wpos(tip), 0.35) : hand;
    };

    // ---------- the rig's joints onto the skeleton's joints, rig in the model's A-pose ----------
    const restoreRig = fitRigToPoints(rig, {
      hip: pair('UpLeg'), knee: pair('Leg'), ankle: pair('Foot'), shoulder: pair('Arm'), elbow: pair('ForeArm'),
      palm: [palm(L), palm(R)], waist: wpos(get('Spine')), neck: wpos(get('Neck')),
    });
    rig.root.updateMatrixWorld(true);

    const src: Record<string, [THREE.Object3D | null, Group]> = {
      Hips: [rig.hips, 'lower'], Spine: [rig.spine, 'upper'], Spine1: [null, 'upper'], Spine2: [null, 'upper'], Neck: [null, 'upper'], Head: [rig.head, 'upper'],
      [L + 'Shoulder']: [null, 'upper'], [L + 'Arm']: [rig.shoulderL, 'upper'], [L + 'ForeArm']: [rig.elbowL, 'upper'], [L + 'Hand']: [rig.elbowL, 'upper'],
      [R + 'Shoulder']: [null, 'upper'], [R + 'Arm']: [rig.shoulderR, 'upper'], [R + 'ForeArm']: [rig.elbowR, 'upper'], [R + 'Hand']: [rig.elbowR, 'upper'],
      [L + 'UpLeg']: [rig.legL, 'lower'], [L + 'Leg']: [rig.kneeL, 'lower'], [L + 'Foot']: [rig.footL, 'lower'], [L + 'ToeBase']: [null, 'lower'],
      [R + 'UpLeg']: [rig.legR, 'lower'], [R + 'Leg']: [rig.kneeR, 'lower'], [R + 'Foot']: [rig.footR, 'lower'], [R + 'ToeBase']: [null, 'lower'],
    };
    const index = new Map<THREE.Bone, number>();
    for (const b of all) {
      const [s, group] = src[baseName(b)] ?? [null, 'free' as Group];
      const info: BoneInfo = {
        bone: b, parent: index.get(b.parent as THREE.Bone) ?? -1, group,
        bindLocal: b.quaternion.clone(), bindWorld: b.getWorldQuaternion(new THREE.Quaternion()),
        src: s, srcRestInv: s ? s.getWorldQuaternion(new THREE.Quaternion()).invert() : new THREE.Quaternion(),
      };
      index.set(b, this.bones.length);
      this.bones.push(info);
      this.world.push(new THREE.Quaternion());
    }
    this.hips = this.bones.find((b) => baseName(b.bone) === 'Hips')!;
    this.hipsBindPos.copy(this.hips.bone.position);
    this.hips.bone.parent!.getWorldQuaternion(this.armQ);
    rig.hips.getWorldPosition(this.rigHipsRest);
    this.headBone = get('Head');

    // tools, torch, shield and bow ride on the real hands now (same placement as on the rig's hands in this pose)
    get(R + 'Hand')?.attach(rig.handR);
    get(L + 'Hand')?.attach(rig.handL);

    restoreRig();
    rig.root.position.copy(saved.p); rig.root.quaternion.copy(saved.q); rig.root.scale.copy(saved.s);

    // ---------- clips ----------
    this.mixer = new THREE.AnimationMixer(scene);
    for (const k of Object.keys(CLIP_NAMES) as Loco[]) {
      const clip = clips.find((c) => c.name === CLIP_NAMES[k]);
      if (!clip) { this.act[k] = null; continue; }
      // keep rotations + the hips' height only (bone lengths never change); both steps are idempotent
      clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || /Hips\.position$/.test(t.name));
      pinHips(clip);
      const a = this.mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(k === 'idle' ? 1 : 0);
      this.act[k] = a;
    }
    this.walkSpeed = this.measureSpeed('walk', 1.3);
    this.runSpeed = this.measureSpeed('run', 4);
    rig.driver = this;
  }

  /** ground speed of a clip (m/s): how fast a planted foot slides back under the body */
  private measureSpeed(k: Loco, fallback: number) {
    const a = this.act[k];
    const foot = this.bones.find((b) => baseName(b.bone) === 'LeftFoot')?.bone;
    if (!a || !foot) return fallback;
    const others = (Object.keys(this.act) as Loco[]).map((n) => [this.act[n], this.act[n]?.getEffectiveWeight() ?? 0] as const);
    for (const [o] of others) o?.setEffectiveWeight(0);
    a.setEffectiveWeight(1);
    const T = a.getClip().duration, N = 90;
    const ys: number[] = [], zs: number[] = [];
    for (let i = 0; i <= N; i++) {
      a.time = (i / N) * T;
      this.mixer.update(0);
      this.holder.updateMatrixWorld(true);
      foot.getWorldPosition(this.v);
      this.rig.root.worldToLocal(this.v);
      ys.push(this.v.y); zs.push(this.v.z);
    }
    for (const [o, w] of others) o?.setEffectiveWeight(w);
    a.time = 0;
    const minY = Math.min(...ys);
    let sum = 0, n = 0;
    for (let i = 1; i <= N; i++) {
      if (ys[i] > minY + 0.03 || ys[i - 1] > minY + 0.03) continue; // only while the foot is planted
      sum += Math.abs(zs[i] - zs[i - 1]) / (T / N); n++;
    }
    const s = n ? sum / n : fallback;
    return s > 0.3 && s < 12 ? s : fallback;
  }

  setHeadVisible(v: boolean) { this.headBone?.scale.setScalar(v ? 1 : 1e-4); }

  update(dt: number, a: AnimInput) {
    const sm = this.rig.state, w = this.w;
    // ---------- locomotion clips ----------
    const swimming = a.swimming && !a.riding;
    // the game moves at 3.5 m/s (a jog) and sprints at 6.4: the walk clip is for slow steps only
    const move = smoothstep(0.15, 0.9, a.speed), run = clamp((a.speed - 1.6) / 1.3, 0, 1);
    this.idleSwap -= dt;
    if (this.idleSwap < 0) this.idleSwap = 9 + Math.random() * 6; // alternate the two idles now and then
    const idle2 = this.idleSwap < 4 ? 1 : 0;
    const tgt = swimming
      ? { idle: 0, idle2: 0, walk: 0, run: 0, swim: 1 }
      : { idle: (1 - move) * (1 - idle2), idle2: (1 - move) * idle2, walk: move * (1 - run), run: move * run, swim: 0 };
    // a state the model has no clip for (e.g. no idle or swim clip) is filled by the procedural pose instead
    let missing = 0;
    for (const k of Object.keys(tgt) as Loco[]) {
      if (!this.act[k]) { missing += tgt[k]; tgt[k] = 0; }
      w[k] = damp(w[k], tgt[k], 7, dt);
      this.act[k]?.setEffectiveWeight(w[k]);
    }
    w.missing = damp(w.missing, missing, 7, dt);
    const aw = this.act.walk, ar = this.act.run;
    if (aw) aw.timeScale = clamp(a.speed / this.walkSpeed, 0.55, 1.7);
    if (ar) {
      ar.timeScale = clamp(a.speed / this.runSpeed, 0.7, 2.1);
      // keep the run in step with the walk while they blend
      if (aw && w.walk > 0.05 && w.run > 0.05) ar.time = (aw.time / aw.getClip().duration) * ar.getClip().duration;
    }
    if (this.act.swim) this.act.swim.timeScale = 0.55 + 0.6 * clamp(a.speed / 2, 0, 1);
    this.mixer.update(dt);

    // ---------- how much of the procedural pose shows ----------
    const act = a.action;
    const full = a.riding || a.sitting || act === 'roll' || act === 'interact' || act === 'drink'
      ? 1 : Math.max(sm.crouch, swimming ? 0 : sm.air, sm.land > 0 ? 0.6 : 0);
    const upperAct = act === 'attack' || act === 'gather' || act === 'block' || act === 'aim' || act === 'whistle'
      || act === 'wave' || act === 'fish' || act === 'hurt' ? 1 : 0;
    const rate = act === 'roll' || act === 'attack' ? 24 : 12;
    w.upper = Math.max(damp(w.upper, Math.max(full, upperAct), rate, dt), w.missing);
    w.lower = Math.max(damp(w.lower, full, rate, dt), w.missing);

    // ---------- bones, parents first ----------
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i];
      const parentW = b.parent >= 0 ? this.world[b.parent] : this.armQ;
      const k = b.group === 'upper' ? w.upper : b.group === 'lower' ? w.lower : 0;
      if (k > 0.001) {
        this.clipQ.copy(b.bone.quaternion);
        if (b.src) {
          // desired root-space rotation, then into the parent's frame
          this.rootQ(b.src, this.q).multiply(b.srcRestInv).multiply(b.bindWorld);
          this.q2.copy(parentW).invert().multiply(this.q);
        } else this.q2.copy(b.bindLocal);
        b.bone.quaternion.slerpQuaternions(this.clipQ, this.q2, k);
      }
      this.world[i].copy(parentW).multiply(b.bone.quaternion);
    }
    // hips height/offset follows the procedural body (jumps, crouch, roll, riding)
    if (w.lower > 0.001) {
      const body = this.rig.body;
      this.v.copy(this.rig.hips.position).applyQuaternion(body.quaternion).add(body.position).sub(this.rigHipsRest).divideScalar(this.scale);
      this.v2.copy(this.hipsBindPos).add(this.v);
      this.hips.bone.position.lerp(this.v2, w.lower);
    }
  }

  /** rotation of a rig joint relative to the rig's root (from local rotations: no matrix update needed) */
  private rootQ(o: THREE.Object3D, out: THREE.Quaternion) {
    out.copy(o.quaternion);
    for (let p = o.parent; p && p !== this.rig.root; p = p.parent) out.premultiply(p.quaternion);
    return out;
  }
}
