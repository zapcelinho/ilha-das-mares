// Keeping Caju out of the sea. The tide rises up to CYCLES.maxAmp metres, so sand that is dry at low tide can be
// deep water a few hours later: a horse left there (or grazing towards the shore) ends up stranded. These pure
// helpers (no Three.js, unit tested) pick ground the highest tide never reaches and find the way back to it.
import { CYCLES } from '../world/cycles';

/** ground at least this high stays dry even at the highest spring tide (m) */
export const SAFE_GROUND = CYCLES.maxAmp + 0.4;

export type HeightFn = (x: number, z: number) => number;

/** is (x, z) ground the tide never covers? */
export const isSafeGround = (h: HeightFn, x: number, z: number) => h(x, z) >= SAFE_GROUND;

/**
 * Nearest safe ground around (x, z): rings every `step` metres out to `maxR`, 24 directions each.
 * A spot only counts if a little circle around it is safe too (not a lone rock poking out of the sand).
 * Returns null when there is none in range (a tiny islet far out at sea).
 */
export function nearestSafeGround(h: HeightFn, x: number, z: number, maxR = 120, step = 3): { x: number; z: number } | null {
  const ok = (px: number, pz: number) => isSafeGround(h, px, pz) && isSafeGround(h, px + 1.5, pz) && isSafeGround(h, px - 1.5, pz)
    && isSafeGround(h, px, pz + 1.5) && isSafeGround(h, px, pz - 1.5);
  if (ok(x, z)) return { x, z };
  for (let r = step; r <= maxR; r += step) {
    const n = Math.max(12, Math.round((Math.PI * 2 * r) / step));
    let best: { x: number; z: number } | null = null, bestH = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!ok(px, pz)) continue;
      // on the same ring prefer the lower spot: the beach edge, not the cliff top
      const hh = h(px, pz);
      if (!best || hh < bestH) { best = { x: px, z: pz }; bestH = hh; }
    }
    if (best) return best;
  }
  return null;
}
