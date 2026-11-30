// The big map drawn as an old explorer's chart: aged paper with stains and torn, scorched edges, a sea-green sea with
// little inked waves, watercolour land with an inked coastline, rhumb lines, a compass rose and an engraved scale.
// Everything is procedural (no image files). The minimap keeps the game's own colours (map.ts → paintHeights).
import { rng } from '../core/math';
import { BIOME_TINT } from './mapIllustrated';

const INK = 'rgb(74, 52, 32)';
export const INK_SOFT = 'rgba(74, 52, 32, .55)';
const PAPER = 'rgb(241, 226, 189)';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Terrain heights → watercolour chart pixels (sea-green water, sand, olive lowland, sepia hills, inked coast). */
export function paintParchment(h: Float32Array, N: number, waterLevel: number, biome?: (x: number, y: number) => number): ImageData {
  const img = new ImageData(N, N), d = img.data;
  const wet = (i: number) => h[i] < waterLevel;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, v = h[i];
    let r: number, g: number, b: number;
    if (v < waterLevel) {
      const k = Math.min(1, (waterLevel - v) / 8);
      r = lerp(168, 106, k); g = lerp(208, 166, k); b = lerp(180, 148, k);
    } else if (v < 2.8) { r = 228; g = 208; b = 160; }
    else if (v < 12) { const k = (v - 2.8) / 9.2; r = lerp(176, 150, k); g = lerp(180, 156, k); b = lerp(116, 94, k); }
    else if (v < 30) { const k = (v - 12) / 18; r = lerp(178, 152, k); g = lerp(156, 128, k); b = lerp(108, 92, k); }
    else { const k = Math.min(1, (v - 30) / 20); r = lerp(160, 200, k); g = lerp(140, 186, k); b = lerp(110, 156, k); }
    // biome colour: golden desert, white snow, deep green forest, dark volcano
    if (biome && v >= waterLevel) { const t = BIOME_TINT[biome(x, y)]; r = Math.min(255, r * t[0]); g = Math.min(255, g * t[1]); b = Math.min(255, b * t[2]); }
    // engraved hill shading: light from the top-left
    const dzx = h[y * N + Math.min(N - 1, x + 1)] - v, dzy = h[Math.min(N - 1, y + 1) * N + x] - v;
    const shade = v < waterLevel ? 1 : Math.max(0.72, Math.min(1.18, 1 - dzx * 0.09 - dzy * 0.05));
    r *= shade; g *= shade; b *= shade;
    // inked coastline: land touching water; a pale shallow band on the water side
    if (x > 0 && y > 0 && x < N - 1 && y < N - 1) {
      const near = wet(i - 1) || wet(i + 1) || wet(i - N) || wet(i + N);
      const nearLand = !wet(i - 1) || !wet(i + 1) || !wet(i - N) || !wet(i + N);
      if (v >= waterLevel && near) { r = 92; g = 68; b = 44; }
      else if (v < waterLevel && nearLand) { r = 196; g = 222; b = 196; }
    }
    d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  return img;
}

/** aged paper: fibres, speckles and a few large tea stains (multiplied over the chart) */
let paperCache: HTMLCanvasElement | null = null;
export function paperTexture(size: number): HTMLCanvasElement {
  if (paperCache && paperCache.width === size) return paperCache;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, r = rng(11);
  g.fillStyle = PAPER; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) { // stains
    const x = r() * size, y = r() * size, rad = size * (0.06 + r() * 0.22);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(150, 110, 60, ${0.05 + r() * 0.1})`); gr.addColorStop(0.7, 'rgba(150, 110, 60, .03)'); gr.addColorStop(1, 'rgba(150, 110, 60, 0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < size * 9; i++) { // speckles and fibres
    const x = r() * size, y = r() * size;
    g.fillStyle = r() < 0.5 ? `rgba(110, 80, 45, ${r() * 0.12})` : `rgba(255, 250, 235, ${r() * 0.18})`;
    if (r() < 0.12) { g.save(); g.translate(x, y); g.rotate(r() * Math.PI); g.fillRect(0, 0, 3 + r() * 9, 0.7); g.restore(); }
    else g.fillRect(x, y, 1 + r() * 1.4, 1 + r() * 1.4);
  }
  // darker, browned rim
  const v = g.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.75);
  v.addColorStop(0, 'rgba(120, 80, 40, 0)'); v.addColorStop(1, 'rgba(120, 80, 40, .45)');
  g.fillStyle = v; g.fillRect(0, 0, size, size);
  return (paperCache = c);
}

/** the torn sheet outline (screen space, fixed: the paper doesn't move when the chart is dragged) */
let edgeCache: { size: number; path: Path2D } | null = null;
function tornEdge(size: number) {
  if (edgeCache?.size === size) return edgeCache.path;
  const r = rng(5), p = new Path2D(), m = 10, pts: [number, number][] = [];
  const side = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const n = 46;
    for (let i = 0; i < n; i++) {
      const t = i / n, j = (r() - 0.5) * 9 + (r() < 0.08 ? r() * 10 : 0); // little tears now and then
      pts.push([lerp(x0, x1, t) + nx * j, lerp(y0, y1, t) + ny * j]);
    }
  };
  side(m, m, size - m, m, 0, 1); side(size - m, m, size - m, size - m, -1, 0);
  side(size - m, size - m, m, size - m, 0, -1); side(m, size - m, m, m, 1, 0);
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  edgeCache = { size, path: p };
  return p;
}

/** Ages the finished chart: paper multiplied over it, then cut to the torn sheet with a scorched rim. */
export function ageChart(ctx: CanvasRenderingContext2D, size: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(paperTexture(size), 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fill(tornEdge(size));
  // scorched rim just inside the tear
  ctx.globalCompositeOperation = 'source-atop';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(70, 40, 15, .55)'; ctx.lineWidth = 14; ctx.shadowColor = 'rgba(60, 30, 10, .9)'; ctx.shadowBlur = 16;
  ctx.stroke(tornEdge(size));
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(40, 22, 8, .8)'; ctx.lineWidth = 2.5;
  ctx.stroke(tornEdge(size));
  ctx.restore();
}

/** Faint chart grid and rhumb lines radiating from the compass rose (screen space). */
export function drawRhumbs(ctx: CanvasRenderingContext2D, size: number, ox: number, oy: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(74, 52, 32, .1)'; ctx.lineWidth = 1;
  for (let x = 90; x < size; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke(); }
  for (let y = 90; y < size; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(74, 52, 32, .16)';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a) * size * 1.5, oy + Math.sin(a) * size * 1.5); ctx.stroke();
  }
  ctx.restore();
}

/** Little inked waves on open water, anchored to the world so they stay put while dragging. */
export function drawWaves(ctx: CanvasRenderingContext2D, size: number, kpm: number, x0: number, z0: number,
  isDeep: (x: number, z: number) => boolean) {
  // spacing ~36 × 24 px, snapped to powers of two in metres so panning doesn't reshuffle them
  const pow = (v: number) => 2 ** Math.round(Math.log2(Math.max(0.5, v)));
  const sx = pow(36 / kpm), sz = pow(24 / kpm);
  const i0 = Math.floor(x0 / sx) - 1, j0 = Math.floor(z0 / sz) - 1;
  const ni = Math.ceil(size / (sx * kpm)) + 2, nj = Math.ceil(size / (sz * kpm)) + 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(30, 74, 66, .62)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let j = j0; j < j0 + nj; j++) for (let i = i0; i < i0 + ni; i++) {
    // deterministic jitter per cell
    const hsh = Math.sin(i * 127.1 + j * 311.7) * 43758.5453, f = hsh - Math.floor(hsh);
    if (f < 0.18) continue; // a few gaps, like a hand-drawn sea
    const wx = (i + (j & 1) * 0.5 + (f - 0.5) * 0.3) * sx, wz = (j + (f - 0.5) * 0.25) * sz;
    if (!isDeep(wx, wz)) continue;
    const x = (wx - x0) * kpm, y = (wz - z0) * kpm, w = 6 + f * 3;
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w / 2, y - 3, x, y);
    ctx.quadraticCurveTo(x + w / 2, y + 3, x + w, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** An engraved compass rose: rings, 16 points, a red north and the Portuguese cardinal letters. */
export function drawCompassRose(ctx: CanvasRenderingContext2D, x: number, y: number, R: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.fillStyle = INK;
  ctx.lineWidth = 1.2;
  for (const rr of [R * 0.98, R * 0.86, R * 0.34]) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.stroke(); }
  // tick marks between the outer rings
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2, l = i % 8 === 0 ? 0.8 : 0.9;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * l, Math.sin(a) * R * l); ctx.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98); ctx.stroke();
  }
  // a point: two halves (light / inked) like an engraving
  const point = (a: number, len: number, wid: number, dark: string, light: string) => {
    const cx = Math.cos(a), sy = Math.sin(a), px = -sy, py = cx;
    ctx.beginPath(); ctx.moveTo(cx * len, sy * len); ctx.lineTo(px * wid, py * wid); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = light; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx * len, sy * len); ctx.lineTo(-px * wid, -py * wid); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = dark; ctx.fill(); ctx.stroke();
  };
  for (let i = 0; i < 8; i++) point(-Math.PI / 2 + (i + 0.5) * (Math.PI / 4), R * 0.42, R * 0.06, 'rgb(150, 120, 80)', 'rgb(236, 220, 180)');
  for (let i = 0; i < 4; i++) point(-Math.PI / 2 + (i + 0.5) * (Math.PI / 2), R * 0.62, R * 0.1, INK, 'rgb(236, 220, 180)');
  for (let i = 1; i < 4; i++) point(-Math.PI / 2 + i * (Math.PI / 2), R * 0.84, R * 0.13, INK, 'rgb(240, 226, 190)');
  point(-Math.PI / 2, R * 0.92, R * 0.14, 'rgb(170, 52, 38)', 'rgb(226, 92, 70)'); // north, in red
  ctx.beginPath(); ctx.arc(0, 0, R * 0.07, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(R * 0.3)}px "Lilita One", "Segoe UI", sans-serif`;
  ctx.fillStyle = 'rgb(170, 52, 38)'; ctx.fillText('N', 0, -R * 1.16);
  ctx.fillStyle = INK; ctx.fillText('S', 0, R * 1.16); ctx.fillText('L', R * 1.16, 0); ctx.fillText('O', -R * 1.16, 0);
  ctx.restore();
}

/** Engraved scale bar: alternating ink and paper blocks with the distance written above. */
export function drawScale(ctx: CanvasRenderingContext2D, x: number, y: number, kpm: number) {
  const nice = [10, 20, 50, 100, 200, 500, 1000, 2000];
  const meters = nice.find((m) => m * kpm >= 90) ?? 2000;
  const len = meters * kpm, seg = len / 4;
  ctx.save();
  ctx.lineWidth = 1.2; ctx.strokeStyle = INK;
  for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? PAPER : INK; ctx.fillRect(x + i * seg, y, seg, 6); }
  ctx.strokeRect(x, y, len, 6);
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = 'italic 800 12px Nunito, "Segoe UI", sans-serif';
  ctx.fillText(meters >= 1000 ? `${meters / 1000} km` : `${meters} metros`, x + len / 2, y - 6);
  ctx.restore();
}

/** a place name written in ink, with a paper-coloured halo so it reads over the land */
export function inkLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, faded = false) {
  ctx.save();
  ctx.font = `italic 800 ${size}px Nunito, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '1px';
  // ink with a soft glow of bare paper around it (a hard halo made thin letters look outlined)
  ctx.shadowColor = 'rgba(244, 232, 200, .95)'; ctx.shadowBlur = 7;
  ctx.fillStyle = faded ? 'rgba(74, 52, 32, .5)' : INK;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 3; ctx.fillText(text, x, y);
  ctx.restore();
}
