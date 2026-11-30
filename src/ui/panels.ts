import { ITEMS, RECIPES, TOOLS, type ItemId, type ToolId } from '../gameplay/items';
import { iconImg } from './icons';
import { glyph } from './glyphs';
import type { Inventory } from '../gameplay/inventory';
import { SKILL_NAMES, xpForLevel, type Progression, type Skill } from '../gameplay/progression';
import { QUALITY, type QualityLevel, type Settings } from '../config/settings';
import { MARK_TYPES, type MapMark, type MarkType, type WorldMap } from './map';
import type { SkillTree } from '../gameplay/skills';
import { SkillTreeView } from './skillTreeView';
import { isCure, sameSlot, sliceAngle, WHEEL_SLICES, type WheelSlot } from '../gameplay/loadout';
import { GOD_HOURS, GOD_PLACES } from '../gameplay/godMode';

const $ = (id: string) => document.getElementById(id)!;
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export type PanelTab = 'inventario' | 'fabricacao' | 'personagem' | 'habilidades' | 'mapa' | 'config' | 'controles' | 'pausa' | 'deus';

export interface PanelHost {
  inv: Inventory;
  prog: Progression;
  settings: Settings;
  craft(recipeIdx: number): void;
  use(id: ItemId): void;
  drawMap(canvas: HTMLCanvasElement, sharp?: boolean): void;
  /** the map panel's view (zoom and drag) */
  worldMap: WorldMap;
  applySettings(): void;
  resume(): void;
  save(): void;
  toMenu(): void;
  photo(): void;
  fullscreen(): void;
  uiClick(): void;
  stats(): string;
  gpu: string;
  marks(): MapMark[];
  addMark(x: number, z: number, type: MarkType, label: string): void;
  removeMark(id: number): void;
  playerPos(): [number, number];
  playerName(): string;
  /** tool in the hand and the item wheel's 8 spaces */
  loadout(): { equipped: ToolId; wheel: WheelSlot[] };
  /** put something in a wheel space (null = leave it empty) */
  setWheelSlot(i: number, slot: WheelSlot): void;
  owns(t: ToolId): boolean;
  /** the workbench within reach right now (crafting needs one), or null */
  bench(): { portable: boolean } | null;
  /** put the portable workbench you are standing at back in the bag */
  pickUpBench(): void;
  /** the inventory shows the character live on this canvas (null when the tab closes) */
  attachBody(canvas: HTMLCanvasElement | null): void;
  setPlayerName(name: string): void;
  skills: SkillTree;
  fragments(): number;
  learn(id: string): void;
  resetSkills(): void;
  /** null when the reset is allowed, else why not */
  resetBlocker(): string | null;
  /** god mode (testing): the panel's buttons */
  god: {
    giveAll(): void; revealMap(): void; levelUp(): void; heal(): void;
    teleport(x: number, z: number): void; setHour(h: number): void;
  };
}

const CONTROLS: [string, string][] = [
  ['Mover', 'W A S D'], ['Câmera', 'Mouse'], ['Correr', 'Shift'], ['Pular / nadar para cima', 'Espaço'],
  ['Agachar / levantar', 'C'], ['Atacar / coletar com ferramenta', 'Botão esquerdo'], ['Bloquear (aparar no tempo certo)', 'Botão direito'],
  ['Arco: mirar · atirar', 'Segurar botão direito · botão esquerdo'],
  ['Esquivar (rolar)', 'Q'], ['Interagir / coletar', 'E'], ['Conversa: continuar e fechar', 'E'], ['Conversa: escolher uma resposta', 'W / S ou 1–9'], ['Roda de itens: ferramentas, armas e curas', 'Segurar F'], ['Usar a cura 1', 'Toque rápido em F'],
  ['Inventário e roda de itens', 'Tab ou I'], ['Fabricar (perto de uma bancada)', 'E na bancada'], ['Mapa', 'M ou clique no minimapa'], ['Personagem', 'K'], ['Árvore de habilidades', 'J'], ['Chamar o cavalo (assobio)', 'B'], ['Acender / apagar a tocha', 'T'],
  ['Magias: Lume · Cura · Pulso', 'Z · X · C'], ['Golpe giratório · Arremesso', 'R · G'], ['1ª / 3ª pessoa', 'V'], ['Zoom da câmera', 'Roda do mouse'],
  ['Modo foto', 'P'], ['Ocultar HUD', 'H'], ['Menu, configurações e controles (o jogo continua rolando)', 'Esc'], ['Controle (gamepad)', 'Suportado: A pular, X atacar, B esquivar, Y interagir'],
];

export class Panels {
  readonly el = $('panel');
  private tabs = $('panel-tabs');
  private body = $('panel-body');
  private foot = $('panel-foot');
  tab: PanelTab | null = null;
  /** window to return to (Settings / Controls opened from the pause menu go back to it) */
  private back: PanelTab | null = null;
  private box = this.el.querySelector('.panel') as HTMLElement;
  /** the constellation skill tree (keeps its zoom, position and selection between visits) */
  private tree: SkillTreeView;
  constructor(private host: PanelHost) {
    this.tree = new SkillTreeView({
      get skills() { return host.skills; }, level: () => host.prog.level, fragments: () => host.fragments(),
      learn: (id) => host.learn(id), resetSkills: () => host.resetSkills(), resetBlocker: () => host.resetBlocker(),
      uiClick: () => host.uiClick(), attachBody: (c) => host.attachBody(c), refresh: () => this.render(),
    });
  }

  get open() { return this.tab !== null; }

  show(tab: PanelTab) {
    const sub = tab === 'config' || tab === 'controles' || tab === 'deus';
    this.back = sub ? (this.tab === 'pausa' ? 'pausa' : this.back) : null;
    this.tab = tab;
    this.el.classList.remove('hidden');
    this.render();
  }
  /** Esc inside Settings / Controls opened from the pause: back to the pause menu. False when there's nowhere to go back. */
  goBack(): boolean {
    if (!this.back) return false;
    this.show(this.back);
    return true;
  }
  close() {
    this.tab = null;
    this.back = null;
    this.el.classList.add('hidden');
  }

  render() {
    const t = this.tab;
    if (!t) return;
    // Tab: the three character pages; the map, the pause menu and its windows each stand alone
    const TITLES: Partial<Record<PanelTab, string>> = { mapa: 'Mapa', pausa: 'Menu', config: 'Configurações', controles: 'Controles', deus: 'Modo Deus (teste)' };
    const title = TITLES[t];
    this.box.classList.toggle('compact', t === 'pausa');
    this.box.classList.toggle('sub', t === 'config' || t === 'controles' || t === 'deus');
    this.box.classList.toggle('sky-panel', t === 'habilidades');
    if (title) {
      this.tabs.innerHTML = `${this.back ? `<button class="panel-back" id="panel-back" title="Voltar (Esc)">${glyph('voltar')} Voltar</button>` : ''}<div class="panel-title">${title}</div>`;
      document.getElementById('panel-back')?.addEventListener('click', () => { this.host.uiClick(); this.goBack(); });
    } else {
      const tabDefs: [PanelTab, string][] = [['inventario', 'Inventário'], ['fabricacao', 'Fabricação'], ['personagem', 'Personagem'], ['habilidades', 'Habilidades']];
      this.tabs.innerHTML = tabDefs.map(([id, name]) => `<div class="tab ${id === t ? 'active' : ''}" data-tab="${id}">${name}</div>`).join('');
      this.tabs.querySelectorAll<HTMLElement>('.tab').forEach((el) => el.addEventListener('click', () => { this.host.uiClick(); this.show(el.dataset.tab as PanelTab); }));
    }
    this.foot.innerHTML = `<span>${this.back ? 'Esc para voltar' : 'Esc para fechar'}</span><span>${this.host.stats()}</span>`;
    switch (t) {
      case 'inventario': this.renderInventory(); break;
      case 'fabricacao': this.renderCrafting(); break;
      case 'personagem': this.renderCharacter(); break;
      case 'habilidades': this.renderSkills(); break;
      case 'mapa': this.renderMap(); break;
      case 'config': this.renderSettings(); break;
      case 'controles': this.renderControls(); break;
      case 'pausa': this.renderPause(); break;
      case 'deus': this.renderGod(); break;
    }
  }

  /** wheel space being set up in the inventory */
  private wheelSel = 1;

  private renderInventory() {
    const inv = this.host.inv;
    const items = inv.entries();
    const lo = this.host.loadout();
    const onWheel = (id: ItemId) => lo.wheel.some((w) => w?.kind === 'item' && w.id === id);
    const grid = items.map(([id, n]) => `<div class="item" data-id="${id}" title="${escapeHtml(ITEMS[id].desc)}"><div class="ic">${ITEMS[id].icon}</div><div class="nm">${ITEMS[id].name}</div><div class="qt">${n}</div>${onWheel(id) ? `<div class="on-wheel" title="Está na roda de itens">${glyph('girar')}</div>` : ''}</div>`).join('')
      // empty slots complete the bag grid (visual only)
      + '<div class="item empty"></div>'.repeat(Math.max(0, 12 - items.length) + ((3 - (Math.max(12, items.length) % 3)) % 3))
      + (items.length ? '' : '<div class="desc bag-empty">Sua bolsa está vazia. Recolha madeira de praia, pedras soltas e capim.</div>');
    // equipment column: what the character has on right now
    const has = (id: ItemId) => inv.has(id);
    const eq = (label: string, icon: string, name: string, on: boolean, extra = '') =>
      `<div class="eq-row${on ? '' : ' off'}"><div class="eq-ic">${on ? icon : ''}</div><div class="eq-txt"><div class="eq-label">${label}</div><div class="eq-name">${on ? name : '—'}${extra}</div></div></div>`;
    const tool = lo.equipped;
    const equipment = [
      eq('Na mão', tool === 'mao' ? iconImg('mao') : ITEMS[tool as ItemId].icon, TOOLS[tool].name, true),
      eq('Escudo', ITEMS.escudo.icon, ITEMS.escudo.name, has('escudo')),
      eq('Roupa', ITEMS.gibao.icon, ITEMS.gibao.name, has('gibao'), ' <small>−20% dano</small>'),
      eq('Amuleto', ITEMS.amuleto.icon, ITEMS.amuleto.name, has('amuleto'), ' <small>+25 vida</small>'),
      eq('Tocha', ITEMS.tocha.icon, `${ITEMS.tocha.name} ×${inv.count('tocha')}`, has('tocha')),
      eq('Flechas', ITEMS.flecha.icon, `${inv.count('flecha')} na aljava`, has('flecha')),
    ].join('');
    this.body.innerHTML = `<div class="cols inv3">
      <div class="char-col"><h3 class="h">Personagem</h3>
        <div class="char-view"><canvas id="char-canvas"></canvas><div class="turn-hint">${glyph('girar')} arraste para girar</div><div class="char-name">${escapeHtml(this.host.playerName())}</div></div>
        <div class="equip">${equipment}</div></div>
      <div><h3 class="h">Bolsa</h3><div class="grid">${grid}</div>
      <p class="desc" id="item-desc" style="margin-top:16px">Clique num item para usar: comer, acender a tocha, pôr lenha numa fogueira próxima, montar uma fogueira ou a bancada.</p></div>
      <div><h3 class="h">Roda de itens <small class="h-hint">segure <span class="kbd">F</span></small></h3>${this.wheelSetupHtml(lo)}</div></div>`;
    this.host.attachBody($('char-canvas') as HTMLCanvasElement);
    this.body.querySelectorAll<HTMLElement>('.item[data-id]').forEach((el) => {
      el.addEventListener('mouseenter', () => { const d = ITEMS[el.dataset.id as ItemId]; $('item-desc').innerHTML = `<b>${d.name}</b> — ${d.desc}`; });
      el.addEventListener('click', () => { this.host.use(el.dataset.id as ItemId); this.render(); });
    });
    this.body.querySelectorAll<HTMLElement>('[data-wslot]').forEach((el) => el.addEventListener('click', () => { this.wheelSel = Number(el.dataset.wslot); this.host.uiClick(); this.render(); }));
    this.body.querySelectorAll<HTMLElement>('[data-put]').forEach((el) => el.addEventListener('click', () => {
      const v = el.dataset.put!;
      const slot: WheelSlot = v === '' ? null : v.startsWith('tool:') ? { kind: 'tool', tool: v.slice(5) as ToolId } : { kind: 'item', id: v.slice(5) as ItemId };
      this.host.setWheelSlot(this.wheelSel, slot);
      this.host.uiClick();
      // go on to the next empty space, so filling the wheel is quick
      const w = this.host.loadout().wheel;
      if (slot) for (let k = 1; k <= WHEEL_SLICES; k++) { const j = (this.wheelSel + k) % WHEEL_SLICES; if (!w[j]) { this.wheelSel = j; break; } }
      this.render();
    }));
  }

  /** the wheel set-up: 8 spaces in a ring (pick one) and what can go in it */
  private wheelSetupHtml(lo: { equipped: ToolId; wheel: WheelSlot[] }) {
    const inv = this.host.inv, sel = this.wheelSel, cur = lo.wheel[sel];
    const icon = (w: WheelSlot) => !w ? '' : w.kind === 'tool' ? (w.tool === 'mao' ? iconImg('mao') : ITEMS[w.tool as ItemId].icon) : ITEMS[w.id].icon;
    const name = (w: WheelSlot) => !w ? 'Vazio' : w.kind === 'tool' ? TOOLS[w.tool].name : ITEMS[w.id].name;
    const R = 84;
    const spaces = lo.wheel.map((w, i) => {
      const a = sliceAngle(i), x = Math.cos(a) * R, y = Math.sin(a) * R;
      return `<button class="wcfg-slot${w ? '' : ' free'}${i === sel ? ' sel' : ''}" data-wslot="${i}" style="transform:translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)" title="${escapeHtml(name(w))}">${icon(w)}</button>`;
    }).join('');
    // what can go in a space: the tools you own and the healing items in the bag (or already on the wheel)
    const choices: { slot: NonNullable<WheelSlot>; label: string; ic: string; n?: number }[] = [];
    for (const t of Object.keys(TOOLS) as ToolId[]) if (this.host.owns(t)) choices.push({ slot: { kind: 'tool', tool: t }, label: TOOLS[t].name, ic: icon({ kind: 'tool', tool: t }) });
    for (const id of Object.keys(ITEMS) as ItemId[]) {
      if (!isCure(id)) continue;
      const n = inv.count(id), placed = lo.wheel.some((w) => w?.kind === 'item' && w.id === id);
      if (n || placed) choices.push({ slot: { kind: 'item', id }, label: ITEMS[id].name, ic: ITEMS[id].icon, n });
    }
    const chips = choices.map((c) => {
      const here = sameSlot(cur, c.slot), elsewhere = !here && lo.wheel.some((w) => sameSlot(w, c.slot));
      const key = c.slot.kind === 'tool' ? `tool:${c.slot.tool}` : `item:${c.slot.id}`;
      return `<button class="wcfg-chip${here ? ' here' : ''}" data-put="${key}" title="${elsewhere ? 'Já está em outro espaço: vai mudar para este' : ''}">${c.ic}<span>${escapeHtml(c.label)}${c.n !== undefined ? ` <small>×${c.n}</small>` : ''}</span>${elsewhere ? `<i class="wcfg-moved" title="Já está na roda">${glyph('girar')}</i>` : ''}</button>`;
    }).join('');
    return `<div class="wcfg">
      <div class="wcfg-ring">${spaces}<div class="wcfg-center"><b>${escapeHtml(name(cur))}</b><small>espaço ${sel + 1} de ${WHEEL_SLICES}</small></div></div>
      <div class="wcfg-pick-title">Colocar neste espaço</div>
      <div class="wcfg-chips">${chips}<button class="wcfg-chip clear${cur ? '' : ' here'}" data-put="">Deixar vazio</button></div>
      <p class="desc">Ferramentas e armas que você tem, e o que cura (comida, bandagens, tônicos). Na roda, soltar o <span class="kbd">F</span> no meio cancela.</p>
    </div>`;
  }

  /** crafting: only at a workbench (the camp's, or the portable one you set down) */
  private renderCrafting() {
    const inv = this.host.inv, bench = this.host.bench();
    const cards = RECIPES.map((r, i) => {
      const owned = r.unique && inv.has(r.out);
      const can = !!bench && inv.canCraft(r);
      const need = Object.entries(r.needs).map(([id, n]) => {
        const ok = inv.has(id as ItemId, n as number);
        return `<span class="${ok ? '' : 'miss'}">${ITEMS[id as ItemId].icon} ${inv.count(id as ItemId)}/${n}</span>`;
      }).join(' ');
      const label = owned ? 'Já tem' : !bench ? 'Na bancada' : 'Fabricar';
      return `<div class="recipe${can ? ' ready' : ''}"><div class="ic">${ITEMS[r.out].icon}</div><div class="info"><div class="nm">${ITEMS[r.out].name}${r.qty > 1 ? ` <small>×${r.qty}</small>` : ''}</div><div class="need">${need}</div></div>
        <button class="btn ${can ? 'primary' : ''}" data-craft="${i}" ${can ? '' : 'disabled'} title="${!bench ? 'Vá até uma bancada para fabricar' : ''}">${label}</button></div>`;
    }).join('');
    const head = !bench
      ? `<div class="bench-note">${glyph('martelo')}<div><b>Para fabricar, vá até uma bancada.</b><br>Há uma no acampamento, ao lado da fogueira. Depois você pode fabricar a sua bancada portátil e montá-la onde quiser. Aqui dá para ver as receitas e o que falta.</div></div>`
      : bench.portable
        ? `<div class="bench-note here">${glyph('martelo')}<div><b>Sua bancada portátil</b><br>Quando terminar, guarde-a de volta na mochila para levar com você.</div><button class="btn" id="bench-pick">Guardar na mochila</button></div>`
        : `<div class="bench-note here">${glyph('martelo')}<div><b>Bancada do acampamento</b><br>Fabrique suas primeiras ferramentas aqui. Com a bancada portátil você fabrica em qualquer lugar.</div></div>`;
    this.body.innerHTML = `${head}<div class="recipes">${cards}</div>`;
    this.body.querySelectorAll<HTMLElement>('[data-craft]').forEach((b) => b.addEventListener('click', () => { this.host.craft(Number(b.dataset.craft)); this.render(); }));
    document.getElementById('bench-pick')?.addEventListener('click', () => { this.host.uiClick(); this.host.pickUpBench(); });
  }

  private renderCharacter() {
    const p = this.host.prog;
    const rows = (Object.keys(p.skills) as Skill[]).map((s) => {
      const sk = p.skills[s];
      const need = Math.round(xpForLevel(sk.level) * 0.6);
      return `<div class="row"><span class="nm">${SKILL_NAMES[s]}</span><div class="bar"><div style="width:${(sk.xp / need) * 100}%"></div></div><span>Nv ${sk.level}</span></div>`;
    }).join('');
    this.body.innerHTML = `<div class="cols char3">
      <div class="char-view tall"><canvas id="char-canvas"></canvas><div class="turn-hint">${glyph('girar')} arraste para girar</div><div class="char-name">${escapeHtml(this.host.playerName())}</div></div>
      <div>
      <div class="name-row"><span>Nome</span><input id="pc-name-input" class="mk-label" maxlength="18" value="${escapeHtml(this.host.playerName())}" /></div>
      <h3 class="h">Explorador — Nível ${p.level}</h3>
      <div class="skills"><div class="row"><span class="nm">Sobrevivência</span><div class="bar"><div style="width:${(p.xp / xpForLevel(p.level)) * 100}%"></div></div><span>Nv ${p.level}</span></div></div>
      <p class="desc">Vida máxima ${p.maxHp} · Energia ${p.maxStamina}</p>
      <p class="desc">O nível de sobrevivência sobe com tudo o que você faz: explorar, coletar, lutar e fabricar. Ele define se você aguenta estar num lugar.</p></div>
      <div><h3 class="h">Profissões</h3><div class="skills">${rows}</div>
      <p class="desc">Profissões evoluem com a prática. Um dia, ninguém dominará todas — e precisaremos uns dos outros.</p></div></div>`;
    this.host.attachBody($('char-canvas') as HTMLCanvasElement);
    const inp = $('pc-name-input') as HTMLInputElement;
    inp.addEventListener('change', () => this.host.setPlayerName(inp.value));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
  }

  private renderSkills() { this.tree.mount(this.body); }

  private markType: MarkType = 'interesse';
  /** god mode: a click on the map teleports (true) or marks (false) */
  private clickTeleports = true;
  private renderMap() {
    const types = (Object.keys(MARK_TYPES) as MarkType[]).map((t) =>
      `<button class="mk-type ${t === this.markType ? 'on' : ''}" data-type="${t}" title="${MARK_TYPES[t].name}" style="--c:${MARK_TYPES[t].color}">${glyph(MARK_TYPES[t].glyph)}<span>${MARK_TYPES[t].name}</span></button>`).join('');
    this.body.innerHTML = `<div class="map-layout">
      <div class="map-tools">
        <div class="mk-title">Marcações</div>
        <div class="mk-types">${types}</div>
        <input id="mk-label" class="mk-label" maxlength="24" placeholder="Nome (opcional)" />
        <button class="btn" id="mk-here">${glyph('pino')} Marcar onde estou</button>
        ${this.host.settings.godMode ? `<div class="mk-title">Modo Deus: clique no mapa para</div><div class="god-switch"><button class="btn ${this.clickTeleports ? 'primary' : ''}" id="mk-tp">Teleportar</button><button class="btn ${this.clickTeleports ? '' : 'primary'}" id="mk-mark">Marcar</button></div>` : ''}
        <div class="mk-hint">Clique ou toque no mapa para marcar; toque numa marcação para removê-la. Roda do mouse (ou pinça) aproxima, arrastar move o mapa.</div>
        <div class="mk-list" id="mk-list"></div>
      </div>
      <div class="map-wrap"><canvas id="map-canvas"></canvas>
        <div class="map-zoom">
          <button class="mz" id="mz-in" title="Aproximar">+</button>
          <button class="mz" id="mz-out" title="Afastar">−</button>
          <button class="mz" id="mz-me" title="Centralizar em mim">◎</button>
          <button class="mz" id="mz-all" title="Mapa inteiro">⤢</button>
        </div>
      </div>
    </div>`;
    const canvas = $('map-canvas') as HTMLCanvasElement;
    const map = this.host.worldMap;
    // quick redraw while moving, sharp redraw once the view rests
    let sharpTimer = 0;
    const redraw = (sharp = true) => {
      this.host.drawMap(canvas, sharp);
      if (!sharp) { clearTimeout(sharpTimer); sharpTimer = window.setTimeout(() => { if (canvas.isConnected) this.host.drawMap(canvas, true); }, 160); }
      this.renderMarkList(() => redraw());
    };
    redraw();
    const frac = (clientX: number, clientY: number): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [(clientX - r.left) / r.width, (clientY - r.top) / r.height];
    };
    $('mz-in').addEventListener('click', () => { map.zoomAt(1.6); this.host.uiClick(); redraw(); });
    $('mz-out').addEventListener('click', () => { map.zoomAt(1 / 1.6); this.host.uiClick(); redraw(); });
    $('mz-me').addEventListener('click', () => { const [x, z] = this.host.playerPos(); map.centerOn(x, z); this.host.uiClick(); redraw(); });
    $('mz-all').addEventListener('click', () => { map.resetView(); this.host.uiClick(); redraw(); });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [u, v] = frac(e.clientX, e.clientY);
      map.zoomAt(e.deltaY < 0 ? 1.25 : 1 / 1.25, u, v);
      redraw(false);
    }, { passive: false });
    // drag to move (mouse or one finger), pinch to zoom (two fingers); a short tap is a click (marks)
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (pointers.size === 1) moved = 0;
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); moved = 99; }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const r = canvas.getBoundingClientRect();
      if (pointers.size === 1) {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 5) { map.panBy(dx / r.width, dy / r.height); redraw(false); }
      }
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) {
          const [u, v] = frac((a.x + b.x) / 2, (a.y + b.y) / 2);
          map.zoomAt(d / pinch, u, v);
          redraw(false);
        }
        pinch = d;
      }
    });
    const lift = (e: PointerEvent) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = 0; };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    this.body.querySelectorAll<HTMLElement>('.mk-type').forEach((b) => b.addEventListener('click', () => {
      this.markType = b.dataset.type as MarkType;
      this.body.querySelectorAll('.mk-type').forEach((x) => x.classList.toggle('on', x === b));
      this.host.uiClick();
    }));
    const label = () => ($('mk-label') as HTMLInputElement).value;
    $('mk-here').addEventListener('click', () => {
      const [x, z] = this.host.playerPos();
      this.host.addMark(x, z, this.markType, label());
      ($('mk-label') as HTMLInputElement).value = '';
      redraw();
    });
    document.getElementById('mk-tp')?.addEventListener('click', () => { this.clickTeleports = true; this.host.uiClick(); this.renderMap(); });
    document.getElementById('mk-mark')?.addEventListener('click', () => { this.clickTeleports = false; this.host.uiClick(); this.renderMap(); });
    canvas.addEventListener('click', (e) => {
      if (moved > 5) return; // that was a drag, not a click
      const r = canvas.getBoundingClientRect();
      const [x, z] = map.toWorld(...frac(e.clientX, e.clientY));
      if (this.host.settings.godMode && this.clickTeleports) { this.host.god.teleport(x, z); return; }
      const hitM = (22 / r.width) * map.metersPerPx * canvas.width; // ~22 screen px
      const hit = this.host.marks().find((m) => Math.hypot(m.x - x, m.z - z) < hitM);
      if (hit) this.host.removeMark(hit.id);
      else { this.host.addMark(x, z, this.markType, label()); ($('mk-label') as HTMLInputElement).value = ''; }
      redraw();
    });
  }
  private renderMarkList(redraw: () => void) {
    const list = document.getElementById('mk-list');
    if (!list) return;
    const marks = this.host.marks();
    const [px, pz] = this.host.playerPos();
    list.innerHTML = marks.length
      ? marks.map((m) => `<div class="mk-row"><span>${glyph(MARK_TYPES[m.type].glyph)} ${escapeHtml(m.label)}</span><small>${Math.round(Math.hypot(m.x - px, m.z - pz))} m</small><button data-del="${m.id}" title="Remover">${glyph('fechar')}</button></div>`).join('')
      : '<div class="mk-empty">Nenhuma marcação ainda.</div>';
    list.querySelectorAll<HTMLElement>('[data-del]').forEach((b) => b.addEventListener('click', () => { this.host.removeMark(Number(b.dataset.del)); this.host.uiClick(); redraw(); }));
  }

  private renderSettings() {
    const s = this.host.settings;
    const range = (key: keyof Settings, label: string, min: number, max: number, step: number) =>
      `<div class="set-row"><span>${label}</span><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"></div>`;
    const check = (key: keyof Settings, label: string) => `<div class="set-row"><span>${label}</span><input type="checkbox" data-k="${key}" ${s[key] ? 'checked' : ''}></div>`;
    const q = (Object.keys(QUALITY) as QualityLevel[]).map((k) => `<option value="${k}" ${k === s.quality ? 'selected' : ''}>${QUALITY[k].label}</option>`).join('');
    this.body.innerHTML = `<div class="settings-grid">
      <div class="set-sec">Gráficos</div>
      <div class="set-row"><span>Qualidade</span><select data-k="quality">${q}</select></div>
      ${range('resolutionScale', 'Escala de resolução', 0.5, 1.25, 0.05)}
      ${check('dynamicResolution', 'Resolução dinâmica')}
      ${check('showFps', 'Mostrar FPS')}
      <div class="set-row"><span>Placa de vídeo em uso</span><span style="font-size:12px;opacity:.8;max-width:260px;text-align:right">${this.host.gpu}</span></div>
      ${range('fov', 'Campo de visão', 50, 90, 1)}
      ${check('cameraShake', 'Tremor de câmera')}
      <div class="set-row"><span>Tela cheia</span><button class="btn" id="btn-fs" style="padding:6px 14px">Alternar</button></div>
      <div class="set-sec">Controles</div>
      ${range('sensitivity', 'Sensibilidade do mouse', 0.2, 2.5, 0.05)}
      ${check('invertY', 'Inverter eixo vertical')}
      <div class="set-sec">Áudio</div>
      ${range('volMaster', 'Volume geral', 0, 1, 0.01)}
      ${range('volMusic', 'Música', 0, 1, 0.01)}
      ${range('volSfx', 'Efeitos', 0, 1, 0.01)}
      ${range('volAmbience', 'Ambiente', 0, 1, 0.01)}
      ${check('muted', 'Silenciar tudo')}
      <div class="set-sec">Mundo (depuração)</div>
      ${range('timeSpeed', 'Velocidade do tempo', 0, 60, 1)}
      <div class="set-row"><span>Clima</span><select data-k="weather"><option value="auto" ${s.weather === 'auto' ? 'selected' : ''}>Automático</option><option value="limpo" ${s.weather === 'limpo' ? 'selected' : ''}>Céu limpo</option><option value="chuva" ${s.weather === 'chuva' ? 'selected' : ''}>Chuva</option></select></div>
    </div>`;
    this.body.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach((el) => {
      el.addEventListener('input', () => {
        const k = el.dataset.k as keyof Settings;
        const v = el instanceof HTMLInputElement ? (el.type === 'checkbox' ? el.checked : Number(el.value)) : el.value;
        (s as any)[k] = v;
        if (k === 'quality') s.autoQuality = false;
        this.host.applySettings();
      });
    });
    $('btn-fs').addEventListener('click', () => this.host.fullscreen());
  }

  private renderControls() {
    this.body.innerHTML = `<h3 class="h">Controles</h3><div class="help-grid">${CONTROLS.map(([a, k]) => `<div><span>${a}</span><span class="kbd">${k}</span></div>`).join('')}</div>
      <p class="desc" style="margin-top:18px">Dicas: a maré sobe e desce duas vezes por dia. Na lua cheia e na lua nova o mar baixa muito mais (maré viva). À noite os caranguejos ficam mais fortes, mas a flor-lume aparece. Descanse na fogueira para salvar e passar o tempo.</p>`;
  }

  private renderGod() {
    const s = this.host.settings;
    const check = (key: 'godMode' | 'godFast', label: string, note: string) =>
      `<div class="set-row"><span>${label}<small class="god-note">${note}</small></span><input type="checkbox" data-god="${key}" ${s[key] ? 'checked' : ''}></div>`;
    const places = (g: 'Ilha' | 'Continente') => GOD_PLACES.map((p, i) => p.group === g ? `<button class="btn god-place" data-place="${i}">${p.name}</button>` : '').join('');
    this.body.innerHTML = `<div class="settings-grid god-grid">
      <p class="desc">Para testar o jogo e o mapa. Fica ligado até você desligar aqui (aparece "Modo Deus" no canto da tela).</p>
      ${check('godMode', 'Modo Deus', 'não perde vida, energia e mana sem fim, não se afoga, sem espera nas magias; o mapa teleporta')}
      ${check('godFast', 'Correr muito rápido', 'anda e corre três vezes mais rápido')}
      <div class="set-sec">Atalhos</div>
      <div class="god-actions">
        <button class="btn" id="g-items">${glyph('mochila')} Receber todos os itens</button>
        <button class="btn" id="g-map">${glyph('mapa')} Revelar o mapa inteiro</button>
        <button class="btn" id="g-open">${glyph('pino')} Abrir o mapa</button>
        <button class="btn" id="g-level">${glyph('estrela')} Subir 5 níveis</button>
        <button class="btn" id="g-heal">${glyph('gota')} Curar tudo</button>
      </div>
      <div class="set-sec">Hora do dia</div>
      <div class="god-actions">${GOD_HOURS.map(([n, h]) => `<button class="btn" data-hour="${h}">${glyph(h >= 20 || h < 5 ? 'lua' : 'sol')} ${n}</button>`).join('')}</div>
      <div class="set-sec">Teleportar · Ilha</div>
      <div class="god-actions">${places('Ilha')}</div>
      <div class="set-sec">Teleportar · Continente</div>
      <div class="god-actions">${places('Continente')}</div>
    </div>`;
    this.body.querySelectorAll<HTMLInputElement>('[data-god]').forEach((el) => el.addEventListener('input', () => {
      s[el.dataset.god as 'godMode' | 'godFast'] = el.checked;
      this.host.applySettings();
    }));
    const g = this.host.god;
    $('g-items').addEventListener('click', () => g.giveAll());
    $('g-map').addEventListener('click', () => g.revealMap());
    $('g-open').addEventListener('click', () => { this.host.uiClick(); this.back = null; this.show('mapa'); });
    $('g-level').addEventListener('click', () => g.levelUp());
    $('g-heal').addEventListener('click', () => g.heal());
    this.body.querySelectorAll<HTMLElement>('[data-hour]').forEach((b) => b.addEventListener('click', () => { this.host.uiClick(); g.setHour(Number(b.dataset.hour)); }));
    this.body.querySelectorAll<HTMLElement>('[data-place]').forEach((b) => b.addEventListener('click', () => { const p = GOD_PLACES[Number(b.dataset.place)]; g.teleport(p.x, p.z); }));
  }

  private renderPause() {
    this.body.innerHTML = `<div class="pause-list">
      <button class="btn primary" id="p-resume">Voltar ao jogo</button>
      <button class="btn" id="p-save">Salvar agora</button>
      <button class="btn" id="p-config">Configurações</button>
      <button class="btn" id="p-controls">Controles</button>
      <button class="btn" id="p-god">Modo Deus (teste)</button>
      <button class="btn" id="p-photo">Modo foto</button>
      <button class="btn" id="p-fs">Tela cheia</button>
      <button class="btn" id="p-menu">Menu inicial</button>
      <p class="pause-note">O jogo continua rolando enquanto este menu está aberto.</p></div>`;
    $('p-resume').addEventListener('click', () => this.host.resume());
    $('p-config').addEventListener('click', () => { this.host.uiClick(); this.show('config'); });
    $('p-controls').addEventListener('click', () => { this.host.uiClick(); this.show('controles'); });
    $('p-god').addEventListener('click', () => { this.host.uiClick(); this.show('deus'); });
    $('p-save').addEventListener('click', () => { this.host.save(); this.render(); });
    $('p-photo').addEventListener('click', () => this.host.photo());
    $('p-fs').addEventListener('click', () => this.host.fullscreen());
    $('p-menu').addEventListener('click', () => this.host.toMenu());
  }
}
