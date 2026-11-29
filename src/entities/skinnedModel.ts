// Imported character model (made in Meshy, see docs/CREDITOS.md) driven by the procedural CharacterRig.
// The GLB is a static, textured mesh in an A-pose with no skeleton. Instead of shipping a skeleton and
// keyframed clips, we skin it to the rig's own joint groups: every vertex is weighted to the nearest
// "bone" segments (distance divided by the limb's thickness, so a thin arm doesn't steal the satchel
// beside it). The existing animate() code then moves the model exactly like it moved the procedural body.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addRim, type CharacterRig } from './characterRig';

type V3 = [number, number, number];

/**
 * Joint positions measured on the model, in the GLB's own units (model faces +Z, +X is the character's left,
 * the left side is mirrored to get the right). `height` is the target height in game units.
 */
export interface ModelLandmarks {
  height: number;
  sole: number; top: number;
  hip: V3; knee: V3; ankle: V3; toe: V3;
  waist: V3; neck: V3;
  shoulder: V3; elbow: V3; wrist: V3; palm: V3; fingertip: V3;
  /** vertices with |x| beyond this and above `armOnlyBelowY` belong to the arms only */
  armOnlyX: number; armOnlyBelowY: number;
  /** box (min, max corners) of vertices that move with the hips only: the satchel */
  hipsOnly: [V3, V3];
}

export const EXPLORER_LANDMARKS: ModelLandmarks = {
  height: 1.74,
  sole: -0.952, top: 0.952,
  hip: [0.12, -0.25, 0.0], knee: [0.165, -0.58, 0.0], ankle: [0.2, -0.85, 0.0], toe: [0.24, -0.93, 0.2],
  waist: [0, -0.06, 0.02], neck: [0, 0.43, 0.0],
  shoulder: [0.16, 0.27, 0.0], elbow: [0.3, 0.02, 0.0], wrist: [0.4, -0.15, 0.02], palm: [0.445, -0.23, 0.04], fingertip: [0.48, -0.31, 0.05],
  armOnlyX: 0.31, armOnlyBelowY: -0.45,
  hipsOnly: [[-0.35, -0.31, -0.12], [-0.19, -0.02, 0.22]],
};

let explorer: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;

/** Loads the explorer GLB once (boot). If it fails, the procedural body stays. */
export async function loadExplorerModel(): Promise<boolean> {
  try {
    const g = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/personagem/explorador.glb`);
    let mesh: THREE.Mesh | null = null;
    g.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    if (!mesh) return false;
    const m = mesh as THREE.Mesh;
    m.updateWorldMatrix(true, false);
    const geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const material = m.material as THREE.MeshStandardMaterial;
    material.roughness = 0.8;
    material.metalness = 0;
    if (material.map) material.map.anisotropy = 4;
    addRim(material); // same sun-tinted rim light as the other characters
    explorer = { geometry, material };
    return true;
  } catch (e) {
    console.warn('[personagem] modelo do explorador não carregou; usando o procedural', e);
    return false;
  }
}

export const hasExplorerModel = () => explorer !== null;

/** Replaces the rig's procedural body with the imported explorer model (no-op if it didn't load). */
export function useExplorerModel(rig: CharacterRig): boolean {
  if (!explorer) return false;
  skinToRig(rig, explorer.geometry, explorer.material, EXPLORER_LANDMARKS);
  return true;
}

interface Seg { bone: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; r: number; arm?: number }

/** Joint positions in rig space (metres, soles on y = 0, facing +Z); `[left, right]` pairs, left = +X. */
export interface RigPoints {
  hip: [THREE.Vector3, THREE.Vector3]; knee: [THREE.Vector3, THREE.Vector3]; ankle: [THREE.Vector3, THREE.Vector3];
  shoulder: [THREE.Vector3, THREE.Vector3]; elbow: [THREE.Vector3, THREE.Vector3]; palm: [THREE.Vector3, THREE.Vector3];
  waist: THREE.Vector3; neck: THREE.Vector3;
}

/**
 * Moves the rig's joints onto a model's joints and leaves the rig in that model's bind pose (rest pose with the arms
 * opened to the model's A-pose angle), with the root at the origin. Call the returned function to go back to the
 * rig's own rest pose and the root's previous transform.
 */
export function fitRigToPoints(rig: CharacterRig, pts: RigPoints): () => void {
  // leg lengths for the ground-contact solver (left leg)
  rig.legs.thigh = pts.hip[0].distanceTo(pts.knee[0]);
  rig.legs.shin = pts.knee[0].distanceTo(pts.ankle[0]);
  rig.legs.ankleH = pts.ankle[0].y;

  const saved = { p: rig.root.position.clone(), q: rig.root.quaternion.clone(), s: rig.root.scale.clone() };
  rig.root.position.set(0, 0, 0); rig.root.quaternion.identity(); rig.root.scale.setScalar(1);
  const joints = [rig.body, rig.hips, rig.spine, rig.head, rig.legL, rig.legR, rig.kneeL, rig.kneeR, rig.footL, rig.footR,
    rig.shoulderL, rig.shoulderR, rig.elbowL, rig.elbowR, rig.handL, rig.handR];
  for (const j of joints) j.rotation.set(0, 0, 0);
  rig.spine.scale.set(1, 1, 1);
  rig.head.scale.set(1, 1, 1);
  const LEG_TOP = rig.hips.position.y + rig.legL.position.y; // hip joint height above `body`
  rig.body.position.y = pts.hip[0].y - LEG_TOP;
  // arm angle from hanging straight down (A-pose)
  const aPose = (i: number) => Math.atan2(Math.abs(pts.elbow[i].x - pts.shoulder[i].x), pts.shoulder[i].y - pts.elbow[i].y);
  rig.shoulderL.rotation.z = aPose(0); rig.shoulderR.rotation.z = -aPose(1);

  /** move `j` (in its parent's frame) so it sits on the point `w` (rig space) */
  const place = (j: THREE.Object3D, w: THREE.Vector3) => {
    rig.root.updateMatrixWorld(true);
    j.position.copy(j.parent!.worldToLocal(w.clone()));
  };
  place(rig.spine, pts.waist);
  for (const i of [0, 1]) {
    const leg = i === 0 ? rig.legL : rig.legR, knee = i === 0 ? rig.kneeL : rig.kneeR, foot = i === 0 ? rig.footL : rig.footR;
    const sh = i === 0 ? rig.shoulderL : rig.shoulderR, el = i === 0 ? rig.elbowL : rig.elbowR, hand = i === 0 ? rig.handL : rig.handR;
    // keep the hip height (LEG_TOP is shared with the solver), only spread the hips sideways
    const h = pts.hip[i].clone(); h.y = rig.body.position.y + LEG_TOP;
    place(leg, h); place(knee, pts.knee[i]); place(foot, pts.ankle[i]);
    place(sh, pts.shoulder[i]); place(el, pts.elbow[i]); place(hand, pts.palm[i]);
  }
  place(rig.head, pts.neck);
  rig.root.updateMatrixWorld(true);

  return () => {
    rig.shoulderL.rotation.z = 0.12; rig.shoulderR.rotation.z = -0.12;
    rig.root.position.copy(saved.p); rig.root.quaternion.copy(saved.q); rig.root.scale.copy(saved.s);
    rig.root.updateMatrixWorld(true);
  };
}

export function skinToRig(rig: CharacterRig, srcGeo: THREE.BufferGeometry, material: THREE.Material, L: ModelLandmarks) {
  const s = L.height / (L.top - L.sole);
  // model units → rig space (soles on y = 0)
  const P = (p: V3, side = 1) => new THREE.Vector3(p[0] * side * s, (p[1] - L.sole) * s, p[2] * s);
  const pair = (p: V3): [THREE.Vector3, THREE.Vector3] => [P(p, 1), P(p, -1)];

  // ---------- 1–2. joints on the model, rig in the model's bind pose ----------
  const hipL = P(L.hip);
  const restore = fitRigToPoints(rig, {
    hip: pair(L.hip), knee: pair(L.knee), ankle: pair(L.ankle), shoulder: pair(L.shoulder), elbow: pair(L.elbow), palm: pair(L.palm),
    waist: P(L.waist), neck: P(L.neck),
  });

  // ---------- 3. bone segments (rig space, bind pose) and skin weights ----------
  const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const segs: Seg[] = [
    { bone: rig.hips, a: new THREE.Vector3(0, hipL.y - 0.02, 0), b: wp(rig.spine), r: 0.15 },
    { bone: rig.spine, a: wp(rig.spine), b: wp(rig.head), r: 0.2 },
    { bone: rig.head, a: wp(rig.head).add(new THREE.Vector3(0, 0.08, 0)), b: P([0, L.top - 0.12, 0]), r: 0.26 },
  ];
  for (const side of [1, -1]) {
    const leg = side > 0 ? rig.legL : rig.legR, knee = side > 0 ? rig.kneeL : rig.kneeR, foot = side > 0 ? rig.footL : rig.footR;
    const sh = side > 0 ? rig.shoulderL : rig.shoulderR, el = side > 0 ? rig.elbowL : rig.elbowR;
    segs.push(
      { bone: leg, a: wp(leg), b: wp(knee), r: 0.085 },
      { bone: knee, a: wp(knee), b: wp(foot), r: 0.07 },
      { bone: foot, a: wp(foot), b: P(L.toe, side), r: 0.06 },
      { bone: sh, a: wp(sh), b: wp(el), r: 0.055, arm: side },
      { bone: el, a: wp(el), b: P(L.fingertip, side), r: 0.06, arm: side },
    );
  }
  const bones = [...new Set(segs.map((g) => g.bone))];
  const boneIndex = new Map(bones.map((b, i) => [b, i]));

  const geo = srcGeo.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  // model units → rig space
  geo.applyMatrix4(new THREE.Matrix4().makeTranslation(0, -L.sole, 0).premultiply(new THREE.Matrix4().makeScale(s, s, s)));
  const n = pos.count;
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), cp = new THREE.Vector3();
  const score = new Float32Array(segs.length);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    // out past the torso at arm height (the A-pose hands hang beside the hips): arm bones only
    const mx = v.x / s, my = v.y / s + L.sole, mz = v.z / s;
    const armOnly = Math.abs(mx) > L.armOnlyX && my > L.armOnlyBelowY ? Math.sign(mx) : 0;
    // the satchel hangs right next to the hand: it rides on the hips only
    const [b0, b1] = L.hipsOnly;
    const hipsOnly = !armOnly && mx >= b0[0] && mx <= b1[0] && my >= b0[1] && my <= b1[1] && mz >= b0[2] && mz <= b1[2];
    for (let k = 0; k < segs.length; k++) {
      const g = segs[k];
      if ((armOnly && g.arm !== armOnly) || (hipsOnly && g.bone !== rig.hips)) { score[k] = 0; continue; }
      ab.subVectors(g.b, g.a);
      const t = THREE.MathUtils.clamp(cp.subVectors(v, g.a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
      cp.copy(g.a).addScaledVector(ab, t);
      const d = v.distanceTo(cp) / g.r;
      score[k] = 1 / Math.pow(d * d + 0.02, 4);
    }
    // per bone (a bone can own two segments), best four
    const perBone = new Map<number, number>();
    for (let k = 0; k < segs.length; k++) {
      const b = boneIndex.get(segs[k].bone)!;
      perBone.set(b, Math.max(perBone.get(b) ?? 0, score[k]));
    }
    const top = [...perBone].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((acc, [, w]) => acc + w, 0);
    top.forEach(([b, w], k) => { skinIndex[i * 4 + k] = b; skinWeight[i * 4 + k] = w / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  // ---------- 4. skinned mesh bound to the rig's joint groups ----------
  for (const m of rig.procedural) m.parent?.remove(m);
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = 'explorador';
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = false; // bounds move with the bones; it's a single character
  rig.root.add(mesh);
  rig.root.updateMatrixWorld(true);
  // Skeleton only reads matrixWorld from its bones, so the rig's plain groups work as bones
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);
  mesh.bind(skeleton, mesh.matrixWorld);
  rig.skinned = mesh;

  // back to the rig's own rest pose (arms down) and the caller's transform
  restore();
  return mesh;
}
