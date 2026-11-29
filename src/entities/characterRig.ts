// Procedural stylized character (built from shaped primitives) with a procedural animation rig.
// The explorer follows the cover art: big expressive eyes, voluminous spiky brown hair, cream short-sleeve tunic
// with terracotta bands that falls below a doubled rope belt, leather satchel, rolled olive trousers, strap sandals.
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { facet, mergeStaticChildren } from '../render/geo';
import { lightUniforms } from '../render/materials';

export interface CharacterLook {
  skin: number; tunic: number; stripe: number; pants: number; cuff: number; sandal: number;
  hair: number; hairLight?: number; rope: number; bag: number; hairStyle: 'spiky' | 'bun' | 'pigtails'; scale: number; bagSide?: boolean;
}
export const EXPLORER: CharacterLook = {
  skin: 0xeab08a, tunic: 0xf1e6d0, stripe: 0xc8573e, pants: 0x6f8a3e, cuff: 0x7f9a4a, sandal: 0x7a4626,
  hair: 0x6e3c22, hairLight: 0x9a5a34, rope: 0xe9d5a6, bag: 0x7e4a2a, hairStyle: 'spiky', scale: 1, bagSide: true,
};
export const ELDER: CharacterLook = {
  skin: 0xd99a72, tunic: 0x7fb0c4, stripe: 0xf6b08f, pants: 0x8a7a9c, cuff: 0x9a8aac, sandal: 0x6a4028,
  hair: 0xe8e4ee, rope: 0xf2665a, bag: 0xa0703c, hairStyle: 'bun', scale: 0.95,
};

export const MANUELLA_LOOK: CharacterLook = {
  skin: 0xf0bd96, tunic: 0xf4a6b8, stripe: 0xf2665a, pants: 0xa894c1, cuff: 0xb8a6d0, sandal: 0x8a5634,
  hair: 0x4a2a1c, hairLight: 0x6e3c22, rope: 0xfbe3c4, bag: 0x9a6238, hairStyle: 'pigtails', scale: 0.72,
};

export type ActionKind = 'none' | 'attack' | 'gather' | 'roll' | 'hurt' | 'interact' | 'block' | 'drink' | 'wave' | 'fish' | 'aim' | 'whistle';
export interface AnimInput {
  speed: number; grounded: boolean; swimming: boolean; crouch: boolean; vy: number;
  action: ActionKind; actionT: number; combo: number; sitting?: boolean; riding?: boolean;
}

/** Soft rim light tinted by the sun/moon colour: characters read clearly against the scenery. */
export function addRim(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSunCol = lightUniforms.uSunCol;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunCol;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 Vd = normalize(vViewPosition);
  float rim = pow(1.0 - clamp(dot(normal, Vd), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += (uSunCol * 0.55 + vec3(0.18, 0.16, 0.26)) * rim * 0.42 * (0.35 + diffuseColor.rgb);
}`);
  };
  m.customProgramCacheKey = () => 'char-rim';
  return m;
}
/** Smooth-shaded by default: the reference is a soft stylized render, not low-poly facets. */
const mat = (color: number, flat = false, rough = 0.85) =>
  addRim(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: flat }));

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], parent?: THREE.Object3D) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.castShadow = true;
  o.receiveShadow = true;
  parent?.add(o);
  return o;
}
/** Vertical capsule centred at the origin; `len` is the straight part. */
const capsule = (r: number, len: number, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
/** Revolved silhouette (tunic, trousers): profile points are [radius, y]. */
const lathe = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// leg segment lengths (hip → knee → ankle) shared by the model and the ground-contact solver
const THIGH = 0.34, SHIN = 0.33, ANKLE_H = 0.085;
/** hip joint height above `body` (hips.y 0.19 + leg offset -0.05) */
const LEG_TOP = 0.14;

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly hips = new THREE.Group();
  readonly spine = new THREE.Group();
  readonly head = new THREE.Group();
  readonly headMeshes: THREE.Object3D[] = [];
  readonly shoulderL = new THREE.Group(); readonly shoulderR = new THREE.Group();
  readonly elbowL = new THREE.Group(); readonly elbowR = new THREE.Group();
  readonly legL = new THREE.Group(); readonly legR = new THREE.Group();
  readonly kneeL = new THREE.Group(); readonly kneeR = new THREE.Group();
  readonly footL = new THREE.Group(); readonly footR = new THREE.Group();
  readonly handR = new THREE.Group();
  readonly handL = new THREE.Group();
  private bag: THREE.Group | null = null;
  /** leg segment lengths used by the ground-contact solver (an imported model sets its own) */
  readonly legs = { thigh: THIGH, shin: SHIN, ankleH: ANKLE_H };
  /** the meshes built by the constructor (removed when an imported model replaces them) */
  readonly procedural: THREE.Object3D[] = [];
  /** set when an imported skinned model replaces the procedural body (see skinnedModel.ts) */
  skinned: THREE.SkinnedMesh | null = null;
  private phase = 0;
  private time = 0;
  private sm = { lean: 0, crouch: 0, swim: 0, air: 0, blink: 0, run: 0, move: 0, bodyY: 0.55, land: 0 };
  private eyes: THREE.Object3D[] = [];
  private blinkTimer = 2;
  private wasAir = false;

  constructor(look: CharacterLook = EXPLORER) {
    const M = {
      skin: mat(look.skin, false, 0.6), tunic: mat(look.tunic, false, 0.9), stripe: mat(look.stripe, false, 0.85),
      pants: mat(look.pants, false, 0.9), cuff: mat(look.cuff, false, 0.9), sandal: mat(look.sandal, false, 0.7),
      sandalDark: mat(0x5a3218, false, 0.7), hair: mat(look.hair, true, 0.75), hairLight: mat(look.hairLight ?? look.hair, true, 0.7),
      rope: mat(look.rope, false, 0.95), bag: mat(look.bag, false, 0.6), bagFlap: mat(0x6a3c20, false, 0.55),
      brass: mat(0xd8a84a, false, 0.35), sclera: new THREE.MeshStandardMaterial({ color: 0xfbf7f2, roughness: 0.3 }),
      iris: new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 0.25 }), pupil: new THREE.MeshBasicMaterial({ color: 0x1a0c06 }),
      white: new THREE.MeshBasicMaterial({ color: 0xffffff }), brow: mat(0x4a2614), mouth: mat(0x8a3a2a), lace: mat(0x8a5a3a),
      blush: new THREE.MeshStandardMaterial({ color: 0xf08a78, roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false }),
    };
    this.root.add(this.body);
    this.body.position.y = 0.55;
    this.body.add(this.hips);
    this.hips.position.y = 0.19; // hips 0.74 above the soles

    // ---------- trousers (olive, a little baggy) ----------
    mesh(lathe([[0.0, -0.1], [0.15, -0.1], [0.185, -0.03], [0.19, 0.06], [0.0, 0.06]], 16), M.pants, [0, -0.02, 0], this.hips).scale.z = 0.85;
    const buildLeg = (side: number, leg: THREE.Group, knee: THREE.Group, foot: THREE.Group) => {
      leg.position.set(0.092 * side, -0.05, 0);
      this.hips.add(leg);
      mesh(lathe([[0.0, -THIGH], [0.08, -THIGH], [0.088, -THIGH * 0.55], [0.095, -0.06], [0.085, 0.02], [0.0, 0.02]], 12), M.pants, [0, 0, 0], leg);
      knee.position.y = -THIGH;
      leg.add(knee);
      // trousers continue past the knee and are rolled up at mid-calf
      mesh(lathe([[0.0, -0.13], [0.072, -0.13], [0.08, -0.05], [0.085, 0.02], [0.0, 0.02]], 12), M.pants, [0, 0, 0], knee);
      const cuff = mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 16), M.cuff, [0, -0.125, 0], knee);
      cuff.rotation.x = Math.PI / 2;
      // calf (bare skin) tapering to the ankle
      mesh(lathe([[0.0, -SHIN], [0.038, -SHIN], [0.046, -SHIN * 0.62], [0.052, -0.16], [0.05, -0.08], [0.0, -0.08]], 12), M.skin, [0, 0, 0], knee);
      foot.position.y = -SHIN;
      knee.add(foot);
      // foot + sandal (sole, toe strap, cross straps, ankle strap)
      const f = mesh(capsule(0.042, 0.1, 8), M.skin, [0, -0.035, 0.045], foot);
      f.rotation.x = Math.PI / 2; f.scale.set(1.05, 1, 0.75);
      const sole = mesh(new THREE.BoxGeometry(0.105, 0.026, 0.215, 1, 1, 1), M.sandal, [0, -0.064, 0.042], foot);
      sole.geometry.translate(0, 0, 0);
      mesh(new THREE.BoxGeometry(0.11, 0.012, 0.205), M.sandalDark, [0, -0.08, 0.042], foot);
      const toe = mesh(new THREE.TorusGeometry(0.044, 0.011, 5, 12, Math.PI), M.sandal, [0, -0.045, 0.1], foot);
      toe.rotation.set(0, 0, 0); toe.scale.set(1.05, 0.85, 1);
      for (const s of [-1, 1]) {
        const x = mesh(new THREE.BoxGeometry(0.014, 0.012, 0.11), M.sandal, [0, -0.012, 0.03], foot);
        x.rotation.set(0.35, 0.6 * s, 0);
      }
      const ankle = mesh(new THREE.TorusGeometry(0.046, 0.011, 5, 14), M.sandal, [0, 0.0, -0.005], foot);
      ankle.rotation.x = Math.PI / 2;
    };
    buildLeg(1, this.legL, this.kneeL, this.footL);
    buildLeg(-1, this.legR, this.kneeR, this.footR);

    // ---------- tunic: cream, short sleeves, hem below the belt ----------
    this.spine.position.y = 0.04;
    this.hips.add(this.spine);
    const tunic = mesh(lathe([
      [0.0, -0.2], [0.235, -0.2], [0.225, -0.12], [0.2, -0.02], [0.19, 0.08], [0.205, 0.22], [0.21, 0.32], [0.19, 0.4], [0.13, 0.46], [0.07, 0.49], [0.0, 0.49],
    ], 20), M.tunic, [0, 0, 0], this.spine);
    tunic.scale.z = 0.82;
    // terracotta bands at the hem
    for (const [y, r] of [[-0.185, 0.237], [-0.15, 0.232]] as [number, number][]) {
      const band = mesh(new THREE.TorusGeometry(r, 0.011, 5, 28), M.stripe, [0, y, 0], this.spine);
      band.rotation.x = Math.PI / 2; band.scale.y = 0.82;
    }
    // V-neck with laces
    const neckV = mesh(new THREE.ConeGeometry(0.05, 0.13, 3), M.skin, [0, 0.415, 0.158], this.spine);
    neckV.rotation.set(-0.22, 0, Math.PI); neckV.scale.set(1, 1, 0.25);
    for (const y of [0.405, 0.375]) {
      for (const s of [-1, 1]) {
        const l = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 4), M.lace, [0, y, 0.165], this.spine);
        l.rotation.z = 1.2 * s;
      }
    }
    // doubled rope belt with a knot and two hanging tails
    for (const [y, r] of [[0.07, 0.198], [0.105, 0.2]] as [number, number][]) {
      const b = mesh(new THREE.TorusGeometry(r, 0.02, 6, 26), M.rope, [0, y, 0], this.spine);
      b.rotation.x = Math.PI / 2; b.scale.y = 0.84;
    }
    mesh(new THREE.SphereGeometry(0.035, 10, 8), M.rope, [0.07, 0.085, 0.165], this.spine);
    for (const [x, len, rz] of [[0.075, 0.2, 0.12], [0.05, 0.16, -0.12]] as [number, number, number][]) {
      const t = mesh(capsule(0.013, len, 6), M.rope, [x, 0.085 - len / 2 - 0.02, 0.172], this.spine);
      t.rotation.z = rz;
    }
    if (look.bagSide) {
      // leather strap from the right shoulder across the chest to the satchel on the left hip
      // front and back runs of the strap: right shoulder → left hip
      const from = new THREE.Vector3(-0.15, 0.43, 0), to = new THREE.Vector3(0.2, 0.02, 0);
      for (const z of [0.168, -0.168]) {
        const a = from.clone().setZ(z * 0.85), b = to.clone().setZ(z * 1.12);
        const len = a.distanceTo(b);
        const st = mesh(new THREE.BoxGeometry(0.034, len, 0.012), M.bag, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], this.spine);
        st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      }
      // over the shoulder
      const top = mesh(new THREE.TorusGeometry(0.15, 0.012, 5, 14, Math.PI), M.bag, [-0.15, 0.43, 0], this.spine);
      top.rotation.set(0, Math.PI / 2, 0); top.scale.set(1.1, 0.35, 1);
      const bag = new THREE.Group();
      bag.position.set(0.215, -0.02, 0.08);
      bag.rotation.set(0, 0.55, 0);
      this.spine.add(bag);
      this.bag = bag;
      const body = mesh(new THREE.BoxGeometry(0.075, 0.17, 0.2, 1, 2, 2), M.bag, [0, 0, 0], bag);
      body.scale.set(1, 1, 1);
      const flap = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.205, 12, 1, false, 0, Math.PI), M.bagFlap, [0.012, 0.05, 0], bag);
      flap.rotation.set(Math.PI / 2, 0, -Math.PI / 2); flap.scale.set(1, 1, 0.55);
      mesh(new THREE.BoxGeometry(0.012, 0.035, 0.032), M.brass, [0.046, 0.0, 0], bag);
    }
    // neck
    mesh(capsule(0.052, 0.05, 10), M.skin, [0, 0.5, 0], this.spine);

    // ---------- arms: short puffed sleeves with a band, chunky forearms, mitten hands with a thumb ----------
    const buildArm = (side: number, sh: THREE.Group, el: THREE.Group, hand: THREE.Group) => {
      sh.position.set(0.2 * side, 0.405, 0);
      sh.rotation.z = 0.12 * side;
      this.spine.add(sh);
      mesh(new THREE.SphereGeometry(0.085, 14, 10), M.tunic, [0, -0.015, 0], sh).scale.set(1, 0.9, 1);
      mesh(lathe([[0.0, -0.16], [0.088, -0.16], [0.084, -0.06], [0.075, 0.0], [0.0, 0.0]], 14), M.tunic, [0, 0, 0], sh);
      const band = mesh(new THREE.TorusGeometry(0.086, 0.012, 5, 18), M.stripe, [0, -0.15, 0], sh);
      band.rotation.x = Math.PI / 2;
      mesh(capsule(0.047, 0.12, 10), M.skin, [0, -0.17, 0], sh);
      el.position.y = -0.255;
      sh.add(el);
      mesh(capsule(0.044, 0.12, 10), M.skin, [0, -0.09, 0], el);
      const palm = mesh(new THREE.SphereGeometry(0.056, 12, 10), M.skin, [0, -0.215, 0.006], el);
      palm.scale.set(0.82, 1.1, 0.68);
      const thumb = mesh(capsule(0.017, 0.035, 6), M.skin, [-0.035 * side, -0.2, 0.03], el);
      thumb.rotation.set(0.3, 0, 0.6 * side);
      hand.position.set(0, -0.23, 0.02);
      el.add(hand);
    };
    buildArm(1, this.shoulderL, this.elbowL, this.handL);
    buildArm(-1, this.shoulderR, this.elbowR, this.handR);

    // ---------- head: big round face, large eyes ----------
    this.head.position.y = 0.52;
    this.spine.add(this.head);
    const hd = mesh(new THREE.SphereGeometry(0.205, 28, 22), M.skin, [0, 0.17, 0.005], this.head);
    hd.scale.set(1, 1.02, 0.97);
    this.headMeshes.push(hd);
    // soft jaw/cheeks
    const jaw = mesh(new THREE.SphereGeometry(0.16, 20, 14), M.skin, [0, 0.1, 0.045], this.head);
    jaw.scale.set(1, 0.8, 0.9);
    this.headMeshes.push(jaw);
    for (const s of [1, -1]) {
      const ear = mesh(new THREE.SphereGeometry(0.045, 10, 8), M.skin, [0.198 * s, 0.15, -0.01], this.head);
      ear.scale.set(0.55, 1, 0.8);
      this.headMeshes.push(ear);
      // eye: sclera + big brown iris + pupil + two highlights (grouped so it can blink)
      const eye = new THREE.Group();
      eye.position.set(0.08 * s, 0.16, 0.166);
      eye.rotation.y = 0.2 * s;
      this.head.add(eye);
      const sc = mesh(new THREE.SphereGeometry(0.056, 16, 12), M.sclera, [0, 0, 0], eye); sc.scale.set(0.8, 1.1, 0.42); sc.castShadow = false;
      const ir = mesh(new THREE.SphereGeometry(0.043, 16, 12), M.iris, [0, -0.004, 0.013], eye); ir.scale.set(0.8, 1.02, 0.4); ir.castShadow = false;
      const pu = mesh(new THREE.SphereGeometry(0.021, 10, 8), M.pupil, [0, -0.005, 0.025], eye); pu.scale.set(0.85, 1, 0.3); pu.castShadow = false;
      const h1 = mesh(new THREE.SphereGeometry(0.012, 8, 6), M.white, [0.014 * s, 0.017, 0.031], eye); h1.castShadow = false;
      const h2 = mesh(new THREE.SphereGeometry(0.006, 6, 4), M.white, [-0.014 * s, -0.019, 0.03], eye); h2.castShadow = false;
      this.eyes.push(eye);
      this.headMeshes.push(eye);
      // thick, slightly arched brows
      const brow = mesh(new THREE.TorusGeometry(0.05, 0.0095, 5, 10, Math.PI * 0.55), M.brow, [0.078 * s, 0.205, 0.19], this.head);
      brow.rotation.set(0.1, 0.25 * s, Math.PI / 2 - Math.PI * 0.275 + (s > 0 ? -0.08 : 0.08));
      this.headMeshes.push(brow);
      // a touch of blush
      const bl = mesh(new THREE.CircleGeometry(0.028, 12), M.blush, [0.115 * s, 0.105, 0.172], this.head);
      bl.rotation.y = 0.55 * s; bl.castShadow = false; bl.receiveShadow = false;
      this.headMeshes.push(bl);
    }
    const nose = mesh(new THREE.SphereGeometry(0.022, 10, 8), M.skin, [0, 0.12, 0.205], this.head);
    nose.scale.set(1, 0.85, 0.9);
    this.headMeshes.push(nose);
    const mouth = mesh(new THREE.TorusGeometry(0.036, 0.0075, 5, 12, Math.PI * 0.75), M.mouth, [0, 0.083, 0.192], this.head);
    mouth.rotation.set(-0.3, 0, Math.PI + Math.PI * 0.125);
    this.headMeshes.push(mouth);

    // ---------- hair ----------
    const hairParts: THREE.Object3D[] = [];
    const cap = mesh(new THREE.SphereGeometry(0.236, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), M.hair, [0, 0.19, -0.02], this.head);
    cap.rotation.x = -0.3;
    hairParts.push(cap);
    if (look.hairStyle === 'spiky') {
      // [x, y, z, rotX, rotZ, length, width, light]
      const tufts: [number, number, number, number, number, number, number, number][] = [
        // crown: big locks swept up and back
        [0, 0.4, -0.02, -0.5, 0, 0.27, 0.1, 1], [0.1, 0.39, 0.02, -0.25, -0.6, 0.25, 0.095, 0], [-0.1, 0.39, 0.02, -0.25, 0.6, 0.25, 0.095, 1],
        [0.05, 0.38, -0.11, -0.95, -0.25, 0.26, 0.1, 0], [-0.06, 0.37, -0.11, -1.0, 0.3, 0.26, 0.1, 1],
        [0.16, 0.34, -0.05, -0.55, -1.05, 0.22, 0.09, 1], [-0.16, 0.34, -0.05, -0.55, 1.05, 0.22, 0.09, 0],
        [0.03, 0.41, 0.07, 0.25, -0.3, 0.22, 0.085, 0], [-0.04, 0.41, 0.07, 0.3, 0.35, 0.21, 0.085, 1],
        // back
        [0, 0.28, -0.2, -1.6, 0, 0.2, 0.1, 0], [0.12, 0.25, -0.18, -1.7, -0.55, 0.18, 0.09, 1], [-0.12, 0.25, -0.18, -1.7, 0.55, 0.18, 0.09, 0],
        [0.06, 0.18, -0.21, -2.3, -0.2, 0.15, 0.08, 0], [-0.06, 0.18, -0.21, -2.3, 0.2, 0.15, 0.08, 0],
        // fringe falling over the forehead (pointing forward and down)
        [0.0, 0.31, 0.15, 1.55, 0.08, 0.18, 0.085, 1], [0.075, 0.305, 0.145, 1.6, -0.4, 0.17, 0.08, 0], [-0.08, 0.3, 0.14, 1.65, 0.45, 0.17, 0.08, 1],
        [0.135, 0.28, 0.11, 1.45, -0.85, 0.15, 0.075, 0], [-0.14, 0.28, 0.11, 1.45, 0.9, 0.15, 0.075, 0],
        // sides over the ears
        [0.2, 0.22, 0.03, 0.45, -2.45, 0.16, 0.075, 0], [-0.2, 0.22, 0.03, 0.45, 2.45, 0.16, 0.075, 1],
        [0.2, 0.2, -0.08, -0.25, -2.55, 0.15, 0.075, 1], [-0.2, 0.2, -0.08, -0.25, 2.55, 0.15, 0.075, 0],
      ];
      tufts.forEach(([x, y, z, rx, rz, len, w, light], i) => {
        const g = facet(new THREE.ConeGeometry(w, len, 6, 2), 10 + i, 0.004);
        g.translate(0, len * 0.35, 0);
        const c = mesh(g, light ? M.hairLight : M.hair, [x, y, z], this.head);
        c.rotation.set(rx, i * 0.37, rz);
        c.scale.set(1, 1, 0.7);
        hairParts.push(c);
      });
    } else if (look.hairStyle === 'pigtails') {
      // fringe + two bunches tied with coral ribbons (Manuella)
      for (const [x, rz] of [[0.07, -0.35], [-0.07, 0.35], [0, 0]] as [number, number][]) {
        const f = mesh(facet(new THREE.ConeGeometry(0.075, 0.16, 6, 1), 30, 0.003), M.hair, [x, 0.31, 0.15], this.head);
        f.rotation.set(1.5, 0, rz); f.scale.z = 0.6; hairParts.push(f);
      }
      for (const s of [1, -1]) {
        const tail = mesh(facet(new THREE.IcosahedronGeometry(0.085, 1), 40 + s, 0.006), M.hair, [0.22 * s, 0.13, -0.06], this.head);
        tail.scale.set(0.85, 1.45, 0.85); tail.rotation.z = 0.35 * s; hairParts.push(tail);
        const tip = mesh(facet(new THREE.ConeGeometry(0.06, 0.16, 6), 50 + s, 0.004), M.hairLight ?? M.hair, [0.25 * s, 0.0, -0.06], this.head);
        tip.rotation.set(Math.PI, 0, -0.2 * s); hairParts.push(tip);
        const ribbon = mesh(new THREE.TorusGeometry(0.035, 0.016, 5, 10), M.stripe, [0.2 * s, 0.22, -0.06], this.head);
        ribbon.rotation.set(0, Math.PI / 2, 0.3 * s); hairParts.push(ribbon);
        const bowL = mesh(facet(new THREE.ConeGeometry(0.04, 0.07, 4)), M.stripe, [0.2 * s, 0.22, -0.02], this.head);
        bowL.rotation.set(Math.PI / 2, 0, 0); hairParts.push(bowL);
      }
    } else {
      const bun = mesh(facet(new THREE.IcosahedronGeometry(0.1, 1), 4, 0.008), M.hair, [0, 0.3, -0.17], this.head);
      hairParts.push(bun);
      const band = mesh(new THREE.TorusGeometry(0.075, 0.015, 4, 12), M.stripe, [0, 0.28, -0.13], this.head);
      band.rotation.x = 0.9;
      hairParts.push(band);
    }
    this.headMeshes.push(...hairParts);
    this.root.scale.setScalar(look.scale);
    mergeStaticChildren(this.root);
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.procedural.push(o); });
  }

  /** set by an imported body with its own skeleton (mixamoBody.ts): runs after the procedural pose each frame */
  driver: { update(dt: number, a: AnimInput): void; setHeadVisible(v: boolean): void } | null = null;

  setHeadVisible(v: boolean) {
    this.head.visible = v;
    if (this.driver) { this.driver.setHeadVisible(v); return; }
    // a skinned head can't be hidden with `visible`: collapse its vertices into the neck instead
    if (this.skinned) this.head.scale.setScalar(v ? 1 : 1e-4);
  }

  /** Height of the sole below the hip for a leg pose (thigh angle a, knee bend k). */
  private legDrop(a: number, k: number) { const l = this.legs; return l.thigh * Math.cos(a) + l.shin * Math.cos(a + k) + l.ankleH; }

  animate(dt: number, a: AnimInput) {
    this.time += dt;
    const sm = this.sm;
    const tgtRun = clamp((a.speed - 3.6) / 2.6, 0, 1);
    sm.run = damp(sm.run, tgtRun, 6, dt);
    sm.move = damp(sm.move, smoothstep(0.15, 1.0, a.speed), 9, dt);
    const run = sm.run, moving = sm.move;
    sm.swim = damp(sm.swim, a.swimming ? 1 : 0, 6, dt);
    const inAir = !a.grounded && !a.swimming;
    sm.air = damp(sm.air, inAir ? 1 : 0, 10, dt);
    if (this.wasAir && !inAir && !a.swimming) sm.land = 1;
    this.wasAir = inAir;
    sm.land = Math.max(0, sm.land - dt * 4);
    sm.crouch = damp(sm.crouch, a.crouch ? 1 : 0, 9, dt);
    sm.lean = damp(sm.lean, moving * (0.05 + run * 0.2) + sm.crouch * 0.12, 6, dt);

    // gait phase: one cycle = two steps. Stride length grows with speed so feet don't slide.
    const stride = 1.05 + run * 0.55 - sm.crouch * 0.35;
    this.phase += dt * (a.swimming ? 4 : (a.speed / stride) * Math.PI);
    const p = this.phase;
    const s = Math.sin(p), c = Math.cos(p);

    // blink (eye groups squash vertically)
    this.blinkTimer -= dt;
    if (this.blinkTimer < 0) { this.blinkTimer = 2 + Math.random() * 3; sm.blink = 1; }
    sm.blink = Math.max(0, sm.blink - dt * 8);
    const eyeScale = sm.blink > 0.5 ? 0.12 : 1;
    for (const e of this.eyes) e.scale.y = eyeScale;

    // ---------- legs: thigh swing + knee bend in the swing phase + a soft bend while loaded ----------
    const swing = moving * (0.42 + run * 0.38);
    const legPose = (ph: number) => {
      const ss = Math.sin(ph), cc = Math.cos(ph);
      // thigh: positive = back. Running pulls the knee higher in front.
      const thigh = ss * swing - run * 0.12 * moving;
      // swing phase (leg moving forward) is where cc < 0 → lift the foot by bending the knee
      const lift = Math.max(0, -cc);
      const knee = moving * (0.12 + run * 0.22) // stance flex: never locked straight while walking
        + lift * swing * (1.25 + run * 1.0)
        + Math.max(0, ss) * run * 0.55 * moving; // heel kick behind when running
      // ankle: keep the sole roughly level, toe pushes off behind
      const ankle = -(thigh + knee) * 0.85 + Math.max(0, ss) * swing * 0.5;
      return { thigh, knee, ankle };
    };
    const L = legPose(p), R = legPose(p + Math.PI);
    let legLx = L.thigh, legRx = R.thigh, kneeL = L.knee, kneeR = R.knee;
    let ankL = L.ankle, ankR = R.ankle;
    // crouch: deep squat
    if (sm.crouch > 0.001) {
      const k = sm.crouch;
      legLx = legLx * (1 - k * 0.5) - 0.95 * k; legRx = legRx * (1 - k * 0.5) - 0.95 * k;
      kneeL += 1.55 * k; kneeR += 1.55 * k;
      ankL = ankL * (1 - k) - 0.55 * k; ankR = ankR * (1 - k) - 0.55 * k;
    }

    // upper body
    const breathe = Math.sin(this.time * 2.1) * 0.012;
    let bodyPitch = sm.lean;
    let shLx = s * swing * (0.9 + run * 0.3), shRx = -s * swing * (0.9 + run * 0.3);
    let shLz = 0.1 + run * 0.05, shRz = -0.1 - run * 0.05;
    let elL = -0.2 - moving * 0.35 - run * 0.85 + Math.max(0, -s) * run * 0.3;
    let elR = -0.2 - moving * 0.35 - run * 0.85 + Math.max(0, s) * run * 0.3;
    let spineY = s * 0.1 * moving, spineX = breathe + run * 0.06;
    let hipY = -s * 0.12 * moving, hipZ = c * 0.035 * moving;
    let headX = -sm.lean * 0.55, headY = 0;
    let rollX = 0;
    let bodyYOverride: number | null = null;

    // air
    if (sm.air > 0.01) {
      const up = clamp(a.vy / 6, -1, 1);
      const k = sm.air;
      legLx = legLx * (1 - k) + (-0.75 + up * 0.2) * k;
      legRx = legRx * (1 - k) + 0.3 * k;
      kneeL = kneeL * (1 - k) + 1.2 * k;
      kneeR = kneeR * (1 - k) + 0.55 * k;
      ankL = ankL * (1 - k) + 0.2 * k; ankR = ankR * (1 - k) + 0.3 * k;
      shLz += 0.6 * k; shRz -= 0.6 * k;
      shLx += -0.4 * k; shRx += -0.4 * k;
    }
    // landing squash
    if (sm.land > 0) {
      const k = Math.sin(sm.land * Math.PI) * 0.6;
      kneeL += 0.7 * k; kneeR += 0.7 * k; legLx -= 0.35 * k; legRx -= 0.35 * k; bodyPitch += 0.15 * k;
    }
    // swimming
    if (sm.swim > 0.01) {
      const k = sm.swim;
      const st = this.time * 3.2;
      bodyPitch = bodyPitch * (1 - k) + 1.15 * k;
      bodyYOverride = 0.62;
      legLx = legLx * (1 - k) + Math.sin(st * 2) * 0.35 * k;
      legRx = legRx * (1 - k) - Math.sin(st * 2) * 0.35 * k;
      kneeL = kneeL * (1 - k) + 0.3 * k; kneeR = kneeR * (1 - k) + 0.3 * k;
      ankL *= 1 - k; ankR *= 1 - k;
      const stroke = Math.sin(st);
      shLx = shLx * (1 - k) + (-2.6 + stroke * 0.6) * k; shRx = shRx * (1 - k) + (-2.6 + stroke * 0.6) * k;
      shLz = shLz * (1 - k) + (0.4 + Math.max(0, stroke) * 0.9) * k; shRz = shRz * (1 - k) - (0.4 + Math.max(0, stroke) * 0.9) * k;
      elL = elL * (1 - k) - 0.2 * k; elR = elR * (1 - k) - 0.2 * k;
      headX = headX * (1 - k) - 0.9 * k;
    }
    if (a.sitting) {
      bodyYOverride = 0.22; legLx = -1.5; legRx = -1.5; kneeL = 1.5; kneeR = 1.5; ankL = 0; ankR = 0;
      bodyPitch = -0.05; shLx = -0.3; shRx = -0.3; elL = -0.9; elR = -0.9;
    }

    // actions
    const t = a.actionT;
    switch (a.action) {
      case 'attack':
      case 'gather': {
        const variant = a.action === 'gather' ? 0 : a.combo % 3;
        const wind = smoothstep(0, 0.35, t), strike = smoothstep(0.35, 0.6, t), back = smoothstep(0.7, 1, t);
        if (variant === 0) {
          shRx = -2.7 * wind + 3.4 * strike * (1 - back) + shRx * back;
          elR = -0.6 * wind + 0.5 * strike;
          spineX += -0.1 * wind + 0.35 * strike * (1 - back);
          bodyPitch += 0.15 * strike * (1 - back);
          kneeL += 0.25 * strike * (1 - back); kneeR += 0.25 * strike * (1 - back);
        } else if (variant === 1) {
          shRx = -1.5 * (wind - back * wind);
          shRz = -0.12 - 1.2 * wind + 1.5 * strike * (1 - back);
          spineY += 0.7 * wind - 1.2 * strike * (1 - back);
          hipY += 0.25 * wind - 0.35 * strike * (1 - back);
          elR = -0.4;
        } else {
          shRx = -0.6 * wind - 0.9 * strike * (1 - back);
          elR = -1.6 * wind + 1.5 * strike * (1 - back);
          spineY += 0.4 * wind - 0.5 * strike;
          bodyPitch += 0.12 * strike * (1 - back);
          legLx -= 0.4 * strike * (1 - back); kneeR += 0.3 * strike; kneeL += 0.2 * strike;
        }
        shLx = shLx * 0.5 - 0.4 * wind;
        break;
      }
      case 'roll': {
        rollX = t * Math.PI * 2;
        bodyYOverride = 0.4 + Math.sin(t * Math.PI) * 0.1;
        legLx = -1.3; legRx = -1.3; kneeL = 1.9; kneeR = 1.9; ankL = 0; ankR = 0;
        shLx = -1.2; shRx = -1.2; elL = -1.6; elR = -1.6; headX = 0.6;
        break;
      }
      case 'block': {
        const k = smoothstep(0, 0.3, Math.min(t, 1));
        shRx = shRx * (1 - k) - 1.4 * k; shLx = shLx * (1 - k) - 1.3 * k;
        shRz = shRz * (1 - k) + 0.5 * k; shLz = shLz * (1 - k) - 0.5 * k;
        elR = elR * (1 - k) - 1.3 * k; elL = elL * (1 - k) - 1.3 * k;
        kneeL += 0.35 * k; kneeR += 0.35 * k; legLx -= 0.2 * k; legRx -= 0.2 * k;
        break;
      }
      case 'hurt': {
        const k = Math.sin(t * Math.PI);
        bodyPitch -= 0.35 * k; headX += 0.3 * k; shLz += 0.5 * k; shRz -= 0.5 * k;
        break;
      }
      case 'interact': case 'drink': {
        const k = Math.sin(clamp(t, 0, 1) * Math.PI);
        bodyPitch += 0.45 * k; kneeL += 0.8 * k; kneeR += 0.8 * k; legLx -= 0.45 * k; legRx -= 0.45 * k;
        shRx = -1.0 * k; elR = -0.3; headX += 0.3 * k;
        break;
      }
      case 'wave': {
        shRz = -2.6; shRx = -0.2; elR = -0.4 + Math.sin(this.time * 9) * 0.35;
        break;
      }
      case 'whistle': {
        // two fingers to the lips, chin up, then the hand comes back down
        const k = smoothstep(0, 0.2, t) * (1 - smoothstep(0.8, 1, t));
        shRx = shRx * (1 - k) - 1.4 * k; shRz = shRz * (1 - k) + 1.0 * k;
        elR = elR * (1 - k) - 2.35 * k;
        headX -= 0.2 * k; headY -= 0.4 * k; spineX -= 0.06 * k; spineY -= 0.15 * k;
        break;
      }
      case 'fish': {
        shRx = -0.9; shLx = -0.9; elR = -0.6; elL = -0.6; shLz = -0.2; shRz = 0.2;
        break;
      }
      case 'aim': {
        // archer: bow arm straight at the target, string hand pulled back towards the cheek (t = draw 0..1)
        const k = smoothstep(0, 0.25, t);
        shLx = shLx * (1 - k) - 1.52 * k; shLz = shLz * (1 - k) + 0.12 * k; elL = elL * (1 - k);
        shRx = shRx * (1 - k) - 1.45 * k; shRz = shRz * (1 - k) - 0.55 * k;
        elR = elR * (1 - k) - (0.7 + 1.6 * t) * k;
        spineY += 0.18 * k; headY -= 0.1 * k;
        break;
      }
    }
    // riding: astride the saddle, knees gripping, hands on the reins
    let legZ = 0;
    if (a.riding) {
      bodyYOverride = 0.06 + Math.sin(this.time * (a.speed > 6 ? 11 : 6)) * Math.min(0.05, a.speed * 0.006);
      legLx = -1.0; legRx = -1.0; kneeL = 1.35; kneeR = 1.35; ankL = 0.2; ankR = 0.2; legZ = 0.42;
      bodyPitch = a.speed > 6 ? 0.28 : 0.08;
      if (a.action !== 'aim') { shLx = -0.75; shRx = -0.75; elL = -0.7; elR = -0.7; shLz = 0.1; shRz = -0.1; }
    }

    // ---------- ground contact: the lower foot touches the ground, so bent knees lower the hips ----------
    const dropL = this.legDrop(legLx, kneeL), dropR = this.legDrop(legRx, kneeR);
    const support = Math.max(dropL, dropR);
    // running has a short flight phase: lift a little at mid-stride
    const flight = run * moving * Math.max(0, Math.cos(2 * p)) * 0.035;
    let bodyY = support - LEG_TOP + flight;
    if (sm.air > 0.01) bodyY = bodyY * (1 - sm.air) + (this.legs.thigh + this.legs.shin + this.legs.ankleH - LEG_TOP) * sm.air;
    if (bodyYOverride !== null) bodyY = bodyYOverride;
    sm.bodyY = damp(sm.bodyY, bodyY, 22, dt);

    this.body.position.y = sm.bodyY;
    this.body.rotation.x = bodyPitch + rollX;
    this.hips.rotation.set(0, hipY, hipZ);
    this.legL.rotation.set(legLx, 0, legZ); this.legR.rotation.set(legRx, 0, -legZ);
    this.kneeL.rotation.x = kneeL; this.kneeR.rotation.x = kneeR;
    this.footL.rotation.x = ankL; this.footR.rotation.x = ankR;
    this.shoulderL.rotation.set(shLx, 0, shLz);
    this.shoulderR.rotation.set(shRx, 0, shRz);
    this.elbowL.rotation.x = elL; this.elbowR.rotation.x = elR;
    // the spine counter-rotates the hips so the shoulders stay square to the motion
    this.spine.rotation.set(spineX, spineY - hipY, -hipZ * 0.6);
    this.head.rotation.set(headX, headY - spineY * 0.6, 0);
    this.spine.scale.y = 1 + breathe * 0.5;
    if (this.bag) this.bag.rotation.z = -s * 0.12 * moving - run * 0.1;
    this.driver?.update(dt, a);
  }
  /** smoothed procedural state, read by an imported body to decide how much of the procedural pose to show */
  get state() { return this.sm; }
}
