// The skill tree as a constellation: a night sky with the explorer (live, from the studio) in the middle and the
// three branches winding out of it like star paths. Learned stars light up in their branch colour and their path
// glows; the next learnable star pulses. Drag to move, wheel / pinch / + − to zoom, arrows (or WASD) to hop between
// stars, E / Enter to learn. Pure layout and navigation live in exported functions (tested in tests/skills.test.ts).
import { ABILITIES, BRANCHES, SKILL_TREE, type Branch, type SkillNode, type SkillTree } from '../gameplay/skills';
import { GLYPHS, glyph, type GlyphName } from './glyphs';
import { rng } from '../core/math';

/** branch direction from the centre (radians, screen space: y grows downwards) */
const BRANCH_ANGLE: Record<Branch, number> = { magia: -Math.PI / 2, distancia: Math.PI / 6, combate: (5 * Math.PI) / 6 };
const R0 = 150, STEP = 92;
const CORE = 96; // radius of the glowing circle around the explorer

export interface StarPos { id: string; branch: Branch; tier: number; x: number; y: number; r: number }

/** how each branch bends as it grows: the side branches rise and mirror each other, magic zigzags straight up */
const BRANCH_BEND: Record<Branch, number> = { magia: 0, combate: 0.075, distancia: -0.075 };

/** Where every skill sits: each branch winds outwards from the explorer, one ring per tier (a mirrored "Y"). */
export function constellationLayout(): StarPos[] {
  return SKILL_TREE.map((s) => {
    const zig = (s.tier % 2 ? -1 : 1) * (s.branch === 'magia' ? 0.07 : 0.035);
    const a = BRANCH_ANGLE[s.branch] + (s.tier - 1) * BRANCH_BEND[s.branch] + zig;
    const rad = R0 + (s.tier - 1) * STEP;
    return { id: s.id, branch: s.branch, tier: s.tier, x: Math.cos(a) * rad, y: Math.sin(a) * rad, r: s.ability ? 38 : 32 };
  });
}

/** The star to hop to from `from` when pressing towards (dx, dy): the nearest one roughly in that direction. */
export function neighborStar(stars: StarPos[], from: string, dx: number, dy: number): string | null {
  const a = stars.find((s) => s.id === from);
  if (!a) return stars[0]?.id ?? null;
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  let best: string | null = null, bestScore = Infinity;
  for (const s of stars) {
    if (s.id === a.id) continue;
    const vx = s.x - a.x, vy = s.y - a.y, d = Math.hypot(vx, vy);
    const cos = (vx * ux + vy * uy) / d;
    if (cos < 0.35) continue; // not in that direction
    const score = d * (2 - cos); // close and well aligned wins
    if (score < bestScore) { bestScore = score; best = s.id; }
  }
  return best;
}

export interface SkillTreeHost {
  skills: SkillTree;
  level(): number;
  fragments(): number;
  learn(id: string): void;
  resetSkills(): void;
  resetBlocker(): string | null;
  uiClick(): void;
  attachBody(canvas: HTMLCanvasElement | null): void;
  /** re-render the whole panel (after learning / resetting) */
  refresh(): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function svgGlyph(name: GlyphName, size: number, color: string) {
  const g: { d: string; fill?: string } = GLYPHS[name];
  const h = size / 2;
  return `<svg x="${-h}" y="${-h}" width="${size}" height="${size}" viewBox="0 0 24 24" overflow="visible"><path d="${g.d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${g.fill ? `<path d="${g.fill}" fill="${color}"/>` : ''}</svg>`;
}

/** a fixed field of background stars (world space, so they drift with the view) */
const STARS = (() => {
  const r = rng(7);
  const out: string[] = [];
  for (let i = 0; i < 300; i++) {
    const x = (r() * 2 - 1) * 1100, y = (r() * 2 - 1) * 900, s = 0.5 + r() * r() * 2.2;
    const tw = r() < 0.18 ? ` class="tw" style="animation-delay:${(r() * 4).toFixed(2)}s"` : '';
    out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(2)}" opacity="${(0.25 + r() * 0.6).toFixed(2)}"${tw}/>`);
  }
  return out.join('');
})();

export class SkillTreeView {
  private stars = constellationLayout();
  selected: string | null = null;
  private justLearned: string | null = null;
  // view: centre of the screen in world units and the zoom; null until the first fit
  private cx = 0; private cy = 0; private scale = 0;
  private touched = false; // the player moved/zoomed: don't refit on resize
  private root: HTMLElement | null = null;
  private world: SVGGElement | null = null;
  private hero: HTMLCanvasElement | null = null;
  private cleanup: (() => void) | null = null;

  constructor(private host: SkillTreeHost) {}

  /** builds the constellation inside `box` (the panel body); safe to call again after every refresh */
  mount(box: HTMLElement) {
    this.cleanup?.();
    const t = this.host.skills, lvl = this.host.level(), frags = this.host.fragments();
    if (!this.selected) this.selected = (SKILL_TREE.find((s) => !t.has(s.id) && !t.blocker(s, lvl, frags)) ?? SKILL_TREE[0]).id;
    box.innerHTML = `<div class="sky">
      <svg class="sky-svg" aria-label="Árvore de habilidades"><defs>
        <filter id="sky-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
        <radialGradient id="sky-core"><stop offset="0" stop-color="#fff4dc" stop-opacity=".55"/><stop offset=".55" stop-color="#b7a6d6" stop-opacity=".22"/><stop offset="1" stop-color="#b7a6d6" stop-opacity="0"/></radialGradient>
      </defs><g class="sky-world">${this.drawWorld()}</g></svg>
      <canvas class="sky-hero" title="Arraste para girar"></canvas>
      <div class="sky-points ui-plate">${this.pointsHtml()}</div>
      <div class="sky-card ui-plate" aria-live="polite">${this.cardHtml()}</div>
      <div class="sky-zoom"><button class="mz" data-z="in" title="Aproximar (+)">+</button><button class="mz" data-z="out" title="Afastar (−)">−</button><button class="mz" data-z="fit" title="Ver tudo (0)">${glyph('mapa')}</button></div>
      <div class="sky-hint"><span class="kbd">Setas</span> trocar · <span class="kbd">E</span> aprender · arraste para mover · roda para aproximar</div>
    </div>`;
    this.root = box.querySelector('.sky')!;
    this.world = box.querySelector('.sky-world')!;
    this.hero = box.querySelector('.sky-hero')!;
    this.host.attachBody(this.hero);
    this.justLearned = null;
    this.cleanup = this.wire(box);
    this.apply(false);
  }

  // ---------------- drawing ----------------
  private state(s: SkillNode): 'learned' | 'ready' | 'locked' {
    const t = this.host.skills;
    if (t.has(s.id)) return 'learned';
    return t.blocker(s, this.host.level(), this.host.fragments()) ? 'locked' : 'ready';
  }

  private drawWorld() {
    const t = this.host.skills;
    const pos = new Map(this.stars.map((p) => [p.id, p]));
    let rings = '', paths = '', nodes = '', labels = '', marks = '';
    for (let i = 0; i < 5; i++) rings += `<circle class="sky-orbit" r="${R0 + i * STEP}"/>`;
    for (const b of Object.keys(BRANCHES) as Branch[]) {
      const br = BRANCHES[b], a = BRANCH_ANGLE[b];
      // the branch's sign, very faint, in the sky behind its stars
      const wx = Math.cos(a + 0.3) * 360, wy = Math.sin(a + 0.3) * 360;
      marks += `<g transform="translate(${wx.toFixed(0)} ${wy.toFixed(0)})" opacity=".07">${svgGlyph(br.icon, 240, br.color)}</g>`;
      const chain = SKILL_TREE.filter((s) => s.branch === b).sort((x, y) => x.tier - y.tier);
      // path: from the explorer's circle to each star in turn
      let px = Math.cos(a) * CORE, py = Math.sin(a) * CORE, prevLit = true;
      for (const s of chain) {
        const p = pos.get(s.id)!, lit = t.has(s.id), st = this.state(s);
        const mx = (px + p.x) / 2, my = (py + p.y) / 2, nx = -(p.y - py) * 0.12, ny = (p.x - px) * 0.12;
        const d = `M${px.toFixed(1)} ${py.toFixed(1)} Q${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        const cls = prevLit && lit ? 'lit' : prevLit && st === 'ready' ? 'next' : 'dim';
        if (cls === 'lit') paths += `<path d="${d}" class="sky-path glow" stroke="${br.color}" filter="url(#sky-glow)"/>`;
        paths += `<path d="${d}" class="sky-path ${cls}" stroke="${cls === 'dim' ? '' : br.color}"/>`;
        px = p.x; py = p.y; prevLit = lit;
      }
      // branch name past its last star, reading outwards (left branch right-aligned, right branch left-aligned)
      const last = pos.get(chain[chain.length - 1].id)!;
      const side = Math.abs(last.x) < 80 ? 0 : Math.sign(last.x);
      const lx = last.x + side * (last.r + 26), ly = side ? last.y - 4 : last.y - last.r - 52;
      const anchor = side < 0 ? 'end' : side > 0 ? 'start' : 'middle';
      const learned = chain.filter((s) => t.has(s.id)).length;
      labels += `<g class="sky-label" transform="translate(${lx.toFixed(0)} ${ly.toFixed(0)})" style="--bc:${br.color}" text-anchor="${anchor}">
        <text class="sky-label-name" y="0">${esc(br.name)}</text><text class="sky-label-sub" y="22">${learned} de ${chain.length} · ${esc(br.desc)}</text></g>`;
    }
    for (const s of SKILL_TREE) {
      const p = pos.get(s.id)!, br = BRANCHES[s.branch], st = this.state(s), sel = s.id === this.selected;
      const icon = st === 'learned' ? '#fff8ec' : st === 'ready' ? br.color : 'rgba(225, 215, 250, .5)';
      const badge = st === 'learned'
        ? `<g class="sky-badge ok" transform="translate(${p.r * 0.72} ${p.r * 0.72})"><circle r="11"/>${svgGlyph('check', 14, '#3e3354')}</g>`
        : `<g class="sky-badge" transform="translate(${p.r * 0.72} ${p.r * 0.72})"><circle r="11"/><text y="4.5">${s.cost}</text></g>`;
      nodes += `<g class="star ${st}${sel ? ' sel' : ''}${s.id === this.justLearned ? ' burst' : ''}${s.ability ? ' ability' : ''}" data-star="${s.id}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})" style="--bc:${br.color}" tabindex="-1">
        <circle class="star-glow" r="${p.r + 16}"/>
        ${sel ? `<circle class="star-sel" r="${p.r + 11}"/>` : ''}
        <circle class="star-body" r="${p.r}"/>
        ${s.ability ? `<circle class="star-inner" r="${p.r - 7}"/>` : ''}
        ${svgGlyph(s.icon, p.r * 0.95, icon)}
        ${badge}
        <circle class="star-hit" r="${p.r + 10}"/>
      </g>`;
    }
    return `<g class="sky-bg">${STARS}</g>${marks}${rings}<circle class="sky-core" r="${CORE + 70}" fill="url(#sky-core)"/><circle class="sky-core-ring" r="${CORE}"/>${paths}${labels}${nodes}`;
  }

  private pointsHtml() {
    const t = this.host.skills, lvl = this.host.level(), frags = this.host.fragments(), why = this.host.resetBlocker();
    return `<div class="sky-pts"><b>${t.available(lvl)}</b><span>ponto${t.available(lvl) === 1 ? '' : 's'}<br><small>nível ${lvl} · ${frags} fragmento${frags === 1 ? '' : 's'} do céu</small></span></div>
      <button class="btn ghost sky-reset" ${why ? 'disabled' : ''} title="${esc(why ?? 'Devolve todos os pontos')}">Refazer (${t.resetCost()} conchas)</button>`;
  }

  private cardHtml() {
    const s = SKILL_TREE.find((n) => n.id === this.selected);
    if (!s) return '';
    const br = BRANCHES[s.branch], st = this.state(s);
    const block = this.host.skills.blocker(s, this.host.level(), this.host.fragments());
    const ab = s.ability ? ABILITIES[s.ability] : null;
    const tags = [ab ? `Habilidade ativa · tecla <span class="kbd">${ab.key}</span>` : 'Melhoria permanente', `${s.cost} ponto${s.cost > 1 ? 's' : ''}`,
      s.needs?.fragmento ? `${s.needs.fragmento} fragmento do céu` : ''].filter(Boolean).join(' · ');
    const action = st === 'learned' ? `<div class="sky-status ok">${glyph('check')} Já aprendida</div>`
      : block ? `<div class="sky-status no">${esc(block)}</div>`
      : `<button class="btn primary sky-learn">Aprender <span class="kbd">E</span></button>`;
    return `<div class="sky-branch" style="--bc:${br.color}">${glyph(br.icon)} ${esc(br.name)} · nível ${s.tier}</div>
      <div class="sky-name">${esc(s.name)}</div>
      <div class="sky-tags">${tags}</div>
      <p class="sky-desc">${esc(s.desc)}</p>${action}`;
  }

  // ---------------- view (pan / zoom) ----------------
  /** the stars' bounding box (with room for their rings and the branch names) */
  private bounds() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of this.stars) { x0 = Math.min(x0, s.x); y0 = Math.min(y0, s.y); x1 = Math.max(x1, s.x); y1 = Math.max(y1, s.y); }
    // the side branches' names sit past their last star, the top one above it; the bottom keeps clear of the zoom/hint bar
    const mx = 290, top = 130, bottom = 150;
    return { x0: x0 - mx, y0: y0 - top, x1: x1 + mx, y1: y1 + bottom };
  }
  private fitScale() {
    if (!this.root) return 1;
    const b = this.bounds();
    return Math.min(this.root.clientWidth / (b.x1 - b.x0), this.root.clientHeight / (b.y1 - b.y0));
  }
  private fit() {
    const b = this.bounds();
    this.scale = this.fitScale();
    this.cx = (b.x0 + b.x1) / 2; this.cy = (b.y0 + b.y1) / 2;
  }
  private clampScale() {
    const min = this.fitScale() * 0.75, max = this.fitScale() * 3;
    this.scale = Math.min(max, Math.max(min, this.scale));
  }
  /** writes the transform to the stars and keeps the explorer canvas on the centre */
  private apply(smooth: boolean) {
    if (!this.root || !this.world || !this.hero) return;
    if (!this.scale) this.fit();
    const w = this.root.clientWidth, h = this.root.clientHeight, s = this.scale;
    const tx = w / 2 - this.cx * s, ty = h / 2 - this.cy * s;
    this.root.classList.toggle('smooth', smooth);
    this.world.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    const hw = 168 * s, hh = 212 * s; // the explorer stands in the glowing circle
    this.hero.style.width = `${hw}px`; this.hero.style.height = `${hh}px`;
    this.hero.style.transform = `translate(${tx - hw / 2}px, ${ty - hh * 0.55}px)`;
  }
  private zoomAt(f: number, sx?: number, sy?: number) {
    if (!this.root) return;
    const w = this.root.clientWidth, h = this.root.clientHeight;
    const px = sx ?? w / 2, py = sy ?? h / 2;
    const wx = this.cx + (px - w / 2) / this.scale, wy = this.cy + (py - h / 2) / this.scale;
    this.scale *= f; this.clampScale();
    this.cx = wx - (px - w / 2) / this.scale; this.cy = wy - (py - h / 2) / this.scale;
    this.touched = true;
  }

  // ---------------- actions ----------------
  private select(id: string, center: boolean) {
    if (id === this.selected) return;
    this.selected = id; this.host.uiClick();
    if (center) {
      const p = this.stars.find((s) => s.id === id)!;
      // only if the star went out of the clear area (the detail card covers the right side): nudge the view just enough
      const w = this.root!.clientWidth, h = this.root!.clientHeight, s = this.scale;
      const sx = w / 2 + (p.x - this.cx) * s, sy = h / 2 + (p.y - this.cy) * s;
      const x0 = w * 0.08, x1 = w * 0.58, y0 = h * 0.12, y1 = h * 0.88;
      const nx = sx < x0 ? sx - x0 : sx > x1 ? sx - x1 : 0, ny = sy < y0 ? sy - y0 : sy > y1 ? sy - y1 : 0;
      if (nx || ny) { this.cx += nx / s; this.cy += ny / s; this.touched = true; }
    }
    this.redraw(true);
  }
  private learn() {
    const s = SKILL_TREE.find((n) => n.id === this.selected);
    if (!s || this.state(s) !== 'ready') return;
    this.justLearned = s.id;
    this.host.learn(s.id);
    this.host.refresh();
  }
  /** cheap refresh (selection change): redraw stars and card, keep everything else */
  private redraw(smooth: boolean) {
    if (!this.root || !this.world) return;
    this.world.innerHTML = this.drawWorld();
    this.root.querySelector('.sky-card')!.innerHTML = this.cardHtml();
    this.root.querySelector('.sky-learn')?.addEventListener('click', () => this.learn());
    this.apply(smooth);
  }

  // ---------------- input ----------------
  private wire(box: HTMLElement) {
    const root = this.root!, svg = root.querySelector('.sky-svg') as SVGSVGElement;
    const offs: (() => void)[] = [];
    const on = <K extends keyof HTMLElementEventMap>(el: EventTarget, ev: K | string, fn: (e: any) => void, opt?: AddEventListenerOptions) => {
      el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt));
    };
    // drag to move (one finger / mouse), pinch to zoom (two fingers); a press that barely moves is a tap on a star
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch0 = 0, scale0 = 0;
    on(svg, 'pointerdown', (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
      try { svg.setPointerCapture(e.pointerId); } catch { /* gone */ }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); scale0 = this.scale; }
    });
    on(svg, 'pointermove', (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) { const r = root.getBoundingClientRect(); this.zoomAt((scale0 * d / pinch0) / this.scale, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); }
        moved += 99;
      } else {
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 6) { this.cx -= dx / this.scale; this.cy -= dy / this.scale; this.touched = true; root.classList.add('dragging'); }
      }
      this.apply(false);
    });
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      root.classList.remove('dragging');
      if (moved <= 6 && pts.size === 0) {
        const star = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest('[data-star]') as SVGGElement | null;
        if (star) this.select(star.dataset.star!, false);
      }
    };
    on(svg, 'pointerup', up); on(svg, 'pointercancel', up);
    on(svg, 'dblclick', (e: MouseEvent) => {
      const star = (e.target as Element).closest('[data-star]') as SVGGElement | null;
      if (star && star.dataset.star === this.selected) this.learn();
    });
    on(root, 'wheel', (e: WheelEvent) => {
      e.preventDefault();
      const r = root.getBoundingClientRect();
      this.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
      this.apply(false);
    }, { passive: false });
    root.querySelectorAll<HTMLButtonElement>('[data-z]').forEach((b) => on(b, 'click', () => {
      this.host.uiClick();
      if (b.dataset.z === 'fit') { this.fit(); this.touched = false; } else this.zoomAt(b.dataset.z === 'in' ? 1.3 : 1 / 1.3);
      this.apply(true);
    }));
    root.querySelector('.sky-learn')?.addEventListener('click', () => this.learn());
    root.querySelector('.sky-reset')?.addEventListener('click', () => { this.host.resetSkills(); this.selected = null; this.host.refresh(); });
    // keyboard: the keys belong to the menu while it is open (game.ts), so arrows and WASD are free
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (!root.isConnected) { this.cleanup?.(); return; }
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
      const d = dir[e.code];
      if (d) { e.preventDefault(); const n = neighborStar(this.stars, this.selected ?? '', d[0], d[1]); if (n) this.select(n, true); return; }
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); this.learn(); return; }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') { this.zoomAt(1.25); this.apply(true); }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') { this.zoomAt(1 / 1.25); this.apply(true); }
      if (e.code === 'Digit0' || e.code === 'Numpad0' || e.code === 'Home') { this.fit(); this.touched = false; this.apply(true); }
    });
    // the panel resizing (window, touch layout): refit unless the player already moved the view
    const ro = new ResizeObserver(() => { if (!this.touched) this.fit(); else this.clampScale(); this.apply(false); });
    ro.observe(box);
    offs.push(() => ro.disconnect());
    return () => { for (const f of offs) f(); this.cleanup = null; };
  }
}
