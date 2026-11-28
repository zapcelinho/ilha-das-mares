import { heightAt } from '../world/terrain';
import { POI, REGIONS, WORLD, PATHS } from '../world/layout';

/** Painted world map: terrain rendered once, water level + markers redrawn on open. */
export class WorldMap {
  private base: HTMLCanvasElement;
  private size = 720;
  private extent = WORLD.half; // meters from center shown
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
      h[j * N + i] = heightAt(-this.extent + (i / (N - 1)) * this.extent * 2, -this.extent + (j / (N - 1)) * this.extent * 2);
    }
    return (this.heights = h);
  }
  toPx(x: number, z: number) { return [((x + this.extent) / (this.extent * 2)) * this.size, ((z + this.extent) / (this.extent * 2)) * this.size]; }

  draw(target: HTMLCanvasElement, waterLevel: number, player: { x: number; z: number; yaw: number }, markers: { x: number; z: number; label: string; color: string }[], discovered: Set<string>) {
    const N = 240;
    const h = this.ensureHeights();
    const g = this.base.getContext('2d')!;
    const img = g.createImageData(N, N);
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
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N;
    tmp.getContext('2d')!.putImageData(img, 0, 0);
    const ctx = target.getContext('2d')!;
    target.width = target.height = this.size;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tmp, 0, 0, this.size, this.size);
    // paper vignette
    const grad = ctx.createRadialGradient(this.size / 2, this.size / 2, this.size * 0.3, this.size / 2, this.size / 2, this.size * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(36,29,54,0.55)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, this.size, this.size);
    // paths
    ctx.strokeStyle = 'rgba(150,100,60,0.75)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    for (const p of PATHS) { ctx.beginPath(); p.forEach(([x, z], i) => { const [px, pz] = this.toPx(x, z); if (i) ctx.lineTo(px, pz); else ctx.moveTo(px, pz); }); ctx.stroke(); }
    ctx.setLineDash([]);
    // regions
    ctx.textAlign = 'center';
    for (const r of REGIONS) {
      const [px, pz] = this.toPx(r.center[0], r.center[1]);
      const known = discovered.has(r.id);
      ctx.font = 'italic 17px "Palatino Linotype", Georgia, serif';
      ctx.fillStyle = known ? 'rgba(36,29,54,0.9)' : 'rgba(36,29,54,0.35)';
      ctx.fillText(known ? r.name : '???', px, pz - 14);
    }
    // camp
    const [cx, cz] = this.toPx(POI.campfire[0], POI.campfire[1]);
    // campfire marker: a small painted flame
    ctx.save(); ctx.translate(cx, cz);
    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.quadraticCurveTo(9, -2, 6, 6); ctx.quadraticCurveTo(0, 10, -6, 6); ctx.quadraticCurveTo(-9, -2, 0, -11); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(4, 2, 2.5, 6); ctx.lineTo(-2.5, 6); ctx.quadraticCurveTo(-4, 2, 0, -3); ctx.fill();
    ctx.restore();
    // markers
    for (const m of markers) {
      const [px, pz] = this.toPx(m.x, m.z);
      ctx.fillStyle = m.color; ctx.strokeStyle = '#fff8ef'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px, pz - 10); ctx.lineTo(px + 7, pz); ctx.lineTo(px, pz + 10); ctx.lineTo(px - 7, pz); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#241d36'; ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.fillText(m.label, px, pz + 24);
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
