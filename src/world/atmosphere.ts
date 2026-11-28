import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';

/** Colors for a given sun elevation (sin of angle, -1..1). Painted palette from the art bible. */
export interface AtmoState {
  zenith: THREE.Color; horizon: THREE.Color; fog: THREE.Color;
  sun: THREE.Color; sunIntensity: number;
  hemiSky: THREE.Color; hemiGround: THREE.Color; hemiIntensity: number;
  exposure: number;
}

interface Key { e: number; zenith: number; horizon: number; fog: number; sun: number; si: number; hs: number; hg: number; hi: number; exp: number }
const KEYS: Key[] = [
  { e: -1.0, zenith: 0x070d26, horizon: 0x1b2552, fog: 0x18224a, sun: 0x8ea2e8, si: 0.32, hs: 0x3a4c88, hg: 0x2a2448, hi: 0.95, exp: 1.25 },
  { e: -0.18, zenith: 0x0d1838, horizon: 0x2c3566, fog: 0x232c58, sun: 0x9fb0f0, si: 0.3, hs: 0x43548c, hg: 0x312a50, hi: 0.95, exp: 1.2 },
  { e: -0.04, zenith: 0x3a4a8a, horizon: 0xd78a96, fog: 0xa88aa6, sun: 0xff9a6a, si: 0.35, hs: 0x8a7fae, hg: 0x5a4a78, hi: 0.8, exp: 1.1 },
  { e: 0.06, zenith: 0x6e86c4, horizon: 0xf6a98a, fog: 0xe8b0a4, sun: 0xffa66a, si: 1.6, hs: 0xd1a8c4, hg: 0x7d6b9c, hi: 0.95, exp: 1.12 },
  { e: 0.22, zenith: 0x7aa2d0, horizon: 0xfbd2b2, fog: 0xf0cdbd, sun: 0xffcf96, si: 2.6, hs: 0xd8c6d8, hg: 0x9a8fae, hi: 1.05, exp: 1.12 },
  { e: 0.55, zenith: 0x5c9fd4, horizon: 0xcfe2ea, fog: 0xcfdbe6, sun: 0xfff1dc, si: 3.0, hs: 0xc4dcec, hg: 0xa49cb4, hi: 1.15, exp: 1.12 },
  { e: 1.0, zenith: 0x4f95d0, horizon: 0xc6dfea, fog: 0xc9dae6, sun: 0xfff6e8, si: 3.2, hs: 0xc4dcec, hg: 0xa8a0b8, hi: 1.2, exp: 1.12 },
];

const ca = new THREE.Color(), cb = new THREE.Color();
const mix = (out: THREE.Color, a: number, b: number, t: number) => out.copy(ca.setHex(a)).lerp(cb.setHex(b), t);

export function atmosphereAt(e: number, out?: AtmoState): AtmoState {
  const s = out ?? {
    zenith: new THREE.Color(), horizon: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(),
    hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunIntensity: 0, hemiIntensity: 0, exposure: 1,
  };
  e = clamp(e, -1, 1);
  let i = 0;
  while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
  const k0 = KEYS[i], k1 = KEYS[i + 1];
  const t = smoothstep(k0.e, k1.e, e);
  mix(s.zenith, k0.zenith, k1.zenith, t);
  mix(s.horizon, k0.horizon, k1.horizon, t);
  mix(s.fog, k0.fog, k1.fog, t);
  mix(s.sun, k0.sun, k1.sun, t);
  mix(s.hemiSky, k0.hs, k1.hs, t);
  mix(s.hemiGround, k0.hg, k1.hg, t);
  s.sunIntensity = k0.si + (k1.si - k0.si) * t;
  s.hemiIntensity = k0.hi + (k1.hi - k0.hi) * t;
  s.exposure = k0.exp + (k1.exp - k0.exp) * t;
  return s;
}
