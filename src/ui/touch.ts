import type { Input } from '../core/input';

const $ = (id: string) => document.getElementById(id)!;

/** True on phones/tablets (coarse primary pointer with touch support). */
export function isTouchDevice() {
  return navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
}

/**
 * On-screen controls for touch screens: a floating joystick on the left, camera drag on the
 * rest of the screen and action buttons on the right. Everything is fed into {@link Input}
 * as virtual keys / mouse buttons, so the game logic stays the same as on PC.
 */
export class TouchControls {
  readonly el = $('touch');
  private stickZone = $('touch-stick');
  private stickBase = this.el.querySelector<HTMLElement>('.stick-base')!;
  private knob = $('stick-knob');
  private useBtn = $('touch-use');
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private lookIds = new Map<number, { x: number; y: number }>();
  private visible = false;
  enabled = false;
  /** camera drag speed (multiplies the mouse sensitivity path) */
  lookScale = 1.7;

  constructor(private input: Input) {
    if (isTouchDevice()) this.enable();
    // touchscreen laptops etc.: switch to touch controls on the first real touch
    window.addEventListener('touchstart', () => { if (!this.enabled) this.enable(); }, { once: true, passive: true });
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && this.enabled && !isTouchDevice()) this.disable(); });
    this.bindStick();
    this.bindLook();
    this.bindButtons();
    this.bindHotbar();
  }

  private enable() {
    this.enabled = true;
    this.input.usingTouch = true;
    document.body.classList.add('touch-ui');
    if (this.visible) this.el.classList.remove('hidden');
  }
  private disable() {
    this.enabled = false;
    this.input.usingTouch = false;
    document.body.classList.remove('touch-ui');
    this.el.classList.add('hidden');
    this.reset();
  }

  /** Called every frame: controls only show while the player is in control. */
  setVisible(v: boolean) {
    if (v === this.visible) return;
    this.visible = v;
    if (!this.enabled) return;
    this.el.classList.toggle('hidden', !v);
    if (!v) this.reset();
  }

  setUseReady(ready: boolean) { this.useBtn.classList.toggle('ready', ready); }
  /** the game owns the crouch toggle; the button just shows it */
  setCrouch(on: boolean) { this.el.querySelector('[data-key="KeyC"]')?.classList.toggle('on', on); }

  private reset() {
    this.stickId = null;
    this.lookIds.clear();
    this.stickZone.classList.remove('active');
    this.stickBase.style.left = this.stickBase.style.top = this.stickBase.style.bottom = '';
    this.knob.style.transform = '';
    this.el.querySelectorAll('.tbtn.on').forEach((b) => b.classList.remove('on'));
    if (this.input.usingTouch) this.input.releaseAll();
  }

  private bindStick() {
    const z = this.stickZone;
    const R = 52;
    const move = (e: PointerEvent) => {
      let dx = e.clientX - this.stickOrigin.x, dy = e.clientY - this.stickOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const k = Math.min(1, d / R);
      const n = d > 6 ? k / Math.max(d, 1e-3) : 0;
      this.input.touchMove.x = (e.clientX - this.stickOrigin.x) * n;
      this.input.touchMove.y = (e.clientY - this.stickOrigin.y) * n;
    };
    z.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      capture(z, e.pointerId);
      // floating stick: the base jumps under the thumb
      const zr = z.getBoundingClientRect();
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickBase.style.left = `${e.clientX - zr.left - 66}px`;
      this.stickBase.style.top = `${e.clientY - zr.top - 66}px`;
      this.stickBase.style.bottom = 'auto';
      z.classList.add('active');
      move(e);
    });
    z.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) move(e); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.input.touchMove.x = this.input.touchMove.y = 0;
      this.knob.style.transform = '';
      this.stickBase.style.left = this.stickBase.style.top = this.stickBase.style.bottom = '';
      z.classList.remove('active');
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
  }

  private bindLook() {
    const area = $('touch-look');
    area.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(area, e.pointerId);
      this.lookIds.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    area.addEventListener('pointermove', (e) => {
      const p = this.lookIds.get(e.pointerId);
      if (!p) return;
      this.input.addLook((e.clientX - p.x) * this.lookScale, (e.clientY - p.y) * this.lookScale);
      p.x = e.clientX; p.y = e.clientY;
    });
    const end = (e: PointerEvent) => { this.lookIds.delete(e.pointerId); };
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
  }

  private bindButtons() {
    this.el.querySelectorAll<HTMLElement>('.tbtn').forEach((b) => {
      const key = b.dataset.key, mouse = b.dataset.mouse, toggle = b.dataset.toggle;
      const press = (down: boolean) => {
        if (key) this.input.virtualKey(key, down);
        if (mouse !== undefined) this.input.virtualMouse(Number(mouse), down);
      };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        capture(b, e.pointerId);
        if (toggle) {
          const on = !b.classList.contains('on');
          b.classList.toggle('on', on);
          this.input.virtualKey(toggle, on);
          return;
        }
        if (key !== 'KeyC') b.classList.add('on');
        press(true);
      });
      const up = (e: PointerEvent) => {
        e.preventDefault();
        if (toggle) return;
        if (key !== 'KeyC') b.classList.remove('on');
        press(false);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  private bindHotbar() {
    $('hotbar').addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      const slot = (e.target as HTMLElement).closest<HTMLElement>('.slot');
      if (!slot) return;
      e.preventDefault();
      const idx = Array.from(slot.parentElement!.children).indexOf(slot);
      const code = `Digit${idx + 1}`;
      this.input.virtualKey(code, true);
      setTimeout(() => this.input.virtualKey(code, false), 60);
    });
  }
}

function capture(el: HTMLElement, id: number) { try { el.setPointerCapture(id); } catch { /* synthetic or already-lifted pointer */ } }
