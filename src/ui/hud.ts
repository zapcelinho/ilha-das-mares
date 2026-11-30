import * as THREE from 'three';
import { iconImg } from './icons';
import { glyph } from './glyphs';
import { ITEMS, TOOLS, type ItemId, type ToolId } from '../gameplay/items';
import { wrapAngle } from '../core/math';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface CompassMarker { x: number; z: number; label: string; kind: 'poi' | 'home' | 'mark'; icon?: string }

export class Hud {
  readonly root = $('hud');
  private hpFill = $('hp-fill'); private hpText = $('hp-text'); private stFill = $('st-fill');
  private level = $('level'); private clock = $('clock');
  private qTitle = $('quest-title'); private qDetail = $('quest-detail'); private quest = $('quest');
  private prompt = $('prompt'); private feed = $('feed'); private toastEl = $('toast');
  private region = $('region'); private regionName = $('region-name'); private regionSub = $('region-sub');
  private compassStrip = $('compass-strip');
  private hotbar = $('hotbar');
  private hpLag = $('hp-lag'); private initial = $('pc-initial');
  private foeCard = $('foe-card'); private foeFill = $('foe-fill'); private foeLag = $('foe-lag');
  private foeName = $('foe-name'); private foeText = $('foe-text'); private foeTag = $('foe-tag');
  private hurt = $('vignette-hurt');
  private dmgLayer = $('dmg-layer');
  private fps = $('fps');
  private toastTimer = 0;
  private regionTimer = 0;
  private lastQuest = '';
  private feedItems: { el: HTMLElement; t: number; id?: ItemId; n?: number }[] = [];

  show(v: boolean) { this.root.classList.toggle('hidden', !v); }
  set hidden(v: boolean) { this.root.style.opacity = v ? '0' : '1'; }

  private last: Record<string, string> = {};
  private put(key: string, value: string, apply: (v: string) => void) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply(value);
  }
  private mpFill = $('mp-fill'); private mpText = $('mp-text');
  private brBar = $('br-bar'); private brFill = $('br-fill'); private stBar = this.stFill.parentElement!;
  /** breath bar (only while it is not full) + exhausted stamina warning */
  breath(v: number, max: number, exhausted: boolean, drowning: boolean) {
    this.put('brv', v < max - 0.5 ? '1' : '0', (s) => this.brBar.classList.toggle('hidden', s === '0'));
    this.put('br', ((v / max) * 100).toFixed(1), (s) => (this.brFill.style.width = `${s}%`));
    this.put('brd', drowning ? '1' : '0', (s) => this.brBar.classList.toggle('low', s === '1'));
    this.put('stx', exhausted ? '1' : '0', (s) => this.stBar.classList.toggle('exhausted', s === '1'));
  }
  private hpBar = this.hpFill.parentElement!;
  private xpFill = $('xp-fill'); private xpText = $('xp-text');
  private nameEl = $('pc-name');
  bars(hp: number, maxHp: number, st: number, maxSt: number, lvl: number, xp: number, xpNext: number, mp = 0, maxMp = 1) {
    const f = hp / maxHp;
    this.put("hp", (f * 100).toFixed(1), (v) => { this.hpFill.style.width = `${v}%`; this.hpLag.style.width = `${v}%`; });
    // green -> yellow -> red as life drops
    this.put("hpc", f > 0.6 ? 'ok' : f > 0.3 ? 'mid' : 'low', (v) => { this.hpBar.classList.remove('ok', 'mid', 'low'); this.hpBar.classList.add(v); });
    this.put("hpt", `${Math.ceil(hp)}/${maxHp}`, (v) => (this.hpText.textContent = v));
    this.put("mp", ((mp / maxMp) * 100).toFixed(1), (v) => (this.mpFill.style.width = `${v}%`));
    this.put("mpt", `${Math.floor(mp)}/${maxMp}`, (v) => (this.mpText.textContent = v));
    this.put("st", ((st / maxSt) * 100).toFixed(1), (v) => (this.stFill.style.width = `${v}%`));
    this.put("lvl", `${lvl}`, (v) => (this.level.textContent = v));
    const xf = Math.min(1, xp / xpNext);
    this.put("xp", (xf * 100).toFixed(1), (v) => (this.xpFill.style.width = `${v}%`));
    this.put("xpt", `Nível ${lvl} · ${Math.floor(xp)} / ${xpNext} XP`, (v) => (this.xpText.textContent = v));
    this.put("hurt", (Math.max(0, 0.55 - f) * 1.4).toFixed(2), (v) => (this.hurt.style.opacity = v));
  }
  private portraitEl = $('pc-portrait'); private hitFlash = $('hit-flash');
  /** a hit: the face card blinks red and the screen edges flash red (stronger for bigger hits) */
  hurtFlash(fraction: number) {
    const k = Math.min(1, 0.45 + fraction * 4);
    for (const el of [this.portraitEl, this.hitFlash]) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
    this.hitFlash.style.setProperty('--hit', k.toFixed(2));
  }
  setName(name: string) { this.put('name', name, (v) => { this.nameEl.textContent = v; this.initial.textContent = (v.trim()[0] ?? 'Z').toUpperCase(); }); }
  setClock(_time: string, day: number, tide: string, moon: string, night: boolean) {
    this.put("clock", `Dia ${day} · <span class="tide">${tide}</span>${night ? `<br><span class="moon">${moon}</span>` : ''}`, (v) => (this.clock.innerHTML = v));
  }
  setQuest(title: string, detail: string) {
    if (title !== this.lastQuest) {
      this.quest.classList.remove('pulse'); void this.quest.offsetWidth; this.quest.classList.add('pulse');
      this.lastQuest = title;
    }
    this.qTitle.textContent = title;
    this.qDetail.textContent = detail;
  }
  private promptKey = '';
  /** called every frame: touches the DOM only when the text changes (so its fade-in plays once, not every frame) */
  setPrompt(text: string | null, warn = false) {
    const key = text ? (warn ? '!' : '') + text : '';
    if (key === this.promptKey) return;
    this.promptKey = key;
    if (!text) { this.prompt.classList.add('hidden'); return; }
    this.prompt.classList.remove('hidden');
    this.prompt.classList.toggle('warn', warn);
    this.prompt.innerHTML = text;
  }
  /**
   * Bottom-centre loadout (replaces the old 1–7 bar): the tool in the hand and the two healing slots.
   * Holding F opens the item wheel to change them; a quick tap on F uses healing slot 1.
   */
  hotbarUpdate(equipped: ToolId, _owned?: (id: ToolId) => boolean) {
    if (!this.hotbar.childElementCount) {
      this.hotbar.innerHTML = `<div class="lo-tool"><div class="lo-icon"></div><div class="lo-name"></div></div>
        <div class="lo-cure" data-slot="0"><div class="lo-icon"></div><span class="lo-n"></span></div>
        <div class="lo-cure" data-slot="1"><div class="lo-icon"></div><span class="lo-n"></span></div>
        <div class="lo-hint"><span class="kbd">F</span>segure: itens</div>`;
    }
    this.put('loTool', equipped, () => {
      (this.hotbar.querySelector('.lo-tool .lo-icon') as HTMLElement).innerHTML = equipped === 'mao' ? iconImg('mao') : ITEMS[equipped as ItemId].icon;
      (this.hotbar.querySelector('.lo-name') as HTMLElement).textContent = TOOLS[equipped].name;
    });
  }
  /** the tray's two healing spaces: the first two healing items on the wheel (null = none there) */
  curesUpdate(cures: (ItemId | null)[], count: (id: ItemId) => number) {
    if (!this.hotbar.childElementCount) this.hotbarUpdate('mao');
    cures.forEach((id, i) => {
      const n = id ? count(id) : 0;
      this.put(`loCure${i}`, `${id}|${n}`, () => {
        const el = this.hotbar.querySelector(`.lo-cure[data-slot="${i}"]`) as HTMLElement;
        el.title = id ? `${ITEMS[id].name}${i === 0 ? ' (toque rápido em F)' : ''}` : 'Sem cura na roda: escolha uma no inventário (Tab)';
        (el.querySelector('.lo-icon') as HTMLElement).innerHTML = id ? ITEMS[id].icon : '';
        (el.querySelector('.lo-n') as HTMLElement).textContent = id ? String(n) : '';
        el.classList.toggle('empty', !id || n === 0);
        el.classList.toggle('none', !id);
      });
    });
  }
  pickup(id: ItemId, n: number) {
    const existing = this.feedItems.find((f) => f.id === id && f.t > 0.8);
    if (existing) {
      existing.n = (existing.n ?? 0) + n;
      existing.t = 3;
      existing.el.innerHTML = `${ITEMS[id].icon} +${existing.n} ${ITEMS[id].name}`;
      return;
    }
    this.message(`${ITEMS[id].icon} +${n} ${ITEMS[id].name}`, id, n);
  }
  message(html: string, id?: ItemId, n?: number) {
    const el = document.createElement('div');
    el.className = 'feed-item';
    el.innerHTML = html;
    this.feed.prepend(el);
    this.feedItems.push({ el, t: 3, id, n });
    while (this.feedItems.length > 6) { this.feedItems.shift()!.el.remove(); }
  }
  toast(html: string, dur = 3, big = false) {
    this.toastEl.innerHTML = html;
    this.toastEl.classList.toggle('big', big);
    this.toastEl.classList.add('show');
    this.toastTimer = dur;
  }
  showRegion(name: string, sub: string) {
    this.regionName.textContent = name;
    this.regionSub.textContent = sub;
    this.region.classList.add('show');
    this.regionTimer = 4;
  }
  /** Enemy card next to the player's: name and life of the monster that is fighting the player (null hides it). */
  foe(f: { name: string; hp: number; maxHp: number; boss: boolean } | null) {
    this.put('foeOn', f ? '1' : '0', (v) => this.foeCard.classList.toggle('hidden', v === '0'));
    if (!f) return;
    const k = Math.max(0, f.hp) / f.maxHp;
    this.put('foeName', f.name, (v) => (this.foeName.textContent = v));
    this.put('foeBoss', f.boss ? '1' : '0', (v) => { this.foeTag.classList.toggle('hidden', v === '0'); this.foeCard.classList.toggle('boss', v === '1'); });
    this.put('foeHp', (k * 100).toFixed(1), (v) => { this.foeFill.style.width = `${v}%`; this.foeLag.style.width = `${v}%`; });
    this.put('foeTxt', `${Math.ceil(Math.max(0, f.hp))}/${f.maxHp}`, (v) => (this.foeText.textContent = v));
  }

  // ---- ability bar ----
  private abilityBar = $('abilities');
  private abilityEls = new Map<string, { el: HTMLElement; cd: HTMLElement; txt: HTMLElement }>();
  private abilityKey = '';
  /** onPress(code) is wired by the game (clicks/taps send the ability's key). */
  onAbility: (code: string) => void = () => {};
  setAbilities(list: { id: string; icon: string; key: string; code: string; name: string; cdLeft: number; cd: number; usable: boolean; active?: boolean }[]) {
    const key = list.map((a) => a.id).join(',');
    if (key !== this.abilityKey) {
      this.abilityKey = key;
      this.abilityBar.innerHTML = '';
      this.abilityEls.clear();
      for (const a of list) {
        const el = document.createElement('button');
        el.className = 'ability';
        el.title = `${a.name} (${a.key})`;
        el.innerHTML = `<span class="ab-icon">${a.icon}</span><span class="ab-key">${a.key}</span><span class="ab-cd"></span><span class="ab-txt"></span>`;
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.onAbility(a.code); });
        this.abilityBar.appendChild(el);
        this.abilityEls.set(a.id, { el, cd: el.querySelector('.ab-cd') as HTMLElement, txt: el.querySelector('.ab-txt') as HTMLElement });
      }
    }
    for (const a of list) {
      const r = this.abilityEls.get(a.id);
      if (!r) continue;
      const f = a.cdLeft > 0 ? a.cdLeft / a.cd : 0;
      this.put(`abcd_${a.id}`, f.toFixed(2), (v) => (r.cd.style.height = `${Number(v) * 100}%`));
      this.put(`abt_${a.id}`, a.cdLeft > 0.05 ? Math.ceil(a.cdLeft).toString() : '', (v) => (r.txt.textContent = v));
      this.put(`abu_${a.id}`, `${a.usable}|${!!a.active}`, () => { r.el.classList.toggle('off', !a.usable); r.el.classList.toggle('on', !!a.active); });
    }
  }
  /** small status chips (torch fuel, nearby fire fuel) */
  private statusEl = $('status-chips');
  setStatus(html: string) { this.put('status', html, (v) => (this.statusEl.innerHTML = v)); }
  damageNumber(world: THREE.Vector3, camera: THREE.Camera, text: string, cls = '') {
    const p = world.clone().project(camera);
    if (p.z > 1) return;
    const el = document.createElement('div');
    el.className = `dmg ${cls}`;
    el.textContent = text;
    el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 30}px`;
    el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
    this.dmgLayer.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }
  compass(yaw: number, markers: CompassMarker[], px: number, pz: number) {
    // yaw: direction the camera looks (atan2(x,z)). North = -z.
    const width = this.compassStrip.parentElement?.clientWidth || 460, fov = Math.PI * 0.9;
    const items: string[] = [];
    const dirs: [string, number, boolean][] = [['N', Math.PI, false], ['NE', Math.PI * 0.75, true], ['L', Math.PI / 2, false], ['SE', Math.PI / 4, true], ['S', 0, false], ['SO', -Math.PI / 4, true], ['O', -Math.PI / 2, false], ['NO', -Math.PI * 0.75, true]];
    for (const [label, a, minor] of dirs) {
      const d = wrapAngle(yaw - a);
      if (Math.abs(d) < fov / 2) items.push(`<div class="cmark${minor ? ' minor' : ''}" style="left:${width / 2 + (d / (fov / 2)) * width / 2}px">${label}</div>`);
    }
    for (const m of markers) {
      const a = Math.atan2(m.x - px, m.z - pz);
      const d = wrapAngle(yaw - a);
      const dist = Math.hypot(m.x - px, m.z - pz);
      const x = width / 2 + Math.max(-1, Math.min(1, d / (fov / 2))) * width / 2;
      items.push(`<div class="cmark ${m.kind}" title="${m.label}" style="left:${x}px">${m.icon ?? glyph(m.kind === 'poi' ? 'missao' : 'casa')}<span style="font-size:9px;margin-left:3px;opacity:.8">${dist > 8 ? Math.round(dist) + 'm' : ''}</span></div>`);
    }
    this.compassStrip.innerHTML = items.join('');
  }
  showFps(v: boolean) { this.fps.classList.toggle('hidden', !v); }
  setFps(text: string) { this.fps.textContent = text; }

  update(dt: number) {
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.classList.remove('show'); }
    if (this.regionTimer > 0) { this.regionTimer -= dt; if (this.regionTimer <= 0) this.region.classList.remove('show'); }
    for (const f of this.feedItems) {
      f.t -= dt;
      if (f.t < 0.6 && !f.el.classList.contains('out')) f.el.classList.add('out');
    }
    while (this.feedItems.length && this.feedItems[0].t < 0) this.feedItems.shift()!.el.remove();
  }
}
