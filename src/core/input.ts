// Keyboard + mouse (pointer lock) + gamepad, polled once per frame.
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  mouseDX = 0; mouseDY = 0; wheel = 0;
  mouseDown = [false, false, false];
  private mousePressed = [false, false, false];
  private mouseReleased = [false, false, false];
  locked = false;
  /** gamepad analog */
  padMove = { x: 0, y: 0 }; padLook = { x: 0, y: 0 };
  private padPrev: boolean[] = [];
  private padNow: boolean[] = [];
  usingPad = false;
  /** on-screen touch controls (phones/tablets) */
  usingTouch = false;
  touchMove = { x: 0, y: 0 };
  enabled = true;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' && e.code !== 'Escape') return;
      if (['Tab', 'Space', 'AltLeft', 'F1'].includes(e.code) || (e.code.startsWith('Arrow'))) e.preventDefault();
      // use e.repeat (not the held set): browsers swallow the Esc keyup that releases pointer lock,
      // which used to leave Escape "held" forever so later presses never registered
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      this.usingPad = false;
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); this.released.add(e.code); });
    window.addEventListener('blur', () => { this.down.clear(); this.mouseDown = [false, false, false]; });
    window.addEventListener('mousemove', (e) => {
      if (this.locked) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.mouseDown[e.button] = true; this.mousePressed[e.button] = true; this.usingPad = false;
    });
    window.addEventListener('mouseup', (e) => { if (this.mouseDown[e.button]) this.mouseReleased[e.button] = true; this.mouseDown[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.down.delete('Escape');
    });
  }

  // ---- virtual input fed by the touch overlay ----
  virtualKey(code: string, isDown: boolean) {
    if (isDown) { if (!this.down.has(code)) this.pressed.add(code); this.down.add(code); }
    else if (this.down.has(code)) { this.down.delete(code); this.released.add(code); }
  }
  virtualMouse(btn: number, isDown: boolean) {
    if (isDown) { if (!this.mouseDown[btn]) this.mousePressed[btn] = true; this.mouseDown[btn] = true; }
    else { if (this.mouseDown[btn]) this.mouseReleased[btn] = true; this.mouseDown[btn] = false; }
  }
  addLook(dx: number, dy: number) { this.mouseDX += dx; this.mouseDY += dy; }
  /** Drop every held virtual key/button (e.g. when a menu opens over the controls). */
  releaseAll() {
    for (const c of this.down) this.released.add(c);
    this.down.clear();
    this.mouseDown = [false, false, false];
    this.touchMove.x = this.touchMove.y = 0;
  }

  requestLock() {
    if (this.usingTouch) return;
    if (document.pointerLockElement !== this.canvas) {
      try {
        const p = (this.canvas as any).requestPointerLock?.({ unadjustedMovement: false });
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* ignore */ }
    }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  /** Use up this frame's presses (keys and gamepad buttons) so nothing else acts on them. */
  consume(codes: string[], padButtons: number[] = []) {
    for (const c of codes) this.pressed.delete(c);
    for (const b of padButtons) this.padPrev[b] = true;
    this.mousePressed = [false, false, false];
  }

  isDown(code: string) { return this.enabled && this.down.has(code); }
  wasPressed(code: string) { return this.enabled && this.pressed.has(code); }
  wasReleased(code: string) { return this.released.has(code); }
  mouse(btn: number) { return this.enabled && this.mouseDown[btn]; }
  mouseClicked(btn: number) { return this.enabled && this.mousePressed[btn]; }
  mouseUp(btn: number) { return this.mouseReleased[btn]; }
  pad(i: number) { return this.enabled && !!this.padNow[i]; }
  padPressed(i: number) { return this.enabled && !!this.padNow[i] && !this.padPrev[i]; }

  /** Call at the start of each frame. */
  pollGamepad() {
    const pads = navigator.getGamepads?.() ?? [];
    const gp = [...pads].find((p) => p && p.connected);
    this.padPrev = this.padNow;
    this.padNow = [];
    if (!gp) { this.padMove.x = this.padMove.y = this.padLook.x = this.padLook.y = 0; return; }
    const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
    this.padMove.x = dz(gp.axes[0] ?? 0); this.padMove.y = dz(gp.axes[1] ?? 0);
    this.padLook.x = dz(gp.axes[2] ?? 0); this.padLook.y = dz(gp.axes[3] ?? 0);
    this.padNow = gp.buttons.map((b) => b.pressed);
    if (this.padNow.some(Boolean) || Math.abs(this.padMove.x) + Math.abs(this.padMove.y) + Math.abs(this.padLook.x) > 0) this.usingPad = true;
  }
  /** Call at the end of each frame. */
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.mouseDX = this.mouseDY = this.wheel = 0;
    this.mousePressed = [false, false, false];
    this.mouseReleased = [false, false, false];
  }
}
