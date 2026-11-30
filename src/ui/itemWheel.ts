import { ITEMS, TOOLS, type ItemId, type ToolId } from '../gameplay/items';
import { WHEEL_SLICES, sliceAngle, sliceAt, type WheelSlot } from '../gameplay/loadout';
import { iconImg } from './icons';

export interface WheelState {
  slots: WheelSlot[];
  equipped: ToolId;
  owns: (t: ToolId) => boolean;
  count: (id: ItemId) => number;
}

const RADIUS = 150; // px from the centre to the middle of each slot
const toolIcon = (t: ToolId) => (t === 'mao' ? iconImg('mao') : ITEMS[t as ItemId].icon);

/**
 * Item wheel (hold F): the 8 spaces the player filled in the inventory (Tab), empty ones stay empty. Moving the mouse
 * (or the right stick) points at a space; letting go of F picks it. Back in the middle = cancel (nothing changes).
 * On touch, tapping a space picks it and tapping the middle closes the wheel.
 */
export class ItemWheel {
  private root: HTMLElement;
  private slots: HTMLElement[] = [];
  private sector: SVGPathElement;
  private title: HTMLElement;
  private sub: HTMLElement;
  private state: WheelState | null = null;
  private vx = 0; private vy = 0;
  selected = -1;
  open = false;
  /** touch: a space was tapped (null = the middle: cancel) */
  onTap: (slot: WheelSlot) => void = () => {};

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
        this.onTap(this.state?.slots[i] ?? null);
      });
      this.root.append(s);
      this.slots.push(s);
    }
    const center = document.createElement('div');
    center.className = 'wheel-center';
    this.title = document.createElement('div'); this.title.className = 'wheel-title';
    this.sub = document.createElement('div'); this.sub.className = 'wheel-sub';
    center.append(this.title, this.sub);
    center.addEventListener('pointerdown', (e) => { if (!this.open) return; e.preventDefault(); e.stopPropagation(); this.select(-1); this.onTap(null); });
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
      const e = state.slots[i];
      if (!e) {
        s.className = 'wslot free';
        s.innerHTML = '<div class="wicon"></div><div class="wname">Vazio</div>';
      } else if (e.kind === 'tool') {
        const owned = state.owns(e.tool);
        s.className = `wslot tool${owned ? '' : ' locked'}${e.tool === state.equipped ? ' current' : ''}`;
        s.innerHTML = `<div class="wicon">${toolIcon(e.tool)}</div><div class="wname">${TOOLS[e.tool].name}</div>`;
      } else {
        const n = state.count(e.id);
        s.className = `wslot cure${n ? '' : ' empty'}`;
        s.innerHTML = `<div class="wicon">${ITEMS[e.id].icon}</div><div class="wname">${ITEMS[e.id].name}</div><div class="wcount">${n}</div>`;
      }
    });
    // starts in the middle: letting go right away changes nothing
    this.select(-1);
  }

  /** mouse / stick movement while open */
  move(dx: number, dy: number) {
    if (!this.open) return;
    this.vx += dx; this.vy += dy;
    const len = Math.hypot(this.vx, this.vy), max = 90;
    if (len > max) { this.vx *= max / len; this.vy *= max / len; }
    const s = sliceAt(this.vx, this.vy, 30);
    if (s !== this.selected) this.select(s);
  }
  /** stick held at a direction: point straight at it; let go of the stick = back to the middle */
  point(x: number, y: number) {
    if (Math.hypot(x, y) < 0.5) { this.vx = this.vy = 0; if (this.selected !== -1) this.select(-1); return; }
    this.vx = x * 90; this.vy = y * 90;
    this.select(sliceAt(this.vx, this.vy, 1));
  }

  private select(i: number) {
    this.selected = i;
    this.slots.forEach((s, k) => s.classList.toggle('on', k === i));
    this.root.classList.toggle('cancel', i < 0);
    if (i < 0 || !this.state) {
      this.sector.setAttribute('d', '');
      this.title.textContent = 'Cancelar';
      this.sub.textContent = 'solte no meio para fechar';
      return;
    }
    // highlighted slice
    const c = this.c, r0 = RADIUS - 58, r1 = RADIUS + 58, half = Math.PI / WHEEL_SLICES, a = sliceAngle(i);
    const p = (r: number, t: number) => `${(c + Math.cos(t) * r).toFixed(1)} ${(c + Math.sin(t) * r).toFixed(1)}`;
    this.sector.setAttribute('d', `M ${p(r0, a - half)} L ${p(r1, a - half)} A ${r1} ${r1} 0 0 1 ${p(r1, a + half)} L ${p(r0, a + half)} A ${r0} ${r0} 0 0 0 ${p(r0, a - half)} Z`);
    const e = this.state.slots[i];
    if (!e) {
      this.title.textContent = 'Espaço vazio';
      this.sub.textContent = 'escolha o que vai aqui no inventário (Tab)';
    } else if (e.kind === 'tool') {
      const owned = this.state.owns(e.tool);
      this.title.textContent = TOOLS[e.tool].name;
      this.sub.textContent = owned ? (e.tool === this.state.equipped ? 'na mão' : 'solte para equipar') : 'você não tem mais';
    } else {
      const n = this.state.count(e.id);
      this.title.textContent = ITEMS[e.id].name;
      this.sub.textContent = n ? `solte para usar · ${n} na bolsa` : 'nenhum na bolsa';
    }
  }

  /** closes and returns what was chosen (null = cancelled, or an empty space) */
  close(): WheelSlot {
    if (!this.open) return null;
    this.open = false;
    this.root.classList.add('hidden');
    return this.selected >= 0 ? (this.state?.slots[this.selected] ?? null) : null;
  }
}
