import { ITEMS, TOOLS, type ItemId, type ToolId } from '../gameplay/items';
import { WHEEL_SLICES, sliceAngle, sliceAt, wheelEntries, type WheelEntry } from '../gameplay/loadout';
import { iconImg } from './icons';

export interface WheelState {
  equipped: ToolId;
  owns: (t: ToolId) => boolean;
  cures: [ItemId, ItemId];
  count: (id: ItemId) => number;
}

const RADIUS = 150; // px from the centre to the middle of each slot
const toolIcon = (t: ToolId) => (t === 'mao' ? iconImg('mao') : ITEMS[t as ItemId].icon);

/**
 * Item wheel (hold F): tools and weapons around a ring, the two healing slots at the bottom. Moving the mouse (or the
 * right stick) points at a slice; letting go of F picks it. On touch, tapping a slice picks it.
 */
export class ItemWheel {
  private root: HTMLElement;
  private slots: HTMLElement[] = [];
  private sector: SVGPathElement;
  private title: HTMLElement;
  private sub: HTMLElement;
  private entries = wheelEntries();
  private state: WheelState | null = null;
  private vx = 0; private vy = 0;
  selected = -1;
  open = false;
  /** touch: a slice was tapped */
  onTap: (e: WheelEntry) => void = () => {};

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'item-wheel';
    this.root.className = 'wheel hidden';
    const size = RADIUS * 2 + 140, c = size / 2;
    // ring + highlighted slice drawn in SVG
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.classList.add('wheel-ring');
    const ring = document.createElementNS(ns, 'circle');
    ring.setAttribute('cx', String(c)); ring.setAttribute('cy', String(c)); ring.setAttribute('r', String(RADIUS));
    ring.classList.add('wheel-band');
    this.sector = document.createElementNS(ns, 'path');
    this.sector.classList.add('wheel-sector');
    svg.append(ring, this.sector);
    for (let i = 0; i < WHEEL_SLICES; i++) {
      // thin dividers between slices
      const a = sliceAngle(i) + Math.PI / WHEEL_SLICES;
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', String(c + Math.cos(a) * (RADIUS - 58))); l.setAttribute('y1', String(c + Math.sin(a) * (RADIUS - 58)));
      l.setAttribute('x2', String(c + Math.cos(a) * (RADIUS + 58))); l.setAttribute('y2', String(c + Math.sin(a) * (RADIUS + 58)));
      l.classList.add('wheel-div');
      svg.append(l);
    }
    this.root.append(svg);
    this.root.style.width = this.root.style.height = `${size}px`;
    for (let i = 0; i < WHEEL_SLICES; i++) {
      const s = document.createElement('div');
      s.className = 'wslot';
      const a = sliceAngle(i);
      s.style.left = `${c + Math.cos(a) * RADIUS}px`;
      s.style.top = `${c + Math.sin(a) * RADIUS}px`;
      s.addEventListener('pointerdown', (e) => {
        if (!this.open) return;
        e.preventDefault(); e.stopPropagation();
        this.select(i);
        this.onTap(this.entries[i]);
      });
      this.root.append(s);
      this.slots.push(s);
    }
    const center = document.createElement('div');
    center.className = 'wheel-center';
    this.title = document.createElement('div'); this.title.className = 'wheel-title';
    this.sub = document.createElement('div'); this.sub.className = 'wheel-sub';
    center.append(this.title, this.sub);
    this.root.append(center);
    host.append(this.root);
    this.sector.setAttribute('d', '');
    this.c = c;
  }
  private c = 0;

  show(state: WheelState) {
    this.state = state;
    this.open = true;
    this.vx = this.vy = 0;
    this.root.classList.remove('hidden');
    this.slots.forEach((s, i) => {
      const e = this.entries[i];
      if (e.kind === 'tool') {
        const owned = state.owns(e.tool);
        s.className = `wslot tool${owned ? '' : ' locked'}${e.tool === state.equipped ? ' current' : ''}`;
        s.innerHTML = `<div class="wicon">${toolIcon(e.tool)}</div><div class="wname">${TOOLS[e.tool].name}</div>`;
      } else {
        const id = state.cures[e.slot], n = state.count(id);
        s.className = `wslot cure${n ? '' : ' empty'}`;
        s.innerHTML = `<div class="wicon">${ITEMS[id].icon}</div><div class="wname">Cura ${e.slot + 1}</div><div class="wcount">${n}</div>`;
      }
    });
    // start on what is in the hand
    this.select(this.entries.findIndex((e) => e.kind === 'tool' && e.tool === state.equipped));
  }

  /** mouse / stick movement while open */
  move(dx: number, dy: number) {
    if (!this.open) return;
    this.vx += dx; this.vy += dy;
    const len = Math.hypot(this.vx, this.vy), max = 90;
    if (len > max) { this.vx *= max / len; this.vy *= max / len; }
    const s = sliceAt(this.vx, this.vy, 30);
    if (s >= 0) this.select(s);
  }
  /** stick held at a direction: point straight at it */
  point(x: number, y: number) {
    if (Math.hypot(x, y) < 0.5) return;
    this.vx = x * 90; this.vy = y * 90;
    this.select(sliceAt(this.vx, this.vy, 1));
  }

  private select(i: number) {
    this.selected = i;
    this.slots.forEach((s, k) => s.classList.toggle('on', k === i));
    if (i < 0 || !this.state) { this.sector.setAttribute('d', ''); this.title.textContent = ''; this.sub.textContent = ''; return; }
    // highlighted slice
    const c = this.c, r0 = RADIUS - 58, r1 = RADIUS + 58, half = Math.PI / WHEEL_SLICES, a = sliceAngle(i);
    const p = (r: number, t: number) => `${(c + Math.cos(t) * r).toFixed(1)} ${(c + Math.sin(t) * r).toFixed(1)}`;
    this.sector.setAttribute('d', `M ${p(r0, a - half)} L ${p(r1, a - half)} A ${r1} ${r1} 0 0 1 ${p(r1, a + half)} L ${p(r0, a + half)} A ${r0} ${r0} 0 0 0 ${p(r0, a - half)} Z`);
    const e = this.entries[i];
    if (e.kind === 'tool') {
      const owned = this.state.owns(e.tool);
      this.title.textContent = TOOLS[e.tool].name;
      this.sub.textContent = owned ? (e.tool === this.state.equipped ? 'na mão' : 'solte para equipar') : 'ainda não fabricado';
    } else {
      const id = this.state.cures[e.slot], n = this.state.count(id);
      this.title.textContent = ITEMS[id].name;
      this.sub.textContent = n ? `solte para usar · ${n} na bolsa` : 'nenhum na bolsa';
    }
  }

  /** closes and returns what was chosen (null = nothing) */
  close(): WheelEntry | null {
    if (!this.open) return null;
    this.open = false;
    this.root.classList.add('hidden');
    return this.selected >= 0 ? this.entries[this.selected] : null;
  }
}
