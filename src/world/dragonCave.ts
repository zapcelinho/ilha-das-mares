// The dragon's cave: a hollow rock hill west of the woods. The terrain only gives it a flat floor; the hill is two
// faceted shells built here on the same grid (an outer one seen from outside, an inner one seen from inside),
// stitched together around the mouth so the entrance looks like a short tunnel through thick rock.
//
// Colliders: a ring of tall boxes in the rock (walls for the player, the dragon and the camera) with a gap at the
// mouth, plus a "ceiling" circle that keeps the camera under the dome. Inside, the sun and sky light are dimmed
// (Environment.indoor) so the torch matters, and a warm glow comes from the dragon's hoard at the back.
import * as THREE from 'three';
import { clamp, rng, smoothstep, wrapAngle } from '../core/math';
import { Noise2D } from '../core/noise';
import { COL, crystalGeo, facet, merge, paint, rockGeo, solid, tf } from '../render/geo';
import { MAT } from '../render/materials';
import type { CollisionWorld } from './collision';
import { DRAGON_CAVE as C } from './layout';

const NA = 44; // segments around
const NE = 9; // segments from the floor to the top
/** half-width of the mouth (radians at the chamber wall) and its height (elevation angle) */
const MOUTH_HALF = 0.25;
const MOUTH_TOP = 0.56;

const noise = new Noise2D(913);

/** chamber centre in world space (floor level) */
export const caveCenter = new THREE.Vector3(C.center[0], C.floor, C.center[1]);

/** 0 outside .. 1 well inside the chamber (smooth across the mouth tunnel) */
export function caveInside(x: number, z: number): number {
  const d = Math.hypot(x - C.center[0], z - C.center[1]);
  return smoothstep(C.radius + C.wall * 0.8, C.radius - 1.5, d);
}

/** is this direction (from the centre) inside the mouth opening? */
const inMouth = (a: number) => Math.abs(wrapAngle(a - C.mouthYaw)) < MOUTH_HALF;

export class DragonCave {
  readonly group = new THREE.Group();
  /**
   * The cave's one light (world space, added to the scene by the lair): the hoard's warm glow, borrowed by the dragon's
   * fire while it breathes. Always in the scene, so switching it on/off never recompiles shaders; one light, not two,
   * because every extra light costs on every material.
   */
  readonly glow = new THREE.PointLight(0xff9a4a, 0, 26, 1.6);
  readonly hoardGlow = new THREE.Vector3();
  /** where the dragon sleeps: in front of the hoard, facing the mouth */
  readonly lair = new THREE.Vector3();
  readonly lairYaw: number;

  constructor(collision: CollisionWorld) {
    const back = C.mouthYaw + Math.PI;
    this.lairYaw = C.mouthYaw;
    this.lair.set(C.center[0] + Math.sin(back) * 4.5, C.floor, C.center[1] + Math.cos(back) * 4.5);
    this.buildShells();
    this.buildInterior(back);
    this.buildColliders(collision);
  }

  /** both shells on one (around × up) grid; e < 0 rows dig under the floor so no gap shows at the ground */
  private buildShells() {
    const inner: THREE.Vector3[][] = [], outer: THREE.Vector3[][] = [];
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI * 2;
      inner.push([]); outer.push([]);
      for (let j = 0; j <= NE; j++) {
        const e = -0.12 + (j / NE) * (Math.PI / 2 + 0.12);
        const ce = Math.cos(e), se = Math.sin(e);
        const ni = noise.noise(Math.cos(a) * 2 + j * 0.4, Math.sin(a) * 2) * 0.9;
        const no = noise.noise(Math.cos(a) * 1.4 + 9, Math.sin(a) * 1.4 + j * 0.3) * 1.8;
        const top = j === NE; // the apex: every column meets in one point
        const ri = top ? 0 : C.radius * ce + ni;
        const ro = top ? 0 : (C.radius + C.wall) * ce + no + se * 1.5;
        inner[i].push(new THREE.Vector3(Math.sin(a) * ri, C.height * se + (top ? 0 : ni * 0.4), Math.cos(a) * ri));
        outer[i].push(new THREE.Vector3(Math.sin(a) * ro, (C.height + C.wall) * se + (top ? 0 : no * 0.5), Math.cos(a) * ro));
      }
    }
    // the closing column is the first one (no seam)
    inner[NA] = inner[0]; outer[NA] = outer[0];
    const open = (i: number, j: number) => {
      const a = ((i + 0.5) / NA) * Math.PI * 2;
      const e = -0.12 + ((j + 0.5) / NE) * (Math.PI / 2 + 0.12);
      return inMouth(a) && e < MOUTH_TOP;
    };
    const tri = (arr: number[], p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => arr.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
    /** counter-clockwise a → b → c → d seen from the side the face shows */
    const quad = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => { tri(arr, a, b, c); tri(arr, a, c, d); };
    const outP: number[] = [], inP: number[] = [], rimP: number[] = [];
    for (let i = 0; i < NA; i++) for (let j = 0; j < NE; j++) {
      if (open(i, j)) continue;
      const o00 = outer[i][j], o10 = outer[i + 1][j], o01 = outer[i][j + 1], o11 = outer[i + 1][j + 1];
      const i00 = inner[i][j], i10 = inner[i + 1][j], i01 = inner[i][j + 1], i11 = inner[i + 1][j + 1];
      // outward-facing outside, inward-facing inside
      quad(outP, o00, o10, o11, o01);
      quad(inP, i00, i01, i11, i10);
      // stitch the rock between the shells along the edges of the mouth
      if (open(i - 1 < 0 ? NA - 1 : i - 1, j)) quad(rimP, i00, o00, o01, i01);
      if (open((i + 1) % NA, j)) quad(rimP, i10, i11, o11, o10);
      if (j > 0 && open(i, j - 1)) quad(rimP, i00, i10, o10, o00);
    }
    const make = (p: number[], seed: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      return facet(g, seed); // no jitter: the three pieces share their edges exactly (the noise above makes it rocky)
    };
    const r = rng(77);
    const mossy = new THREE.Color(0x9fbf4a), grassy = COL.moss.clone();
    const outG = paint(make(outP, 1), (c, n) => {
      const h = Math.abs(Math.sin(c.x * 0.9 + c.z * 0.7 + c.y * 0.5));
      const col = COL.rock.clone().lerp(h > 0.5 ? COL.rockLight : COL.rockDark, h * 0.6);
      if (n.y > 0.55 && c.y > 3) col.lerp(r() > 0.3 ? grassy : mossy, smoothstep(0.55, 0.8, n.y) * 0.85);
      return col;
    });
    const dark = new THREE.Color(0x6e6078), deep = new THREE.Color(0x4f4560), warm = new THREE.Color(0x9a6a5a);
    const back = C.mouthYaw + Math.PI;
    const inG = paint(make(inP, 2), (c) => {
      const h = Math.abs(Math.sin(c.x * 1.3 + c.z * 0.9 + c.y * 0.7));
      const col = dark.clone().lerp(deep, h * 0.7).lerp(dark, smoothstep(C.height * 0.7, 0, c.y) * 0.3);
      // the back wall catches the hoard's glow: warmer rock there
      const toBack = Math.cos(Math.atan2(c.x, c.z) - back);
      return col.lerp(warm, smoothstep(0.4, 1, toBack) * smoothstep(C.height * 0.8, 0, c.y) * 0.45);
    });
    const rimG = paint(make(rimP, 3), (c) => COL.rockDark.clone().lerp(dark, clamp(1 - c.y / 6, 0, 1) * 0.5));
    const outM = new THREE.Mesh(outG, MAT.painted);
    outM.castShadow = true; outM.receiveShadow = true;
    const inM = new THREE.Mesh(inG, MAT.painted);
    inM.receiveShadow = true;
    const rimM = new THREE.Mesh(rimG, MAT.painted);
    rimM.castShadow = true; rimM.receiveShadow = true;
    this.group.add(outM, inM, rimM);
    this.group.position.copy(caveCenter);
  }

  /** hoard, crystals, bones, fallen rocks; boulders outside frame the mouth */
  private buildInterior(back: number) {
    const geos: THREE.BufferGeometry[] = [];
    const r = rng(4242);
    const at = (ang: number, d: number) => [Math.sin(ang) * d, 0, Math.cos(ang) * d] as const;
    // the hoard: a heap of gold coins, cups and copper at the back wall
    const gold = new THREE.Color(0xf2c14e), goldDark = new THREE.Color(0xc98a2e), copper = new THREE.Color(0x4fbf98);
    const [hx, , hz] = at(back, C.radius - 4.2);
    const heap = facet(new THREE.SphereGeometry(3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 11, 0.18).scale(1.3, 0.42, 1);
    heap.rotateY(back);
    heap.translate(hx, -0.15, hz);
    geos.push(paint(heap, (c, n) => (n.y > 0.4 ? gold.clone().lerp(goldDark, Math.abs(Math.sin(c.x * 7 + c.z * 5)) * 0.6) : goldDark)));
    for (let k = 0; k < 34; k++) {
      const ang = back + (r() - 0.5) * 1.1, d = C.radius - 4.2 + (r() - 0.5) * 5;
      const [x, , z] = at(ang, d);
      const coin = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 7);
      coin.rotateX(r() * 1.2); coin.rotateZ(r() * 1.2);
      coin.translate(x, 0.6 + r() * 0.7 - Math.max(0, Math.hypot(x - hx, z - hz) - 2) * 0.4, z);
      geos.push(solid(coin, r() > 0.25 ? gold : copper));
    }
    for (let k = 0; k < 3; k++) {
      const [x, , z] = at(back + (k - 1) * 0.35, C.radius - 4.5 + r() * 1.5);
      const cup = facet(new THREE.CylinderGeometry(0.22, 0.1, 0.4, 7));
      cup.translate(x, 1.1, z);
      geos.push(solid(cup, gold));
    }
    // fallen rocks and old bones around the floor
    for (let k = 0; k < 10; k++) {
      const ang = r() * Math.PI * 2;
      if (Math.abs(wrapAngle(ang - C.mouthYaw)) < 0.5) continue;
      const [x, , z] = at(ang, C.radius - 1.5 - r() * 2);
      geos.push(tf(rockGeo(600 + k, 0.8 + r() * 0.8, 0.1, COL.rockDark), [x, 0.1, z], [0, r() * 6, 0]));
    }
    const bone = new THREE.Color(0xf1e6d0);
    for (let k = 0; k < 4; k++) {
      const ang = back + 1.2 + k * 0.6;
      const [x, , z] = at(ang, C.radius - 3.5);
      const rib = new THREE.TorusGeometry(0.7, 0.07, 4, 10, Math.PI);
      rib.rotateY(r() * 3); rib.translate(x, 0, z);
      geos.push(solid(rib, bone));
      const skull = facet(new THREE.IcosahedronGeometry(0.3, 0), 30 + k, 0.04).scale(1, 0.8, 1.3);
      skull.translate(x + 0.8, 0.2, z + 0.3);
      if (k % 2 === 0) geos.push(solid(skull, bone));
    }
    // boulders at the mouth (outside), so the entrance reads from afar
    for (const s of [-1, 1]) {
      const ang = C.mouthYaw + s * (MOUTH_HALF + 0.12);
      const [x, , z] = at(ang, C.radius + C.wall + 1.6);
      geos.push(tf(rockGeo(700 + s, 2.1, 0.6), [x, 0.4, z], [0, ang, 0]));
    }
    const stuff = new THREE.Mesh(merge(geos), MAT.painted);
    stuff.castShadow = true; stuff.receiveShadow = true;
    this.group.add(stuff);
    // warm-orange glow crystals in the walls (not cyan: that colour is for the sky fragments)
    const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.3, emissive: 0xff7a3a, emissiveIntensity: 1.4 });
    const crystals: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2 + 0.4;
      if (Math.abs(wrapAngle(ang - C.mouthYaw)) < 0.6) continue;
      const [x, , z] = at(ang, C.radius - 0.6);
      const g = crystalGeo(900 + k, 3, 0.8);
      g.rotateZ(0.3); g.rotateY(ang + Math.PI);
      g.translate(x, 0.3 + (k % 3) * 1.4, z);
      crystals.push(solid(g, 0xffb27a));
    }
    this.group.add(new THREE.Mesh(merge(crystals), glowMat));
    this.hoardGlow.set(hx * 0.8, 3.2, hz * 0.8).add(caveCenter);
    this.glow.position.copy(this.hoardGlow);
  }

  private buildColliders(collision: CollisionWorld) {
    const R = C.radius, T = C.wall, y0 = C.floor - 2, y1 = C.floor + C.height + T + 12;
    const seg = (2 * Math.PI) / NA;
    for (let i = 0; i < NA; i++) {
      const a = (i + 0.5) * seg;
      if (inMouth(a)) continue;
      const mid = R + T / 2 + 0.2;
      collision.addBox(C.center[0] + Math.sin(a) * mid, C.center[1] + Math.cos(a) * mid, (R + 0.3) * seg * 0.5 + 0.25, T / 2 + 0.1, a, y0, y1, { walkable: false, tag: 'cave' });
    }
    // keeps the camera under the dome
    collision.addCircle(C.center[0], C.center[1], R, C.floor + C.height * 0.72, y1, { walkable: false, tag: 'cave' });
  }

  /** the hoard's glow: on when the player is near, flickers softly */
  update(time: number, playerDist: number) {
    const near = playerDist < C.radius + C.wall + 25;
    this.glow.color.setHex(0xff9a4a);
    this.glow.distance = 26;
    this.glow.position.copy(this.hoardGlow);
    this.glow.intensity = near ? 9 * (0.85 + 0.1 * Math.sin(time * 3.1) + 0.05 * Math.sin(time * 7.7)) : 0;
  }
}
