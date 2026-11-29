import { drawGlyph, type GlyphName } from './glyphs';
import { peekHeight } from '../world/terrain';
import { POI, REGIONS, WORLD, PATHS } from '../world/layout';
import { isleAt } from '../world/archipelago';

/** Meters from the origin to the edge of the map panel right now (it grows as islands are discovered). */
let mapExtent: number = WORLD.half;
export const currentMapExtent = () => mapExtent;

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
  private extent: number = WORLD.half; // meters from center shown
  constructor() {
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = this.size;
  }
  private heights: Float32Array | null = null;
  private ensureHeights() {
    if (this.heights) return this.heights;
    const N = 240;
    const h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      h[j * N + i] = peekHeight(-this.extent + (i / (N - 1)) * this.extent * 2, -this.extent + (j / (N - 1)) * this.extent * 2);
    }
    return (this.heights = h);
  }

  /** Grows the map so the player and every discovered island fit (in 250 m steps, so it rarely re-renders). */
  fit(px: number, pz: number, discovered: Set<string>) {
    let need = Math.max(Math.abs(px), Math.abs(pz)) + 80;
    for (const s of discoveredIsles(discovered)) need = Math.max(need, Math.abs(s.x) + s.radius * 1.3 + 60, Math.abs(s.z) + s.radius * 1.3 + 60);
    const ext = need <= WORLD.half ? WORLD.half : Math.ceil(need / 250) * 250;
    if (ext !== this.extent) {
      this.extent = mapExtent = ext;
      this.heights = null;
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
  /** Painted terrain + trails for a given water level (cached; shared by the map panel and the minimap). */
  terrainCanvas(waterLevel: number): HTMLCanvasElement {
    if (Math.abs(waterLevel - this.terrainWater) < 0.04) return this.base;
    this.terrainWater = waterLevel;
    const N = 240;
    const h = this.ensureHeights();
    const g = this.base.getContext('2d')!;
    const img = paintHeights(h, N, waterLevel);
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
    this.detail.getContext('2d')!.putImageData(paintHeights(h, N, waterLevel), 0, 0);
    this.detailKey = key;
    return this.detail;
  }

  /**
   * Paints the map panel for the current view. `sharp` re-samples the terrain for the zoomed window
   * (skipped while the player is dragging, so dragging stays smooth).
   */
  draw(target: HTMLCanvasElement, waterLevel: number, player: { x: number; z: number; yaw: number }, markers: MapMarker[], discovered: Set<string>, sharp = true) {
    const ctx = target.getContext('2d')!;
    this.fit(player.x, player.z, discovered);
    target.width = target.height = this.size;
    const w = this.window();
    const kpm = this.size / (w.half * 2); // canvas px per meter
    const P = (x: number, z: number): [number, number] => [(x - (w.cx - w.half)) * kpm, (z - (w.cz - w.half)) * kpm];
    // open sea beyond the painted area, then the whole-map image, then (zoomed in) the sharp window on top
    ctx.fillStyle = 'rgb(34,98,142)'; ctx.fillRect(0, 0, this.size, this.size);
    ctx.imageSmoothingEnabled = true;
    const E = this.extent, [ox, oz] = P(-E, -E);
    ctx.drawImage(this.terrainCanvas(waterLevel), ox, oz, E * 2 * kpm, E * 2 * kpm);
    if (sharp && w.half < E * 0.6) { const d = this.detailFor(w, waterLevel); if (d) ctx.drawImage(d, 0, 0, this.size, this.size); }
    // trails (thin dashes at any zoom)
    ctx.strokeStyle = 'rgba(150,100,60,0.75)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    for (const p of PATHS) { ctx.beginPath(); p.forEach(([x, z], i) => { const [px, pz] = P(x, z); if (i) ctx.lineTo(px, pz); else ctx.moveTo(px, pz); }); ctx.stroke(); }
    ctx.setLineDash([]);
    // scale bar (bottom-left)
    {
      const nice = [10, 20, 50, 100, 200, 500, 1000, 2000];
      const meters = nice.find((m) => m * kpm >= 70) ?? 2000;
      const len = meters * kpm, x0 = 22, y0 = this.size - 24;
      ctx.fillStyle = 'rgba(22,38,34,0.75)'; ctx.fillRect(x0 - 8, y0 - 20, len + 16, 30);
      ctx.strokeStyle = '#fbe3c4'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x0, y0 - 4); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0); ctx.lineTo(x0 + len, y0 - 4); ctx.stroke();
      ctx.fillStyle = '#fbe3c4'; ctx.font = '600 11px "Nunito Sans", "Segoe UI", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(meters >= 1000 ? `${meters / 1000} km` : `${meters} m`, x0 + len / 2, y0 - 7);
    }
    // paper vignette
    const grad = ctx.createRadialGradient(this.size / 2, this.size / 2, this.size * 0.3, this.size / 2, this.size / 2, this.size * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(22,38,34,0.55)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, this.size, this.size);
    // regions
    ctx.textAlign = 'center';
    for (const r of REGIONS) {
      const [px, pz] = P(r.center[0], r.center[1]);
      const known = discovered.has(r.id);
      ctx.font = '600 16px Cinzel, Georgia, serif';
      ctx.fillStyle = known ? 'rgba(22,38,34,0.9)' : 'rgba(22,38,34,0.35)';
      ctx.fillText(known ? r.name : '???', px, pz - 14);
    }
    // procedural islands the player has set foot on
    for (const s of discoveredIsles(discovered)) {
      const [px, pz] = P(s.x, s.z);
      ctx.font = '600 14px Cinzel, Georgia, serif';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,227,196,0.7)'; ctx.strokeText(s.name, px, pz - s.radius * kpm - 6);
      ctx.fillStyle = 'rgba(22,38,34,0.9)'; ctx.fillText(s.name, px, pz - s.radius * kpm - 6);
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
    ctx.font = '600 12px "Nunito Sans", "Segoe UI", sans-serif';
    const label = (text: string, x: number, y: number) => {
      if (!text) return;
      const w = ctx.measureText(text).width;
      for (let guard = 0; guard < 8 && labels.some(([lx, ly, lw]) => Math.abs(ly - y) < 13 && Math.abs(lx - x) < (lw + w) / 2 + 4); guard++) y += 13;
      labels.push([x, y, w]);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,227,196,0.85)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = '#192b27'; ctx.fillText(text, x, y);
    };
    for (const m of markers) {
      let [px, pz] = P(m.x, m.z);
      for (let guard = 0; guard < 6 && pins.some(([x, y]) => Math.hypot(x - px, y - pz) < 22); guard++) px += 24;
      pins.push([px, pz]);
      if (m.glyph) {
        drawGlyphPin(ctx, px, pz, m.glyph, m.color, 12);
        ctx.font = '600 12px "Nunito Sans", "Segoe UI", sans-serif';
        label(m.label, px, pz + 26);
        continue;
      }
      if (m.icon) {
        drawPin(ctx, px, pz, m.icon, m.color, 15);
        ctx.font = '600 12px "Nunito Sans", "Segoe UI", sans-serif';
        label(m.label, px, pz + 30);
        continue;
      }
      ctx.fillStyle = m.color; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, pz - 10); ctx.lineTo(px + 7, pz); ctx.lineTo(px, pz + 10); ctx.lineTo(px - 7, pz); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '600 12px "Nunito Sans", "Segoe UI", sans-serif';
      label(m.label, px, pz + 24);
    }
    // player arrow
    const [ppx, ppz] = P(player.x, player.z);
    ctx.save(); ctx.translate(ppx, ppz); ctx.rotate(-player.yaw + Math.PI);
    ctx.fillStyle = '#fff8ef'; ctx.strokeStyle = '#192b27'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // compass rose
    ctx.fillStyle = 'rgba(22,38,34,0.8)'; ctx.font = '700 14px Cinzel, serif'; ctx.fillText('N', this.size - 34, 34);
    ctx.beginPath(); ctx.moveTo(this.size - 34, 40); ctx.lineTo(this.size - 29, 58); ctx.lineTo(this.size - 39, 58); ctx.fill();
  }
}
