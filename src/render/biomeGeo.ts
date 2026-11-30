// Plants of the continent biomes: snowy pine (ice, mountains), cactus (desert) and dry bush (desert, cold).
// Same art direction as geo.ts: faceted lobes, painted per face, lilac-ish shadows, never black.
import * as THREE from 'three';
import { rng, range } from '../core/math';
import { facet, merge, paint } from './geo';

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const C = (h: number) => new THREE.Color(h);
const PINE = { dark: C(0x335f55), mid: C(0x4c7d63), light: C(0x78a26e), snow: C(0xf3f4fa), snowShade: C(0xcfcae6) };
const BARK = { a: C(0x7a5340), b: C(0x5e4238) };

/**
 * Pine: a slim trunk and 4–5 stacked faceted cones. `snowy` lays snow on the upward faces
 * (more on the upper tiers, a little lilac in the shade).
 */
export function pineGeo(seed: number, snowy: boolean) {
  const r = rng(seed);
  const h = range(r, 5.2, 7.2);
  const tiers = 4 + Math.floor(r() * 2);
  const trunkG = new THREE.CylinderGeometry(0.16, 0.3, h * 0.55, 6, 2).translate(0, h * 0.275, 0);
  const trunk = paint(facet(trunkG, seed, 0.02), (c) => BARK.a.clone().lerp(BARK.b, hash(c.x, c.y * 3, c.z)));
  const cones: THREE.BufferGeometry[] = [];
  const base = h * 0.22, top = h + 0.4;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    const rad = (1 - k * 0.72) * range(r, 1.75, 2.05);
    const hh = range(r, 1.7, 2.1) * (1 - k * 0.25);
    const y = base + (top - base - hh) * k;
    const g = facet(new THREE.ConeGeometry(rad, hh, 7, 1), seed * 5 + i, rad * 0.05);
    g.rotateY(r() * Math.PI);
    g.translate(range(r, -0.06, 0.06), y + hh / 2, range(r, -0.06, 0.06));
    const snowK = snowy ? 0.55 + k * 0.45 : 0;
    paint(g, (c, n) => {
      const out = Math.hypot(c.x, c.z) / Math.max(0.01, rad);
      const lit = THREE.MathUtils.clamp(n.y * 0.6 + out * 0.35 + 0.15, 0, 1);
      const col = PINE.dark.clone().lerp(PINE.mid, lit).lerp(PINE.light, Math.max(0, n.x * 0.4 + n.y - 0.6) * 0.6);
      const hh2 = hash(c.x, c.y, c.z);
      // snow sits on the upper part of each tier, in uneven patches; the rims stay green
      if (snowK > 0 && n.y > 0.3 && out < 0.42 + snowK * 0.3 + (hh2 - 0.5) * 0.35) col.copy(PINE.snow).lerp(PINE.snowShade, THREE.MathUtils.clamp(0.6 - n.y, 0, 1) * 0.8);
      return col.offsetHSL((hh2 - 0.5) * 0.015, 0, (hash(c.z, c.x, c.y) - 0.5) * 0.04);
    });
    cones.push(g);
  }
  return { trunk, canopy: merge(cones), height: top + 0.6 };
}

const CACT = { dark: C(0x5f8f5c), mid: C(0x80ad62), light: C(0xb2d07e), spine: C(0xf2e6c8) };

/** One cactus column with vertical ribs (alternating light/dark faces) and a rounded top. */
function column(seed: number, rad: number, len: number) {
  const g = new THREE.CylinderGeometry(rad * 0.92, rad, len, 8, 3, false);
  g.translate(0, len / 2, 0);
  const cap = new THREE.SphereGeometry(rad * 0.92, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, len, 0);
  return paint(facet(merge([g, cap]), seed, rad * 0.03), (c, n) => {
    const a = Math.atan2(c.z, c.x);
    const rib = Math.cos(a * 8) > 0 ? 1 : 0;
    const col = CACT.dark.clone().lerp(CACT.mid, 0.35 + rib * 0.45).lerp(CACT.light, Math.max(0, n.y) * 0.5 + Math.max(0, n.x) * 0.15);
    if (hash(c.x * 7, c.y * 7, c.z * 7) < 0.05) col.lerp(CACT.spine, 0.6);
    return col;
  });
}

/**
 * Cactus: a column and 0–2 arms bent upwards. `fruit` (pink buds on the tips) is what the player
 * picks; the body stays, like the berry bushes.
 */
export function cactusGeo(seed: number) {
  const r = rng(seed);
  const h = range(r, 2.2, 3.4), rad = range(r, 0.32, 0.42);
  const parts = [column(seed, rad, h)];
  const tips: THREE.Vector3[] = [new THREE.Vector3(0, h + rad * 0.8, 0)];
  const arms = seed % 4 === 3 ? 0 : 1 + Math.floor(r() * 2); // most cacti have arms
  for (let i = 0; i < arms; i++) {
    const side = i === 0 ? 1 : -1, ang = r() * 0.8 - 0.4;
    const out = range(r, 0.45, 0.6), y0 = h * range(r, 0.35, 0.55), up = range(r, 0.6, 1.1), ar = rad * 0.68;
    const elbow = facet(new THREE.CylinderGeometry(ar, ar, out, 7).rotateZ(Math.PI / 2).translate(side * out / 2, y0, 0), seed + i);
    const fore = column(seed + 10 + i, ar, up).translate(side * out, y0 - ar * 0.3, 0);
    const arm = merge([paint(elbow, () => CACT.mid), fore]);
    arm.rotateY(ang);
    parts.push(arm);
    tips.push(new THREE.Vector3(side * out, y0 - ar * 0.3 + up + ar * 0.7, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang));
  }
  const buds: THREE.BufferGeometry[] = [];
  for (const t of tips) for (let k = 0; k < 2; k++) {
    const b = facet(new THREE.IcosahedronGeometry(0.11, 0));
    b.scale(1, 1.25, 1).translate(t.x + range(r, -0.12, 0.12), t.y + 0.02, t.z + range(r, -0.12, 0.12));
    buds.push(paint(b, (_c, n) => C(0xe8607a).lerp(C(0xf7a2a8), Math.max(0, n.y) * 0.6)));
  }
  return { body: merge(parts), fruit: merge(buds), height: h + 0.5 };
}

/** Dry bush: a tangle of thin pale twigs (gives kindling). */
export function deadBushGeo(seed: number, cold = false) {
  const r = rng(seed);
  const twigs: THREE.BufferGeometry[] = [];
  const n = 9 + Math.floor(r() * 5);
  const pale = cold ? C(0xe4dae6) : C(0xf0d2a4), dark = cold ? C(0xb0a2b4) : C(0xc49a70);
  for (let i = 0; i < n; i++) {
    const len = range(r, 0.55, 1.05);
    const m = new THREE.Matrix4().makeRotationY(r() * Math.PI * 2).multiply(new THREE.Matrix4().makeRotationZ(range(r, 0.25, 0.95)));
    twigs.push(new THREE.CylinderGeometry(0.03, 0.06, len, 4).translate(0, len / 2, 0).applyMatrix4(m));
    // a side twig growing from the middle of this one
    const s = range(r, 0.2, 0.4);
    const sg = new THREE.CylinderGeometry(0.018, 0.032, s, 3).translate(0, s / 2, 0).rotateZ(range(r, -1.1, -0.4)).translate(0, len * 0.55, 0);
    twigs.push(sg.applyMatrix4(m));
  }
  return paint(facet(merge(twigs)), (c) => dark.clone().lerp(pale, THREE.MathUtils.clamp(c.y * 1.1 + hash(c.x, c.y, c.z) * 0.3, 0, 1)));
}
