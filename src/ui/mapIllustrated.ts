// The illustrated side of the big map, like a fantasy-book chart: little inked trees, pines, mountains, dunes and the
// volcano drawn over the watercolour land, a ship on the sea, and clouds over everything not explored yet.
// All procedural, anchored to the world (they stay put while the map is dragged). Used by map.ts.
import { EXPLORE_CELL, type Explored } from '../gameplay/explored';

const INK = 'rgb(74, 52, 32)';

/** land colours of each map biome (0 islands … 6 volcano), multiplied into the watercolour in paintParchment */
export const BIOME_TINT: [number, number, number][] = [
  [1, 1, 1], [1.02, 1.04, 0.95], [0.82, 0.95, 0.8], [1.3, 1.18, 1.05], [1.42, 1.42, 1.5], [1.05, 1.0, 1.02], [0.78, 0.7, 0.74],
];

const h01 = (i: number, j: number, s = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

// ---- the little drawings (ink outline, watercolour fill) ----
function tree(c: CanvasRenderingContext2D, x: number, y: number, s: number, dark: boolean) {
  c.lineWidth = 1; c.strokeStyle = INK;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s * 0.45); c.stroke();
  c.fillStyle = dark ? 'rgb(92, 122, 74)' : 'rgb(128, 156, 88)';
  c.beginPath(); c.arc(x, y - s * 0.8, s * 0.48, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = 'rgba(214, 226, 150, .55)';
  c.beginPath(); c.arc(x - s * 0.16, y - s * 0.95, s * 0.17, 0, Math.PI * 2); c.fill();
}
function pine(c: CanvasRenderingContext2D, x: number, y: number, s: number, snowy: boolean) {
  c.lineWidth = 1; c.strokeStyle = INK;
  c.fillStyle = 'rgb(70, 108, 88)';
  c.beginPath(); c.moveTo(x, y - s * 1.35); c.lineTo(x + s * 0.45, y - s * 0.1); c.lineTo(x - s * 0.45, y - s * 0.1); c.closePath(); c.fill(); c.stroke();
  if (snowy) { c.fillStyle = 'rgb(250, 248, 252)'; c.beginPath(); c.moveTo(x, y - s * 1.35); c.lineTo(x + s * 0.2, y - s * 0.8); c.lineTo(x - s * 0.2, y - s * 0.8); c.closePath(); c.fill(); }
  c.beginPath(); c.moveTo(x, y - s * 0.1); c.lineTo(x, y + s * 0.12); c.stroke();
}
function mountain(c: CanvasRenderingContext2D, x: number, y: number, s: number, snow: number) {
  const w = s * 1.15, h = s * 1.25;
  c.lineWidth = 1.1; c.strokeStyle = INK; c.lineJoin = 'round';
  // lit side and shaded side
  c.fillStyle = 'rgb(214, 196, 160)';
  c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * 0.05, y - h); c.lineTo(x + w * 0.1, y); c.closePath(); c.fill();
  c.fillStyle = 'rgb(160, 134, 112)';
  c.beginPath(); c.moveTo(x - w * 0.05, y - h); c.lineTo(x + w, y); c.lineTo(x + w * 0.1, y); c.closePath(); c.fill();
  if (snow > 0) {
    c.fillStyle = 'rgb(250, 248, 252)';
    const k = 0.32 + snow * 0.18;
    c.beginPath(); c.moveTo(x - w * 0.05, y - h); c.lineTo(x - w * 0.05 + w * k, y - h * (1 - k)); c.lineTo(x + w * 0.02, y - h * (1 - k * 0.7)); c.lineTo(x - w * 0.05 - w * k, y - h * (1 - k)); c.closePath(); c.fill();
  }
  c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * 0.05, y - h); c.lineTo(x + w, y); c.stroke();
  // hatching on the shaded side
  c.lineWidth = 0.7; c.strokeStyle = 'rgba(74, 52, 32, .5)';
  for (let k = 1; k <= 3; k++) { const t = k / 4; c.beginPath(); c.moveTo(x + w * 0.1 + w * 0.2 * t, y - h * 0.15 * k); c.lineTo(x + w * 0.35 + w * 0.2 * t, y - h * 0.05 * k); c.stroke(); }
}
function dune(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.lineWidth = 1.1; c.strokeStyle = 'rgba(150, 104, 56, .8)';
  c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x - s * 0.2, y - s * 0.55, x + s * 0.7, y - s * 0.05); c.stroke();
  c.beginPath(); c.moveTo(x - s * 0.4, y + s * 0.35); c.quadraticCurveTo(x + s * 0.2, y + s * 0.05, x + s, y + s * 0.3); c.stroke();
}
function cactus(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.lineCap = 'round'; c.strokeStyle = 'rgb(84, 120, 72)'; c.lineWidth = s * 0.28;
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - s); c.moveTo(x, y - s * 0.45); c.lineTo(x + s * 0.3, y - s * 0.45); c.lineTo(x + s * 0.3, y - s * 0.75); c.stroke();
  c.lineCap = 'butt';
}
function tuft(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.lineWidth = 0.9; c.strokeStyle = 'rgba(96, 110, 60, .75)';
  c.beginPath(); c.moveTo(x - s * 0.3, y); c.lineTo(x - s * 0.4, y - s * 0.4); c.moveTo(x, y); c.lineTo(x, y - s * 0.5); c.moveTo(x + s * 0.3, y); c.lineTo(x + s * 0.4, y - s * 0.4); c.stroke();
}

/** the volcano: a dark cone, glowing lava running down from the crater and a plume of smoke */
export function drawVolcano(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save();
  c.lineWidth = 1.4; c.strokeStyle = INK; c.lineJoin = 'round';
  const w = s, h = s * 0.95, top = s * 0.22;
  c.fillStyle = 'rgb(132, 108, 112)';
  c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - top, y - h); c.lineTo(x + top, y - h); c.lineTo(x + w, y); c.closePath(); c.fill();
  c.fillStyle = 'rgb(98, 78, 86)';
  c.beginPath(); c.moveTo(x + top * 0.2, y - h); c.lineTo(x + top, y - h); c.lineTo(x + w, y); c.lineTo(x + w * 0.2, y); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - top, y - h); c.lineTo(x + top, y - h); c.lineTo(x + w, y); c.stroke();
  // lava
  c.strokeStyle = 'rgb(226, 96, 58)'; c.lineWidth = s * 0.07; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - top * 0.3, y - h); c.quadraticCurveTo(x - s * 0.25, y - h * 0.5, x - s * 0.4, y - h * 0.12); c.stroke();
  c.beginPath(); c.moveTo(x + top * 0.4, y - h); c.quadraticCurveTo(x + s * 0.12, y - h * 0.55, x + s * 0.3, y - h * 0.3); c.stroke();
  c.fillStyle = 'rgb(240, 140, 70)'; c.beginPath(); c.ellipse(x, y - h, top, top * 0.3, 0, 0, Math.PI * 2); c.fill(); c.lineWidth = 1; c.strokeStyle = INK; c.stroke();
  // smoke
  for (let k = 0; k < 5; k++) {
    const px = x + k * s * 0.16 + Math.sin(k * 1.7) * s * 0.06, py = y - h - s * 0.25 - k * s * 0.22, r = s * (0.16 + k * 0.05);
    c.fillStyle = `rgba(${150 + k * 12}, ${140 + k * 12}, ${140 + k * 12}, ${0.85 - k * 0.1})`;
    c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(74, 52, 32, .45)'; c.stroke();
  }
  c.restore();
}

/** a little sailing ship (decoration on the open sea) */
export function drawShip(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save();
  c.lineWidth = 1.2; c.strokeStyle = INK; c.lineJoin = 'round';
  c.fillStyle = 'rgb(150, 98, 62)';
  c.beginPath(); c.moveTo(x - s, y - s * 0.2); c.lineTo(x + s, y - s * 0.2); c.lineTo(x + s * 0.7, y + s * 0.2); c.lineTo(x - s * 0.7, y + s * 0.2); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x, y - s * 0.2); c.lineTo(x, y - s * 1.5); c.stroke();
  c.fillStyle = 'rgb(246, 238, 216)';
  c.beginPath(); c.moveTo(x + s * 0.06, y - s * 1.4); c.quadraticCurveTo(x + s * 0.8, y - s * 0.95, x + s * 0.06, y - s * 0.35); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - s * 0.06, y - s * 1.25); c.quadraticCurveTo(x - s * 0.6, y - s * 0.85, x - s * 0.06, y - s * 0.4); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgb(214, 80, 62)'; c.beginPath(); c.moveTo(x, y - s * 1.5); c.lineTo(x + s * 0.35, y - s * 1.42); c.lineTo(x, y - s * 1.34); c.closePath(); c.fill();
  c.restore();
}

export interface MapSample { h: number; b: number }

/**
 * Scatters the little drawings on a world-anchored grid (spacing in px), skipping water.
 * `sample` gives the ground height and map biome (see terrain.mapBiomeAt) at a world point.
 */
export function drawIcons(c: CanvasRenderingContext2D, size: number, kpm: number, x0: number, z0: number, water: number,
  sample: (x: number, z: number) => MapSample, alpha: number) {
  if (alpha <= 0.01) return;
  const pow = (v: number) => 2 ** Math.round(Math.log2(Math.max(0.5, v)));
  const sp = pow(17 / kpm); // metres between icons, snapped so dragging doesn't reshuffle them
  const i0 = Math.floor(x0 / sp) - 1, j0 = Math.floor(z0 / sp) - 1;
  const ni = Math.ceil(size / (sp * kpm)) + 3, nj = Math.ceil(size / (sp * kpm)) + 3;
  const s = 7; // icon size, px
  c.save();
  c.globalAlpha = alpha;
  for (let j = j0; j < j0 + nj; j++) for (let i = i0; i < i0 + ni; i++) { // row by row: lower icons drawn over upper ones
    const f = h01(i, j), g = h01(i, j, 1);
    const wx = (i + (f - 0.5) * 0.8) * sp, wz = (j + (g - 0.5) * 0.8) * sp;
    const { h, b } = sample(wx, wz);
    if (h < water + 1.2) continue;
    const x = (wx - x0) * kpm, y = (wz - z0) * kpm;
    if (x < -20 || y < -20 || x > size + 20 || y > size + 30) continue;
    const pick = h01(i, j, 2);
    if (b === 6) continue; // the volcano is drawn once, big
    if (b === 5 || h > 42) { if (pick < 0.55) mountain(c, x, y, s * (1.1 + f * 0.5), b === 4 || h > 48 ? 1 : 0); }
    else if (b === 4) { if (pick < 0.35) pine(c, x, y, s * 1.1, true); else if (pick < 0.42) mountain(c, x, y, s * 0.8, 1); }
    else if (b === 3) { if (pick < 0.32) dune(c, x, y, s); else if (pick < 0.4) cactus(c, x, y, s); }
    else if (b === 2) { if (pick < 0.85) (pick < 0.2 ? pine(c, x, y, s, false) : tree(c, x, y, s * (0.9 + f * 0.3), true)); }
    else if (b === 1) { if (pick < 0.12) tree(c, x, y, s * 0.85, false); else if (pick < 0.3) tuft(c, x, y, s); }
    else if (h > 22) { if (pick < 0.4) mountain(c, x, y, s * 0.75, 0); }
    else if (pick < 0.25) tree(c, x, y, s * 0.8, false);
  }
  c.restore();
}

/** puffy cumulus clouds (cream with lilac undersides) over every cell not explored yet */
export function drawClouds(c: CanvasRenderingContext2D, size: number, kpm: number, x0: number, z0: number, explored: Explored) {
  // far away, cells are grouped in blocks so each puff stays a good size on screen (~34 px)
  const B = 2 ** Math.max(0, Math.ceil(Math.log2(34 / (EXPLORE_CELL * kpm))));
  const C = EXPLORE_CELL * B, cpx = C * kpm;
  const i0 = Math.floor(x0 / C) - 1, j0 = Math.floor(z0 / C) - 1;
  const ni = Math.ceil(size / cpx) + 3, nj = Math.ceil(size / cpx) + 3;
  const puffs = cpx > 90 ? 4 : 2;
  // a block is cloudy when none of its cells was explored; a partly explored block gets a smaller puff per hidden cell
  const spots: [number, number, number][] = [];
  for (let j = j0; j < j0 + nj; j++) for (let i = i0; i < i0 + ni; i++) {
    let seen = 0;
    for (let b = 0; b < B * B && !seen; b++) if (explored.hasCell(i * B + (b % B), j * B + Math.floor(b / B))) seen++;
    if (!seen) {
      for (let k = 0; k < puffs; k++) {
        const fx = h01(i, j, k * 3 + 4), fy = h01(i, j, k * 3 + 5), fr = h01(i, j, k * 3 + 6);
        // the first puff sits near the middle and is big enough to cover the whole block; the others add the bumps
        const mid = k === 0, sp = mid ? 0.2 : 0.7, base = mid ? 0.8 : 0.55;
        spots.push([((i + 0.5 + (fx - 0.5) * sp) * C - x0) * kpm, ((j + 0.5 + (fy - 0.5) * sp) * C - z0) * kpm, cpx * base * (1 + fr * 0.3)]);
      }
    } else if (B > 1) {
      for (let b = 0; b < B * B; b++) {
        const ci = i * B + (b % B), cj = j * B + Math.floor(b / B);
        if (explored.hasCell(ci, cj)) continue;
        const e = EXPLORE_CELL * kpm;
        spots.push([((ci + 0.5) * EXPLORE_CELL - x0) * kpm, ((cj + 0.5) * EXPLORE_CELL - z0) * kpm, e * (0.75 + h01(ci, cj, 9) * 0.3)]);
      }
    }
  }
  if (!spots.length) return;
  c.save();
  const layer = (fill: string, grow: number, ox: number, oy: number) => {
    c.fillStyle = fill;
    c.beginPath();
    for (const [x, y, r] of spots) { const rr = r + grow; c.moveTo(x + ox + rr, y + oy); c.arc(x + ox, y + oy, rr, 0, Math.PI * 2); }
    c.fill();
  };
  layer('rgba(74, 52, 32, .45)', 1.4, 0, 0); // inked rim (only its outer edge shows)
  layer('rgb(204, 192, 216)', 0, 0, 0); // lilac underside…
  layer('rgb(255, 253, 247)', -1.5, -1.2, -2.6); // …and the sunlit top, nudged up-left
  c.restore();
}
