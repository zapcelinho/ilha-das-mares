import { drawGlyphPin, drawPin, type MapMarker, type WorldMap } from './map';
import { CYCLES } from '../world/cycles';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TAU = Math.PI * 2;
/** biggest possible tide (spring tide), so the dial's sea shows the real range across the moon cycle */
const CYCLES_MAX_AMP = CYCLES.maxAmp;

/**
 * Round minimap (rotates with the camera, player in the middle) plus the day/night dial
 * on its top-right corner and the in-game time above the dial.
 */
export class Minimap {
  private canvas = $<HTMLCanvasElement>('minimap');
  private dial = $<HTMLCanvasElement>('daydial');
  private timeEl = $('mm-time');
  /** meters from the player to the minimap rim */
  radiusM = 70;
  private lastTime = '';
  private lastDialKey = '';

  constructor(private map: WorldMap) {}

  private fit(c: HTMLCanvasElement) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
    return dpr;
  }

  update(o: {
    waterLevel: number; px: number; pz: number; playerYaw: number; camYaw: number;
    markers: MapMarker[]; time: string; hour: number; moonPhase: number; moonName: string; night: number;
    /** tide height in meters (0 = mean sea level), its max amplitude today and whether it is rising */
    tide: number; tideAmp: number; tideRising: boolean; tideName: string;
  }) {
    if (o.time !== this.lastTime) { this.timeEl.textContent = o.time; this.lastTime = o.time; }
    this.drawMap(o);
    const tideTxt = `${o.tideRising ? '▲' : '▼'} ${o.tide >= 0 ? '+' : '−'}${Math.abs(o.tide).toFixed(1).replace('.', ',')} m`;
    if (tideTxt !== this.lastTide) { this.lastTide = tideTxt; this.tideEl.innerHTML = `<b>${o.tideRising ? '▲' : '▼'}</b> ${tideTxt.slice(2)}`; }
    // the dial only changes every few game minutes
    const key = `${o.hour.toFixed(2)}|${o.moonPhase.toFixed(3)}|${o.tide.toFixed(2)}|${o.tideRising}|${this.dial.clientWidth}`;
    if (key !== this.lastDialKey) { this.lastDialKey = key; this.drawDial(o.hour, o.moonPhase, o.night, o.tide / Math.max(0.1, CYCLES_MAX_AMP), o.tideRising); }
    const tip = `${o.tideName} · ${tideTxt.slice(2)}`;
    this.dial.title = o.night > 0.5 ? `Noite · ${o.moonName}\n${tip}` : `Dia\n${tip}`;
    this.tideEl.title = tip;
  }
  private tideEl = $('mm-tide');
  private lastTide = '';

  private drawMap(o: { waterLevel: number; px: number; pz: number; playerYaw: number; camYaw: number; markers: MapMarker[] }) {
    const c = this.canvas;
    this.fit(c);
    const W = c.width, R = W / 2;
    if (!W) return;
    const ctx = c.getContext('2d')!;
    // terrain painted around the player (works anywhere in the endless archipelago)
    const local = this.map.localCanvas(o.px, o.pz, this.radiusM * 1.8, o.waterLevel);
    const k = R / this.radiusM; // meters -> minimap px
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 1, 0, TAU); ctx.clip();
    ctx.fillStyle = '#3e7f9a'; ctx.fillRect(0, 0, W, W);
    // heading-up: rotate so the camera's forward points to the top
    const rot = o.camYaw - Math.PI;
    ctx.translate(R, R); ctx.rotate(rot); ctx.scale(k, k); ctx.translate(local.cx - o.px, local.cz - o.pz);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(local.canvas, -local.half, -local.half, local.half * 2, local.half * 2);
    ctx.restore();

    // soft inner shadow
    const g = ctx.createRadialGradient(R, R, R * 0.6, R, R, R);
    g.addColorStop(0, 'rgba(22,38,34,0)'); g.addColorStop(1, 'rgba(22,38,34,0.45)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(R, R, R, 0, TAU); ctx.fill();

    // markers (clamped to the rim when far away)
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const toScreen = (x: number, z: number) => {
      const dx = (x - o.px) * k, dz = (z - o.pz) * k;
      return [dx * cos - dz * sin, dx * sin + dz * cos];
    };
    const pinR = Math.max(7, W * 0.055);
    for (const m of o.markers) {
      let [sx, sy] = toScreen(m.x, m.z);
      const d = Math.hypot(sx, sy), max = R - pinR - 2;
      const outside = d > max;
      if (outside) { sx *= max / d; sy *= max / d; }
      ctx.globalAlpha = outside ? 0.8 : 1;
      if (m.glyph) drawGlyphPin(ctx, R + sx, R + sy, m.glyph, m.color, (outside ? pinR * 0.7 : pinR) * 0.85);
      else if (m.icon) drawPin(ctx, R + sx, R + sy, m.icon, m.color, outside ? pinR * 0.8 : pinR);
      else {
        ctx.fillStyle = m.color; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = Math.max(1.5, W * 0.01);
        const s = outside ? pinR * 0.7 : pinR * 0.9;
        ctx.beginPath(); ctx.moveTo(R + sx, R + sy - s); ctx.lineTo(R + sx + s * 0.7, R + sy); ctx.lineTo(R + sx, R + sy + s); ctx.lineTo(R + sx - s * 0.7, R + sy); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // player arrow (camera-relative)
    ctx.save(); ctx.translate(R, R); ctx.rotate(o.camYaw - o.playerYaw);
    const a = W * 0.06;
    ctx.fillStyle = '#fff8ef'; ctx.strokeStyle = '#192b27'; ctx.lineWidth = Math.max(1.5, W * 0.012);
    ctx.beginPath(); ctx.moveTo(0, -a * 1.3); ctx.lineTo(a, a); ctx.lineTo(0, a * 0.45); ctx.lineTo(-a, a); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // north on the rim
    const nx = R + (0 * cos - -1 * sin) * (R - W * 0.075), ny = R + (0 * sin + -1 * cos) * (R - W * 0.075);
    ctx.fillStyle = 'rgba(22,38,34,0.85)'; ctx.beginPath(); ctx.arc(nx, ny, W * 0.065, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f6b08f'; ctx.font = `700 ${Math.round(W * 0.075)}px "Nunito Sans", "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }

  /** Day/night dial: the sky window shows the sun by day and the moon (with its phase) by night. */
  private drawDial(hour: number, phase: number, night: number, tideN: number, rising: boolean) {
    const c = this.dial;
    this.fit(c);
    const W = c.width, R = W / 2;
    if (!W) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, W, W);
    const inner = R * 0.78;

    // ornate ring with studs
    const ring = ctx.createLinearGradient(0, 0, 0, W);
    ring.addColorStop(0, '#d9d2e6'); ring.addColorStop(0.5, '#8d86a3'); ring.addColorStop(1, '#4f4866');
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(R, R, R - 1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#263733'; ctx.beginPath(); ctx.arc(R, R, inner + R * 0.05, 0, TAU); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.fillStyle = i % 2 ? '#c9c2d8' : '#f6b08f';
      ctx.beginPath(); ctx.arc(R + Math.cos(a) * R * 0.89, R + Math.sin(a) * R * 0.89, R * 0.06, 0, TAU); ctx.fill();
    }

    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, inner, 0, TAU); ctx.clip();
    // sky colour by hour
    const sky = skyColors(hour);
    const sg = ctx.createLinearGradient(0, R - inner, 0, R + inner);
    sg.addColorStop(0, sky[0]); sg.addColorStop(0.62, sky[1]);
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, W);
    // stars at night
    if (night > 0.05) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * night})`;
      for (let i = 0; i < 14; i++) {
        const sx = R + (hash(i) - 0.5) * inner * 1.8, sy = R - inner + hash(i + 40) * inner * 1.1;
        ctx.beginPath(); ctx.arc(sx, sy, R * (0.012 + hash(i + 90) * 0.02), 0, TAU); ctx.fill();
      }
    }
    // the body travels on a wheel: noon/midnight at the top
    const orbit = inner * 0.55;
    const ang = ((hour - 12) / 24) * TAU; // 0 at noon
    const sunX = R + Math.sin(ang) * orbit, sunY = R + inner * 0.18 - Math.cos(ang) * orbit;
    const moonX = R - Math.sin(ang) * orbit, moonY = R + inner * 0.18 + Math.cos(ang) * orbit;
    // sun
    const sunR = inner * 0.24;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR * 2.2);
    glow.addColorStop(0, 'rgba(255,236,170,0.9)'); glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd866'; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, TAU); ctx.fill();
    // moon with its phase
    drawMoon(ctx, moonX, moonY, inner * 0.3, phase);
    // sea: its surface rises and falls with the tide (tideN in -1..1)
    const t = Math.max(-1, Math.min(1, tideN));
    const hy = R + inner * 0.36 - t * inner * 0.2;
    const sea = ctx.createLinearGradient(0, hy, 0, R + inner);
    sea.addColorStop(0, night > 0.5 ? '#1d3b57' : '#3e9297'); sea.addColorStop(1, night > 0.5 ? '#13243a' : '#2a6f79');
    ctx.fillStyle = sea;
    ctx.beginPath(); ctx.moveTo(0, hy);
    for (let x = 0; x <= W; x += W / 16) ctx.lineTo(x, hy + Math.sin(x / W * TAU * 2 + hour * 3) * W * 0.012);
    ctx.lineTo(W, W); ctx.lineTo(0, W); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, W * 0.014); ctx.stroke();
    // mean-sea-level tick marks on both sides of the window
    const my = R + inner * 0.36;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = Math.max(1, W * 0.012);
    ctx.beginPath(); ctx.moveTo(R - inner, my); ctx.lineTo(R - inner * 0.82, my); ctx.moveTo(R + inner * 0.82, my); ctx.lineTo(R + inner, my); ctx.stroke();
    ctx.restore();
    // red arrow: tide rising (up) or falling (down)
    const ax = R, ay = R + inner * 0.68, s = inner * 0.2;
    ctx.save();
    ctx.fillStyle = '#ff3b30'; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = Math.max(1, W * 0.014); ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = W * 0.03;
    ctx.beginPath();
    if (rising) { ctx.moveTo(ax, ay - s); ctx.lineTo(ax + s, ay + s * 0.55); ctx.lineTo(ax - s, ay + s * 0.55); }
    else { ctx.moveTo(ax, ay + s); ctx.lineTo(ax + s, ay - s * 0.55); ctx.lineTo(ax - s, ay - s * 0.55); }
    ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
    ctx.restore();
    // glass highlight
    const hl = ctx.createLinearGradient(0, R - inner, 0, R);
    hl.addColorStop(0, 'rgba(255,255,255,0.22)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl; ctx.beginPath(); ctx.ellipse(R, R - inner * 0.45, inner * 0.75, inner * 0.45, 0, 0, TAU); ctx.fill();
  }
}

function hash(i: number) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

function skyColors(h: number): [string, string] {
  if (h < 5 || h >= 20) return ['#141a3a', '#3a2f63'];
  if (h < 7) return ['#5a4b8a', '#f2a07a'];
  if (h < 17) return ['#5fb3e6', '#bfe6f5'];
  if (h < 19) return ['#7b5fa8', '#f6a26a'];
  return ['#2b2a5c', '#a86a8a'];
}

/** Moon disc with the lit part for phase p (0 new, 0.5 full; waxing lit on the right). */
function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: number) {
  const lit = '#f4efe0', dark = 'rgba(40,36,70,0.95)';
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.9);
  glow.addColorStop(0, 'rgba(220,225,255,0.45)'); glow.addColorStop(1, 'rgba(220,225,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, TAU); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  const waxing = p < 0.5;
  const c = Math.cos(p * TAU); // 1 new, -1 full
  // lit half
  ctx.fillStyle = lit;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !waxing);
  // terminator ellipse back to the top
  ctx.ellipse(x, y, Math.abs(c) * r, r, 0, Math.PI / 2, -Math.PI / 2, c > 0 ? waxing : !waxing);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.restore();
}
