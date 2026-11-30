import { drawGlyph, type GlyphName } from './glyphs';
import { mapBiomeAt, peekHeight } from '../world/terrain';
import { KNOWN_REGIONS, LAKE, RIVER, VOLCANO } from '../world/knownWorld';
import { drawClouds, drawIcons, drawShip, drawVolcano } from './mapIllustrated';
import { EXPLORE_CELL, type Explored } from '../gameplay/explored';
import { POI, REGIONS, WORLD, PATHS } from '../world/layout';
import { isleAt } from '../world/archipelago';
import { ageChart, drawCompassRose, drawRhumbs, drawScale, drawWaves, inkLabel, paintParchment } from './mapParchment';

/** Meters from the origin to the edge of the map panel right now (it grows as islands are discovered). */
let mapExtent: number = WORLD.half;
export const currentMapExtent = () => mapExtent;

/** map biome of an N × N grid of samples, sampled 3× coarser (biomes change slowly; this keeps the map quick) */
function biomeGrid(x0: number, z0: number, step: number, N: number) {
  const M = Math.ceil(N / 3), out = new Uint8Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) out[j * M + i] = mapBiomeAt(x0 + (i * 3 + 1) * step, z0 + (j * 3 + 1) * step);
  return (x: number, y: number) => out[Math.floor(y / 3) * M + Math.floor(x / 3)];
}

/** Painted map pixels for a grid of heights (N × N) at a given water level. */
function paintHeights(h: Float32Array, N: number, waterLevel: number): ImageData {
  const img = new ImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = h[i];
    let r: number, gg: number, b: number;
    if (v < waterLevel) {
      const d = Math.min(1, (waterLevel - v) / 10);
      r = 110 - d * 80; gg = 205 - d * 110; b = 200 - d * 60;
    } else if (v < 2.8) { r = 240; gg = 214; b = 172; }
    else if (v < 12) { const k = (v - 2.8) / 9; r = 140 - k * 30; gg = 180 - k * 20; b = 110 - k * 10; }
    else { const k = Math.min(1, (v - 12) / 25); r = 150 + k * 30; gg = 140 + k * 30; b = 165 + k * 20; }
    // hillshade
    const x = i % N, y = Math.floor(i / N);
    const dzx = (h[y * N + Math.min(N - 1, x + 1)] - v) * 1.5;
    const shade = Math.max(0.75, Math.min(1.2, 1 - dzx * 0.08));
    img.data[i * 4] = r * shade; img.data[i * 4 + 1] = gg * shade; img.data[i * 4 + 2] = b * shade; img.data[i * 4 + 3] = 255;
  }
  return img;
}

/** Discovered procedural islands (region ids "ilha_<ci>_<cj>"). */
function discoveredIsles(discovered: Set<string>) {
  const out = [];
  for (const id of discovered) {
    const m = /^ilha_(-?\d+)_(-?\d+)$/.exec(id);
    const s = m && isleAt(Number(m[1]), Number(m[2]));
    if (s) out.push(s);
  }
  return out;
}
export interface MapMarker { x: number; z: number; label: string; color: string; icon?: GlyphName; glyph?: 'horse' | 'person' }

/** Player-placed map marks (saved with the game). */
export type MarkType = 'interesse' | 'recurso' | 'perigo' | 'base' | 'misterio';
export const MARK_TYPES: Record<MarkType, { glyph: GlyphName; name: string; color: string }> = {
  interesse: { glyph: 'estrela', name: 'Interesse', color: '#f6c453' },
  recurso: { glyph: 'picareta', name: 'Recursos', color: '#7fc8a9' },
  perigo: { glyph: 'perigo', name: 'Perigo', color: '#f2665a' },
  base: { glyph: 'barraca', name: 'Base', color: '#f6b08f' },
  misterio: { glyph: 'interrogacao', name: 'Mistério', color: '#a894c1' },
};
export interface MapMark { id: number; x: number; z: number; type: MarkType; label: string }

/** Round pin with a drawn silhouette (no emoji): a person (NPCs) or a horseshoe (the horse). */
export function drawGlyphPin(ctx: CanvasRenderingContext2D, x: number, y: number, glyph: 'horse' | 'person', color: string, r: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = r * 0.4; ctx.shadowOffsetY = r * 0.12;
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = '#fff8ef'; ctx.stroke();
  ctx.fillStyle = '#fff8ef'; ctx.strokeStyle = '#fff8ef';
  if (glyph === 'person') {
    ctx.beginPath(); ctx.arc(x, y - r * 0.28, r * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.46, r * 0.46, r * 0.4, 0, Math.PI, 0); ctx.fill();
  } else {
    // horseshoe, opening down
    ctx.lineWidth = r * 0.24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y - r * 0.05, r * 0.4, Math.PI, Math.PI * 2);
    ctx.lineTo(x + r * 0.34, y + r * 0.42); ctx.moveTo(x - r * 0.4, y - r * 0.05); ctx.lineTo(x - r * 0.34, y + r * 0.42); ctx.stroke();
  }
  ctx.restore();
}

/** Round pin with one of the interface glyphs, used on the map panel and the minimap. */
export function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, icon: GlyphName, color: string, r: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = r * 0.4; ctx.shadowOffsetY = r * 0.12;
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = '#fff8ef'; ctx.stroke();
  ctx.restore();
  drawGlyph(ctx, icon, x, y, r * 1.25, '#fff8ef');
}

/** Painted world map: terrain rendered once, water level + markers redrawn on open. */
export class WorldMap {
  private base: HTMLCanvasElement;
  private size = 720;
  /** samples across the whole painted chart: 360 keeps the inked coastline smooth at 720 px (about 60 ms, once per open) */
  static readonly GRID = 360;
  private extent: number = WORLD.half; // meters from center shown
  constructor() {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = this.size;
  }
  private heights: Float32Array | null = null;
  private biomes: ((x: number, y: number) => number) | null = null;
  private ensureHeights() {
    if (this.heights) return this.heights;
    const N = WorldMap.GRID;
    const h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      h[j * N + i] = peekHeight(-this.extent + (i / (N - 1)) * this.extent * 2, -this.extent + (j / (N - 1)) * this.extent * 2);
    }
    this.biomes = biomeGrid(-this.extent, -this.extent, (this.extent * 2) / (N - 1), N);
    return (this.heights = h);
  }

  /** Grows the map so the player and every discovered island fit (in 250 m steps, so it rarely re-renders). */
  fit(px: number, pz: number, discovered: Set<string>, explored?: Explored) {
    let need = Math.max(Math.abs(px), Math.abs(pz)) + 80;
    // everything explored fits, with a rim of clouds around it
    if (explored) for (const v of [...explored.min, ...explored.max]) need = Math.max(need, Math.abs(v) * EXPLORE_CELL + EXPLORE_CELL + 260);
    for (const s of discoveredIsles(discovered)) need = Math.max(need, Math.abs(s.x) + s.radius * 1.3 + 60, Math.abs(s.z) + s.radius * 1.3 + 60);
    const ext = need <= WORLD.half ? WORLD.half : Math.ceil(need / 250) * 250;
    if (ext !== this.extent) {
      this.extent = mapExtent = ext;
      this.heights = null;
      this.biomes = null;
      this.terrainWater = NaN;
    }
  }

  // ---- local terrain around the player for the minimap (the big map is too coarse once it grows) ----
  private local = document.createElement('canvas');
  private localKey = { x: NaN, z: NaN, water: NaN, half: 0 };
  /** Painted terrain around (x, z): returns the canvas and the center/half-size (m) it covers. */
  localCanvas(x: number, z: number, half: number, waterLevel: number) {
    const k = this.localKey;
    if (!(Math.hypot(x - k.x, z - k.z) < half * 0.25) || Math.abs(waterLevel - k.water) > 0.04 || k.half !== half) {
      const N = 120, step = (half * 2) / (N - 1);
      const cx = Math.round(x / step) * step, cz = Math.round(z / step) * step;
      const h = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = peekHeight(cx - half + i * step, cz - half + j * step);
      this.local.width = this.local.height = N;
      const g = this.local.getContext('2d')!;
      g.putImageData(paintHeights(h, N, waterLevel), 0, 0);
      // trails (only on the starting island)
      if (Math.hypot(cx, cz) < 300 + half) {
        g.strokeStyle = 'rgba(150,100,60,0.75)'; g.lineWidth = 1;
        for (const p of PATHS) {
          g.beginPath();
          p.forEach(([px, pz], i) => { const u = (px - (cx - half)) / step, v = (pz - (cz - half)) / step; if (i) g.lineTo(u, v); else g.moveTo(u, v); });
          g.stroke();
        }
      }
      Object.assign(k, { x: cx, z: cz, water: waterLevel, half });
    }
    return { canvas: this.local, cx: k.x, cz: k.z, half: k.half };
  }
  toPx(x: number, z: number) { return [((x + this.extent) / (this.extent * 2)) * this.size, ((z + this.extent) / (this.extent * 2)) * this.size]; }

  get pxPerMeter() { return this.size / (this.extent * 2); }
  get sizePx() { return this.size; }

  private terrainWater = NaN;
  /** The whole map painted as a chart for a given water level (cached; the map panel only). */
  terrainCanvas(waterLevel: number): HTMLCanvasElement {
    if (Math.abs(waterLevel - this.terrainWater) < 0.04) return this.base;
    this.terrainWater = waterLevel;
    const N = WorldMap.GRID;
    const h = this.ensureHeights();
    const g = this.base.getContext('2d')!;
    const img = paintParchment(h, N, waterLevel, this.biomes ?? undefined);
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N;
    tmp.getContext('2d')!.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.clearRect(0, 0, this.size, this.size);
    g.drawImage(tmp, 0, 0, this.size, this.size);
    return this.base;
  }

  // ---- view: what part of the world the map panel shows (zoom in/out and drag) ----
  /** center (m) and half size (m) of the visible window; NaN half = the whole map */
  private view = { cx: 0, cz: 0, half: NaN };
  static readonly MIN_HALF = 30;
  /** the visible window, kept inside the painted map */
  window() {
    const E = this.extent, lim = E * 1.1;
    const half = Number.isNaN(this.view.half) ? E : Math.max(WorldMap.MIN_HALF, Math.min(lim, this.view.half));
    const room = Math.max(0, lim - half);
    const cx = Number.isNaN(this.view.half) ? 0 : Math.max(-room, Math.min(room, this.view.cx));
    const cz = Number.isNaN(this.view.half) ? 0 : Math.max(-room, Math.min(room, this.view.cz));
    return { cx, cz, half };
  }
  /** canvas fraction (0..1) → world meters */
  toWorld(u: number, v: number): [number, number] {
    const w = this.window();
    return [w.cx - w.half + u * w.half * 2, w.cz - w.half + v * w.half * 2];
  }
  /** zoom by `factor` (>1 = closer) keeping the point under (u, v) still */
  zoomAt(factor: number, u = 0.5, v = 0.5) {
    const w = this.window();
    const [x, z] = this.toWorld(u, v);
    const half = Math.max(WorldMap.MIN_HALF, Math.min(this.extent * 1.1, w.half / factor));
    this.view = { half, cx: x - (u - 0.5) * half * 2, cz: z - (v - 0.5) * half * 2 };
    Object.assign(this.view, this.window());
  }
  /** drag by a fraction of the canvas */
  panBy(du: number, dv: number) {
    const w = this.window();
    this.view = { half: w.half, cx: w.cx - du * w.half * 2, cz: w.cz - dv * w.half * 2 };
    Object.assign(this.view, this.window());
  }
  centerOn(x: number, z: number, half?: number) {
    const w = this.window();
    this.view = { cx: x, cz: z, half: half ?? Math.min(w.half, 120) };
    Object.assign(this.view, this.window());
  }
  resetView() { this.view = { cx: 0, cz: 0, half: NaN }; }
  /** meters across one canvas pixel at the current zoom */
  get metersPerPx() { return (this.window().half * 2) / this.size; }

  // sharper terrain for the zoomed-in window (the whole-map image is too coarse up close)
  private detail = document.createElement('canvas');
  private detailKey = '';
  private detailFor(w: { cx: number; cz: number; half: number }, waterLevel: number): HTMLCanvasElement | null {
    const key = `${w.cx.toFixed(1)}|${w.cz.toFixed(1)}|${w.half.toFixed(1)}|${waterLevel.toFixed(2)}`;
    if (key === this.detailKey) return this.detail;
    const N = 200, step = (w.half * 2) / (N - 1);
    const h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = peekHeight(w.cx - w.half + i * step, w.cz - w.half + j * step);
    this.detail.width = this.detail.height = N;
    this.detail.getContext('2d')!.putImageData(paintParchment(h, N, waterLevel, biomeGrid(w.cx - w.half, w.cz - w.half, step, N)), 0, 0);
    this.detailKey = key;
    return this.detail;
  }

  /**
   * Paints the map panel for the current view. `sharp` re-samples the terrain for the zoomed window
   * (skipped while the player is dragging, so dragging stays smooth).
   */
  draw(target: HTMLCanvasElement, waterLevel: number, player: { x: number; z: number; yaw: number }, markers: MapMarker[], discovered: Set<string>, sharp = true, explored?: Explored) {
    const ctx = target.getContext('2d')!;
    this.fit(player.x, player.z, discovered, explored);
    target.width = target.height = this.size;
    const w = this.window();
    const kpm = this.size / (w.half * 2); // canvas px per meter
    const P = (x: number, z: number): [number, number] => [(x - (w.cx - w.half)) * kpm, (z - (w.cz - w.half)) * kpm];
    // open sea beyond the painted area, then the whole-map chart, then (zoomed in) the sharp window on top
    ctx.fillStyle = 'rgb(106, 166, 148)'; ctx.fillRect(0, 0, this.size, this.size);
    ctx.imageSmoothingEnabled = true;
    const E = this.extent, [ox, oz] = P(-E, -E);
    ctx.drawImage(this.terrainCanvas(waterLevel), ox, oz, E * 2 * kpm, E * 2 * kpm);
    if (sharp && w.half < E * 0.6) { const d = this.detailFor(w, waterLevel); if (d) ctx.drawImage(d, 0, 0, this.size, this.size); }
    // chart lines, little waves on deep water, trails as inked dashes
    const rose = { x: 82, y: 86, r: 50 };
    drawRhumbs(ctx, this.size, rose.x, rose.y);
    drawWaves(ctx, this.size, kpm, w.cx - w.half, w.cz - w.half, (x, z) => peekHeight(x, z) < waterLevel - 2.2 && peekHeight(x + 6, z) < waterLevel - 1.5 && peekHeight(x - 6, z) < waterLevel - 1.5);
    ctx.strokeStyle = 'rgba(92, 62, 34, .8)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const p of PATHS) { ctx.beginPath(); p.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) ctx.lineTo(px, pz); else ctx.moveTo(px, pz); }); ctx.stroke(); }
    ctx.setLineDash([]);
    // the illustrations: trees, pines, mountains, dunes (they fade away when zoomed right in), the volcano, a ship
    const x0 = w.cx - w.half, z0 = w.cz - w.half;
    drawIcons(ctx, this.size, kpm, x0, z0, waterLevel, (x, z) => ({ h: peekHeight(x, z), b: mapBiomeAt(x, z) }), Math.min(1, Math.max(0, (1.8 - kpm) / 0.9)));
    { const [vx, vy] = P(VOLCANO.x, VOLCANO.z); drawVolcano(ctx, vx, vy + VOLCANO.r * kpm * 0.35, Math.min(70, Math.max(16, VOLCANO.r * kpm * 0.75))); }
    { const [sx, sy] = P(150, 560); drawShip(ctx, sx, sy, Math.min(26, Math.max(9, 40 * kpm))); }
    // clouds over what nobody has explored yet
    if (explored) drawClouds(ctx, this.size, kpm, x0, z0, explored);
    drawCompassRose(ctx, rose.x, rose.y, rose.r);
    drawScale(ctx, 34, this.size - 34, kpm);
    // the paper: aged, stained, cut to a torn and scorched sheet (names and pins go on top, in fresh ink)
    ageChart(ctx, this.size);
    // regions (no name is written over another: far away, the first ones win)
    ctx.textAlign = 'center';
    const placed: [number, number, number][] = []; // names already written (x, y, half width)
    const free = (x: number, y: number, hw: number) => !placed.some(([px, py, pw]) => Math.abs(py - y) < 20 && Math.abs(px - x) < pw + hw);
    for (const r of REGIONS) {
      const [px, pz] = P(r.center[0], r.center[1]);
      const known = discovered.has(r.id);
      const text = known ? r.name : '???', fs = kpm < 0.12 ? 15 : 18, hw = text.length * fs * 0.27;
      if (!free(px, pz - 14, hw)) continue;
      placed.push([px, pz - 14, hw]);
      inkLabel(ctx, text, px, pz - 14, fs, !known);
    }
    // the hand-drawn lands of the continent, once visited (big calligraphic names), and the sea around the island
    for (const r of [VOLCANO, ...KNOWN_REGIONS, LAKE, RIVER]) {
      if (!discovered.has(r.id)) continue;
      const small = r === RIVER || r === LAKE;
      if (small && kpm < 0.16) continue; // the lake and the river only when zoomed in a little
      const at: [number, number] = r === RIVER ? RIVER.path[4] : r === VOLCANO ? [VOLCANO.x, VOLCANO.z + VOLCANO.r * 0.55] : r === LAKE ? [LAKE.x, LAKE.z] : 'line' in r && r.line ? r.line[2] : [(r as { x: number }).x, (r as { z: number }).z];
      const [px, pz] = P(at[0], at[1]);
      const fs = small ? 15 : kpm < 0.12 ? 16 : 19, hw = r.name.length * fs * 0.27;
      if (!free(px, pz, hw)) continue;
      placed.push([px, pz, hw]);
      inkLabel(ctx, r.name, px, pz, fs);
    }
    { const [sx, sy] = P(380, 1250); inkLabel(ctx, 'Mar das Marés', sx, sy, 18, true); }
    // procedural islands the player has set foot on
    for (const s of discoveredIsles(discovered)) {
      const [px, pz] = P(s.x, s.z);
      inkLabel(ctx, s.name, px, pz - s.radius * kpm - 6, 15);
    }
    // camp
    const [cx, cz] = P(POI.campfire[0], POI.campfire[1]);
    // campfire marker: a small painted flame
    ctx.save(); ctx.translate(cx, cz);
    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(9, -2, 6, 6); ctx.quadraticCurveTo(0, 10, -6, 6); ctx.quadraticCurveTo(-9, -2, 0, -11); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(4, 2, 2.5, 6); ctx.lineTo(-2.5, 6); ctx.quadraticCurveTo(-4, 2, 0, -3); ctx.fill();
    ctx.restore();
    // markers — pins that would sit on top of each other slide sideways, labels that would overlap stack downwards
    const pins: [number, number][] = [];
    const labels: [number, number, number][] = [];
    ctx.font = '800 12px Nunito, "Segoe UI", sans-serif';
    const label = (text: string, x: number, y: number) => {
      if (!text) return;
      const w = ctx.measureText(text).width;
      for (let guard = 0; guard < 8 && labels.some(([lx, ly, lw]) => Math.abs(ly - y) < 13 && Math.abs(lx - x) < (lw + w) / 2 + 4); guard++) y += 13;
      labels.push([x, y, w]);
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(241,226,189,0.85)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = 'rgb(74,52,32)'; ctx.fillText(text, x, y);
    };
    for (const m of markers) {
      let [px, pz] = P(m.x, m.z);
      for (let guard = 0; guard < 6 && pins.some(([x, y]) => Math.hypot(x - px, y - pz) < 22); guard++) px += 24;
      pins.push([px, pz]);
      if (m.glyph) {
        drawGlyphPin(ctx, px, pz, m.glyph, m.color, 12);
        ctx.font = '800 12px Nunito, "Segoe UI", sans-serif';
        label(m.label, px, pz + 26);
        continue;
      }
      if (m.icon) {
        drawPin(ctx, px, pz, m.icon, m.color, 15);
        ctx.font = '800 12px Nunito, "Segoe UI", sans-serif';
        label(m.label, px, pz + 30);
        continue;
      }
      ctx.fillStyle = m.color; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, pz - 10); ctx.lineTo(px + 7, pz); ctx.lineTo(px, pz + 10); ctx.lineTo(px - 7, pz); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '800 12px Nunito, "Segoe UI", sans-serif';
      label(m.label, px, pz + 24);
    }
    // player arrow
    const [ppx, ppz] = P(player.x, player.z);
    ctx.save(); ctx.translate(ppx, ppz); ctx.rotate(-player.yaw + Math.PI);
    ctx.fillStyle = '#e2604a'; ctx.strokeStyle = 'rgb(74,52,32)'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
