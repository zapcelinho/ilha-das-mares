// Procedural stylized character (built from shaped primitives) with a procedural animation rig.
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { facet, mergeStaticChildren } from '../render/geo';
import { lightUniforms } from '../render/materials';

export interface CharacterLook {
  skin: number; tunic: number; stripe: number; pants: number; cuff: number; sandal: number;
  hair: number; rope: number; bag: number; hairStyle: 'spiky' | 'bun'; scale: number; bagSide?: boolean;
}
export const EXPLORER: CharacterLook = {
  skin: 0xf0b48a, tunic: 0xeadbbd, stripe: 0xc8644a, pants: 0x7d9a4e, cuff: 0x8daa5c, sandal: 0x7a4a2c,
  hair: 0x7a4630, rope: 0xe8d3a0, bag: 0x8a5634, hairStyle: 'spiky', scale: 1, bagSide: true,
};
export const ELDER: CharacterLook = {
  skin: 0xd99a72, tunic: 0x7fb0c4, stripe: 0xf6b08f, pants: 0x8a7a9c, cuff: 0x9a8aac, sandal: 0x6a4028,
  hair: 0xe8e4ee, rope: 0xf2665a, bag: 0xa0703c, hairStyle: 'bun', scale: 0.95,
};

export type ActionKind = 'none' | 'attack' | 'gather' | 'roll' | 'hurt' | 'interact' | 'block' | 'drink' | 'wave' | 'fish';
export interface AnimInput {
  speed: number; grounded: boolean; swimming: boolean; crouch: boolean; vy: number;
  action: ActionKind; actionT: number; combo: number; sitting?: boolean;
}

/** Soft rim light tinted by the sun/moon colour: characters read clearly against the scenery. */
function addRim(m: THREE.MeshStandardMaterial) {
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
const mat = (color: number, smooth = false, rough = 0.9) =>
  addRim(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: !smooth }));

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], parent?: THREE.Object3D) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.castShadow = true;
  o.receiveShadow = true;
  parent?.add(o);
  return o;
}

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
  readonly handR = new THREE.Group();
  readonly handL = new THREE.Group();
  private phase = 0;
  private time = 0;
  private sm = { lean: 0, crouch: 0, swim: 0, air: 0, blink: 0 };
  private eyes: THREE.Object3D[] = [];
  private blinkTimer = 2;

  constructor(look: CharacterLook = EXPLORER) {
    const M = {
      skin: mat(look.skin, true, 0.75), tunic: mat(look.tunic), stripe: mat(look.stripe), pants: mat(look.pants),
      cuff: mat(look.cuff), sandal: mat(look.sandal), hair: mat(look.hair, false, 0.8), rope: mat(look.rope),
      bag: mat(look.bag), eye: mat(0x3b2418, true, 0.3), white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      brow: mat(0x4a2a1c), mouth: mat(0x9a4a3a, true),
    };
    this.root.add(this.body);
    this.body.position.y = 0.55;
    this.body.add(this.hips);
    this.hips.position.y = 0.19; // hips at 0.74 from feet

    // pelvis
    mesh(facet(new THREE.CylinderGeometry(0.17, 0.165, 0.16, 9)), M.pants, [0, -0.02, 0], this.hips);
    // legs
    const buildLeg = (side: number, leg: THREE.Group, knee: THREE.Group) => {
      leg.position.set(0.09 * side, -0.04, 0);
      this.hips.add(leg);
      mesh(facet(new THREE.CylinderGeometry(0.088, 0.078, 0.36, 8)), M.pants, [0, -0.18, 0], leg);
      knee.position.y = -0.36;
      leg.add(knee);
      mesh(facet(new THREE.CylinderGeometry(0.09, 0.088, 0.075, 8)), M.cuff, [0, -0.02, 0], knee);
      mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.3, 8), M.skin, [0, -0.18, 0], knee);
      const foot = new THREE.Group();
      foot.position.y = -0.34;
      knee.add(foot);
      mesh(new THREE.BoxGeometry(0.085, 0.05, 0.16), M.skin, [0, -0.01, 0.035], foot);
      mesh(facet(new THREE.BoxGeometry(0.11, 0.028, 0.2)), M.sandal, [0, -0.045, 0.035], foot);
      mesh(new THREE.BoxGeometry(0.1, 0.02, 0.03), M.sandal, [0, 0.012, 0.07], foot);
      mesh(new THREE.BoxGeometry(0.1, 0.02, 0.03), M.sandal, [0, 0.012, -0.01], foot);
    };
    buildLeg(1, this.legL, this.kneeL);
    buildLeg(-1, this.legR, this.kneeR);

    // torso
    this.spine.position.y = 0.04;
    this.hips.add(this.spine);
    mesh(facet(new THREE.CylinderGeometry(0.17, 0.215, 0.5, 10)), M.tunic, [0, 0.2, 0], this.spine);
    mesh(new THREE.CylinderGeometry(0.218, 0.22, 0.035, 10), M.stripe, [0, -0.035, 0], this.spine);
    mesh(new THREE.CylinderGeometry(0.205, 0.207, 0.022, 10), M.stripe, [0, 0.0, 0], this.spine);
    // collar notch
    mesh(new THREE.BoxGeometry(0.02, 0.06, 0.01), M.stripe, [0, 0.42, 0.17], this.spine).rotation.x = -0.3;
    // rope belt + knot + tails
    const belt = mesh(new THREE.TorusGeometry(0.205, 0.024, 5, 18), M.rope, [0, 0.06, 0], this.spine);
    belt.rotation.x = Math.PI / 2;
    mesh(facet(new THREE.IcosahedronGeometry(0.04, 0)), M.rope, [0.07, 0.06, 0.2], this.spine);
    mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.18, 5), M.rope, [0.08, -0.04, 0.205], this.spine).rotation.z = 0.15;
    mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.14, 5), M.rope, [0.045, -0.02, 0.208], this.spine).rotation.z = -0.1;
    if (look.bagSide) {
      // strap across the chest + bag at the hip
      const strapGeo = new THREE.TorusGeometry(0.205, 0.016, 4, 24);
      strapGeo.rotateX(Math.PI / 2); strapGeo.scale(1.42, 1, 1.02); strapGeo.rotateZ(0.78);
      mesh(strapGeo, M.bag, [0, 0.21, 0], this.spine);
      const bag = new THREE.Group();
      bag.position.set(-0.23, 0.02, 0.06);
      bag.rotation.y = -0.4;
      this.spine.add(bag);
      mesh(facet(new THREE.BoxGeometry(0.07, 0.15, 0.17)), M.bag, [0, 0, 0], bag);
      mesh(facet(new THREE.BoxGeometry(0.08, 0.07, 0.175)), mat(0x9a6440), [0.004, 0.045, 0], bag);
      mesh(new THREE.BoxGeometry(0.02, 0.03, 0.03), mat(0xd8b060, false, 0.4), [0.04, 0.02, 0], bag);
    }
    // neck
    mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.09, 8), M.skin, [0, 0.47, 0], this.spine);

    // arms
    const buildArm = (side: number, sh: THREE.Group, el: THREE.Group, hand: THREE.Group) => {
      sh.position.set(0.205 * side, 0.4, 0);
      sh.rotation.z = 0.12 * side;
      this.spine.add(sh);
      mesh(facet(new THREE.CylinderGeometry(0.07, 0.065, 0.15, 8)), M.tunic, [0, -0.05, 0], sh);
      mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 8), M.stripe, [0, -0.115, 0], sh);
      mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.2, 8), M.skin, [0, -0.15, 0], sh);
      el.position.y = -0.25;
      sh.add(el);
      mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.2, 8), M.skin, [0, -0.1, 0], el);
      const handMesh = mesh(new THREE.SphereGeometry(0.056, 10, 8), M.skin, [0, -0.225, 0.005], el);
      handMesh.scale.set(0.85, 1.1, 0.7);
      hand.position.set(0, -0.23, 0.02);
      el.add(hand);
    };
    buildArm(1, this.shoulderL, this.elbowL, this.handL);
    buildArm(-1, this.shoulderR, this.elbowR, this.handR);

    // head
    this.head.position.y = 0.5;
    this.spine.add(this.head);
    const hd = mesh(new THREE.SphereGeometry(0.2, 18, 14), M.skin, [0, 0.17, 0.005], this.head);
    hd.scale.set(1, 1.05, 0.98);
    this.headMeshes.push(hd);
    for (const s of [1, -1]) {
      this.headMeshes.push(mesh(new THREE.SphereGeometry(0.045, 8, 6), M.skin, [0.19 * s, 0.15, 0], this.head));
      const eye = mesh(new THREE.SphereGeometry(0.034, 10, 8), M.eye, [0.072 * s, 0.165, 0.178], this.head);
      eye.scale.set(0.85, 1.15, 0.5);
      this.eyes.push(eye);
      this.headMeshes.push(eye);
      const hl = mesh(new THREE.SphereGeometry(0.01, 6, 4), M.white, [0.064 * s, 0.18, 0.194], this.head);
      hl.castShadow = false;
      this.eyes.push(hl);
      this.headMeshes.push(hl);
      const brow = mesh(new THREE.BoxGeometry(0.075, 0.017, 0.02), M.brow, [0.075 * s, 0.232, 0.178], this.head);
      brow.rotation.z = -0.12 * s;
      this.headMeshes.push(brow);
    }
    this.headMeshes.push(mesh(new THREE.SphereGeometry(0.026, 8, 6), M.skin, [0, 0.125, 0.2], this.head));
    const mouth = mesh(new THREE.TorusGeometry(0.034, 0.0075, 4, 10, Math.PI * 0.8), M.mouth, [0, 0.085, 0.188], this.head);
    mouth.rotation.z = Math.PI + Math.PI * 0.1;
    mouth.rotation.x = -0.25;
    this.headMeshes.push(mouth);
    // hair
    const hairParts: THREE.Object3D[] = [];
    const cap = mesh(facet(new THREE.SphereGeometry(0.218, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), 3, 0.012), M.hair, [0, 0.19, -0.015], this.head);
    cap.rotation.x = -0.32;
    hairParts.push(cap);
    if (look.hairStyle === 'spiky') {
      const spikes: [number, number, number, number, number, number][] = [
        // x, y, z, rotX, rotZ, size
        [0, 0.38, -0.02, -0.3, 0, 1.2], [0.1, 0.36, 0.02, -0.1, -0.6, 1], [-0.1, 0.36, 0.0, -0.2, 0.6, 1],
        [0.05, 0.33, 0.12, 0.9, -0.3, 0.9], [-0.06, 0.32, 0.13, 1.0, 0.35, 0.85], [0.0, 0.3, -0.16, -1.3, 0, 1],
        [0.14, 0.3, -0.08, -0.8, -0.9, 0.9], [-0.14, 0.3, -0.08, -0.8, 0.9, 0.9], [0.17, 0.22, 0.05, 0.2, -1.4, 0.8],
        [-0.17, 0.22, 0.05, 0.2, 1.4, 0.8], [0.02, 0.27, 0.17, 1.6, -0.2, 0.75],
      ];
      spikes.forEach(([x, y, z, rx, rz, s], i) => {
        const c = mesh(facet(new THREE.ConeGeometry(0.075 * s, 0.17 * s, 5), 10 + i, 0.006), M.hair, [x, y, z], this.head);
        c.rotation.set(rx, i * 0.7, rz);
        hairParts.push(c);
      });
    } else {
      const bun = mesh(facet(new THREE.IcosahedronGeometry(0.1, 1), 4, 0.008), M.hair, [0, 0.3, -0.17], this.head);
      hairParts.push(bun);
      const band = mesh(new THREE.TorusGeometry(0.075, 0.015, 4, 12), M.stripe, [0, 0.28, -0.13], this.head);
      band.rotation.x = 0.9;
      hairParts.push(band);
    }
    this.headMeshes.push(...hairParts);
    this.root.scale.setScalar(look.scale);
    mergeStaticChildren(this.root, new Set(this.eyes));
  }

  setHeadVisible(v: boolean) { this.head.visible = v; }

  animate(dt: number, a: AnimInput) {
    this.time += dt;
    const sm = this.sm;
    const run = clamp(a.speed / 6, 0, 1);
    const moving = smoothstep(0.15, 0.8, a.speed);
    sm.swim = damp(sm.swim, a.swimming ? 1 : 0, 6, dt);
    sm.air = damp(sm.air, !a.grounded && !a.swimming ? 1 : 0, 10, dt);
    sm.crouch = damp(sm.crouch, a.crouch ? 1 : 0, 10, dt);
    sm.lean = damp(sm.lean, moving * (0.08 + run * 0.18), 6, dt);
    const stepRate = a.swimming ? 1.6 : 1.55 + run * 0.9;
    this.phase += dt * (a.swimming ? 4 : a.speed * 2.15 / Math.max(0.6, 1 + run * 0.15)) * (stepRate / 1.6);
    const p = this.phase;
    const sw = Math.sin(p), cw = Math.cos(p);
    const amp = moving * (0.55 + run * 0.35);

    // blink
    this.blinkTimer -= dt;
    if (this.blinkTimer < 0) { this.blinkTimer = 2 + Math.random() * 3; sm.blink = 1; }
    sm.blink = Math.max(0, sm.blink - dt * 8);
    const eyeScale = sm.blink > 0.5 ? 0.15 : 1;
    for (const e of this.eyes) e.scale.y = (e.scale.x > 0.5 ? 1.15 : 1) * eyeScale;

    // base pose
    const breathe = Math.sin(this.time * 2.1) * 0.012;
    let bodyY = 0.55 + Math.abs(sw) * 0.045 * moving - sm.crouch * 0.18;
    let bodyPitch = sm.lean + sm.crouch * 0.25;
    let legLx = sw * amp, legRx = -sw * amp;
    let kneeL = Math.max(0, -cw) * amp * 1.2 + sm.crouch * 0.9;
    let kneeR = Math.max(0, cw) * amp * 1.2 + sm.crouch * 0.9;
    legLx -= sm.crouch * 0.6; legRx -= sm.crouch * 0.6;
    let shLx = -sw * amp * 0.9, shRx = sw * amp * 0.9;
    let shLz = 0.12, shRz = -0.12;
    let elL = -0.25 - moving * 0.5 - run * 0.4, elR = -0.25 - moving * 0.5 - run * 0.4;
    let spineY = Math.sin(p) * 0.08 * moving, spineX = breathe;
    let headX = -sm.lean * 0.6, headY = 0;
    let rollX = 0;

    // air
    if (sm.air > 0.01) {
      const up = clamp(a.vy / 6, -1, 1);
      legLx = legLx * (1 - sm.air) + (-0.7 + up * 0.2) * sm.air;
      legRx = legRx * (1 - sm.air) + (0.25) * sm.air;
      kneeL = kneeL * (1 - sm.air) + 1.1 * sm.air;
      kneeR = kneeR * (1 - sm.air) + 0.5 * sm.air;
      shLz += 0.6 * sm.air; shRz -= 0.6 * sm.air;
      shLx += -0.4 * sm.air; shRx += -0.4 * sm.air;
    }
    // swimming
    if (sm.swim > 0.01) {
      const s = sm.swim;
      const st = this.time * 3.2;
      bodyPitch = bodyPitch * (1 - s) + 1.15 * s;
      bodyY = bodyY * (1 - s) + 0.62 * s;
      legLx = legLx * (1 - s) + Math.sin(st * 2) * 0.35 * s;
      legRx = legRx * (1 - s) - Math.sin(st * 2) * 0.35 * s;
      kneeL = kneeL * (1 - s) + 0.3 * s; kneeR = kneeR * (1 - s) + 0.3 * s;
      const stroke = Math.sin(st);
      shLx = shLx * (1 - s) + (-2.6 + stroke * 0.6) * s; shRx = shRx * (1 - s) + (-2.6 + stroke * 0.6) * s;
      shLz = shLz * (1 - s) + (0.4 + Math.max(0, stroke) * 0.9) * s; shRz = shRz * (1 - s) - (0.4 + Math.max(0, stroke) * 0.9) * s;
      elL = elL * (1 - s) - 0.2 * s; elR = elR * (1 - s) - 0.2 * s;
      headX = headX * (1 - s) - 0.9 * s;
    }
    if (a.sitting) {
      bodyY = 0.22; legLx = -1.5; legRx = -1.5; kneeL = 1.5; kneeR = 1.5; bodyPitch = -0.05; shLx = -0.3; shRx = -0.3; elL = -0.9; elR = -0.9;
    }

    // actions
    const t = a.actionT;
    switch (a.action) {
      case 'attack':
      case 'gather': {
        const variant = a.action === 'gather' ? 0 : a.combo % 3;
        const wind = smoothstep(0, 0.35, t), strike = smoothstep(0.35, 0.6, t), back = smoothstep(0.7, 1, t);
        if (variant === 0) {
          // overhead chop
          shRx = -2.7 * wind + 3.4 * strike * (1 - back) + shRx * back;
          elR = -0.6 * wind + 0.5 * strike;
          spineX += -0.1 * wind + 0.35 * strike * (1 - back);
          bodyPitch += 0.15 * strike * (1 - back);
        } else if (variant === 1) {
          // horizontal sweep
          shRx = -1.5 * (wind - back * wind);
          shRz = -0.12 - 1.2 * wind + 1.5 * strike * (1 - back);
          spineY += 0.7 * wind - 1.2 * strike * (1 - back);
          elR = -0.4;
        } else {
          // thrust
          shRx = -0.6 * wind - 0.9 * strike * (1 - back);
          elR = -1.6 * wind + 1.5 * strike * (1 - back);
          spineY += 0.4 * wind - 0.5 * strike;
          bodyPitch += 0.12 * strike * (1 - back);
          legLx -= 0.4 * strike * (1 - back); kneeR += 0.3 * strike;
        }
        shLx = shLx * 0.5 - 0.4 * wind;
        break;
      }
      case 'roll': {
        rollX = t * Math.PI * 2;
        bodyY = 0.4 + Math.sin(t * Math.PI) * 0.1;
        legLx = -1.3; legRx = -1.3; kneeL = 1.9; kneeR = 1.9;
        shLx = -1.2; shRx = -1.2; elL = -1.6; elR = -1.6; headX = 0.6;
        break;
      }
      case 'block': {
        const k = smoothstep(0, 0.3, Math.min(t, 1));
        shRx = shRx * (1 - k) - 1.4 * k; shLx = shLx * (1 - k) - 1.3 * k;
        shRz = shRz * (1 - k) + 0.5 * k; shLz = shLz * (1 - k) - 0.5 * k;
        elR = elR * (1 - k) - 1.3 * k; elL = elL * (1 - k) - 1.3 * k;
        bodyY -= 0.06 * k; kneeL += 0.3 * k; kneeR += 0.3 * k;
        break;
      }
      case 'hurt': {
        const k = Math.sin(t * Math.PI);
        bodyPitch -= 0.35 * k; headX += 0.3 * k; shLz += 0.5 * k; shRz -= 0.5 * k;
        break;
      }
      case 'interact': case 'drink': {
        const k = Math.sin(clamp(t, 0, 1) * Math.PI);
        bodyPitch += 0.45 * k; kneeL += 0.6 * k; kneeR += 0.6 * k; legLx -= 0.3 * k; legRx -= 0.3 * k;
        shRx = -1.0 * k; elR = -0.3; headX += 0.3 * k;
        break;
      }
      case 'wave': {
        shRz = -2.6; shRx = -0.2; elR = -0.4 + Math.sin(this.time * 9) * 0.35;
        break;
      }
      case 'fish': {
        shRx = -0.9; shLx = -0.9; elR = -0.6; elL = -0.6; shLz = -0.2; shRz = 0.2;
        break;
      }
    }

    this.body.position.y = bodyY;
    this.body.rotation.x = bodyPitch + rollX;
    this.legL.rotation.x = legLx; this.legR.rotation.x = legRx;
    this.kneeL.rotation.x = kneeL; this.kneeR.rotation.x = kneeR;
    this.shoulderL.rotation.set(shLx, 0, shLz);
    this.shoulderR.rotation.set(shRx, 0, shRz);
    this.elbowL.rotation.x = elL; this.elbowR.rotation.x = elR;
    this.spine.rotation.set(spineX, spineY, 0);
    this.head.rotation.set(headX, headY - spineY * 0.6, 0);
    this.spine.scale.y = 1 + breathe * 0.5;
  }
}
