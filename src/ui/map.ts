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
export interface MapMarker { x: number; z: number; label: string; color: string; icon?: string; glyph?: 'horse' | 'person' }

/** Player-placed map marks (saved with the game). */
export type MarkType = 'interesse' | 'recurso' | 'perigo' | 'base' | 'misterio';
export const MARK_TYPES: Record<MarkType, { icon: string; name: string; color: string }> = {
  interesse: { icon: '⭐', name: 'Interesse', color: '#f6c453' },
  recurso: { icon: '⛏️', name: 'Recursos', color: '#7fc8a9' },
  perigo: { icon: '⚠️', name: 'Perigo', color: '#f2665a' },
  base: { icon: '🏕️', name: 'Base', color: '#f6b08f' },
  misterio: { icon: '❓', name: 'Mistério', color: '#a894c1' },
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

/** Round pin with an emoji, used on the map panel and the minimap. */
export function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, icon: string, color: string, r: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = r * 0.4; ctx.shadowOffsetY = r * 0.12;
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = '#fff8ef'; ctx.stroke();
  ctx.font = `${Math.round(r * 1.1)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icon, x, y + r * 0.06);
  ctx.restore();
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
    // paths
    g.strokeStyle = 'rgba(150,100,60,0.75)'; g.setLineDash([6, 5]); g.lineWidth = 2;
    for (const p of PATHS) { g.beginPath(); p.forEach(([x, z], i) => { const [px, pz] = this.toPx(x, z); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }); g.stroke(); }
    g.setLineDash([]);
    return this.base;
  }

  draw(target: HTMLCanvasElement, waterLevel: number, player: { x: number; z: number; yaw: number }, markers: MapMarker[], discovered: Set<string>) {
    const ctx = target.getContext('2d')!;
    this.fit(player.x, player.z, discovered);
    target.width = target.height = this.size;
    ctx.drawImage(this.terrainCanvas(waterLevel), 0, 0);
    // paper vignette
    const grad = ctx.createRadialGradient(this.size / 2, this.size / 2, this.size * 0.3, this.size / 2, this.size / 2, this.size * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(36,29,54,0.55)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, this.size, this.size);
    // regions
    ctx.textAlign = 'center';
    for (const r of REGIONS) {
      const [px, pz] = this.toPx(r.center[0], r.center[1]);
      const known = discovered.has(r.id);
      ctx.font = 'italic 17px "Palatino Linotype", Georgia, serif';
      ctx.fillStyle = known ? 'rgba(36,29,54,0.9)' : 'rgba(36,29,54,0.35)';
      ctx.fillText(known ? r.name : '???', px, pz - 14);
    }
    // procedural islands the player has set foot on
    for (const s of discoveredIsles(discovered)) {
      const [px, pz] = this.toPx(s.x, s.z);
      ctx.font = 'italic 15px "Palatino Linotype", Georgia, serif';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,227,196,0.7)'; ctx.strokeText(s.name, px, pz - s.radius * this.pxPerMeter - 6);
      ctx.fillStyle = 'rgba(36,29,54,0.9)'; ctx.fillText(s.name, px, pz - s.radius * this.pxPerMeter - 6);
    }
    // camp
    const [cx, cz] = this.toPx(POI.campfire[0], POI.campfire[1]);
    // campfire marker: a small painted flame
    ctx.save(); ctx.translate(cx, cz);
    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(9, -2, 6, 6); ctx.quadraticCurveTo(0, 10, -6, 6); ctx.quadraticCurveTo(-9, -2, 0, -11); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(4, 2, 2.5, 6); ctx.lineTo(-2.5, 6); ctx.quadraticCurveTo(-4, 2, 0, -3); ctx.fill();
    ctx.restore();
    // markers — pins that would sit on top of each other slide sideways, labels that would overlap stack downwards
    const pins: [number, number][] = [];
    const labels: [number, number, number][] = [];
    ctx.font = '600 12px "Segoe UI", sans-serif';
    const label = (text: string, x: number, y: number) => {
      if (!text) return;
      const w = ctx.measureText(text).width;
      for (let guard = 0; guard < 8 && labels.some(([lx, ly, lw]) => Math.abs(ly - y) < 13 && Math.abs(lx - x) < (lw + w) / 2 + 4); guard++) y += 13;
      labels.push([x, y, w]);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(251,227,196,0.85)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = '#241d36'; ctx.fillText(text, x, y);
    };
    for (const m of markers) {
      let [px, pz] = this.toPx(m.x, m.z);
      for (let guard = 0; guard < 6 && pins.some(([x, y]) => Math.hypot(x - px, y - pz) < 22); guard++) px += 24;
      pins.push([px, pz]);
      if (m.glyph) {
        drawGlyphPin(ctx, px, pz, m.glyph, m.color, 12);
        ctx.font = '600 12px "Segoe UI", sans-serif';
        label(m.label, px, pz + 26);
        continue;
      }
      if (m.icon) {
        drawPin(ctx, px, pz, m.icon, m.color, 15);
        ctx.font = '600 12px "Segoe UI", sans-serif';
        label(m.label, px, pz + 30);
        continue;
      }
      ctx.fillStyle = m.color; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, pz - 10); ctx.lineTo(px + 7, pz); ctx.lineTo(px, pz + 10); ctx.lineTo(px - 7, pz); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '600 12px "Segoe UI", sans-serif';
      label(m.label, px, pz + 24);
    }
    // player arrow
    const [ppx, ppz] = this.toPx(player.x, player.z);
    ctx.save(); ctx.translate(ppx, ppz); ctx.rotate(-player.yaw + Math.PI);
    ctx.fillStyle = '#fff8ef'; ctx.strokeStyle = '#241d36'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // compass rose
    ctx.fillStyle = 'rgba(36,29,54,0.8)'; ctx.font = '600 14px serif'; ctx.fillText('N', this.size - 34, 34);
    ctx.beginPath(); ctx.moveTo(this.size - 34, 40); ctx.lineTo(this.size - 29, 58); ctx.lineTo(this.size - 39, 58); ctx.fill();
  }
}
