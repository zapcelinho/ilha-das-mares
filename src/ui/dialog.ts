const $ = (id: string) => document.getElementById(id)!;

export interface DialogOption { label: string; action: () => void }
export interface DialogLine { text: string; options?: DialogOption[] }

/**
 * Typewriter dialog box, played with the keyboard while the mouse stays captured (no cursor):
 * E / Enter / Space / click finish the line, go to the next one and close the box after the last.
 * Lines with choices: W/S, the arrows or the mouse wheel pick one (or press its number), E confirms.
 * On touch screens the buttons are tapped as before.
 */
export class DialogBox {
  private el = $('dialog'); private nameEl = $('dialog-name'); private textEl = $('dialog-text'); private opts = $('dialog-opts');
  private hint: HTMLElement;
  private lines: DialogLine[] = [];
  private idx = 0;
  private shown = 0;
  private full = '';
  private sel = 0;
  private buttons: HTMLButtonElement[] = [];
  private onEnd: () => void = () => {};
  open = false;
  constructor() {
    this.hint = document.createElement('div');
    this.hint.className = 'dialog-hint';
    this.el.appendChild(this.hint);
    // tapping the text (touch screens) finishes the typewriter, like pressing E
    this.el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (this.shown < this.full.length) this.advance();
    });
  }

  start(name: string, lines: DialogLine[], onEnd: () => void = () => {}) {
    this.nameEl.textContent = name;
    this.lines = lines; this.idx = 0; this.onEnd = onEnd;
    this.open = true;
    this.el.classList.remove('hidden');
    this.showLine();
  }
  private get choices(): DialogOption[] | null {
    const o = this.lines[this.idx]?.options;
    return o && o.length ? o : null;
  }
  private showLine() {
    const l = this.lines[this.idx];
    this.full = l.text; this.shown = 0; this.sel = 0;
    this.textEl.textContent = '';
    this.opts.innerHTML = '';
    this.buttons = [];
    this.hint.innerHTML = '';
  }
  private renderOptions() {
    const last = this.idx >= this.lines.length - 1;
    const opts = this.choices ?? [{ label: last ? 'Até mais' : 'Continuar ›', action: () => {} }];
    this.opts.innerHTML = '';
    this.buttons = opts.map((o, i) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.innerHTML = (this.choices ? `<kbd>${i + 1}</kbd> ` : '') + o.label;
      b.addEventListener('click', () => this.choose(i));
      b.addEventListener('mouseenter', () => this.select(i));
      this.opts.appendChild(b);
      return b;
    });
    this.select(this.sel);
    this.hint.innerHTML = this.choices
      ? '<kbd>W</kbd><kbd>S</kbd> escolher · <kbd>E</kbd> confirmar'
      : `<kbd>E</kbd> ${last ? 'fechar' : 'continuar'}`;
  }
  private select(i: number) {
    if (!this.buttons.length) return;
    this.sel = (i + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((b, k) => b.classList.toggle('primary', k === this.sel));
  }
  /** move the highlighted choice (keyboard / wheel) */
  move(delta: number) { if (this.open && this.shown >= this.full.length && this.choices) this.select(this.sel + delta); }
  /** pick a choice by its number (0-based); ignored on lines without choices */
  pick(i: number) {
    if (!this.open || !this.choices || i >= this.choices.length) return;
    if (this.shown < this.full.length) this.finishLine();
    this.choose(i);
  }
  private finishLine() { this.shown = this.full.length; this.textEl.textContent = this.full; this.renderOptions(); }
  private choose(i: number) {
    const c = this.choices;
    if (c) c[Math.min(i, c.length - 1)].action();
    this.next();
  }
  /** E / Enter / Space / click: finish the line, then confirm (the highlighted choice) and go on */
  advance() {
    if (!this.open) return;
    if (this.shown < this.full.length) { this.finishLine(); return; }
    this.choose(this.sel);
  }
  private next() {
    if (!this.open) return;
    this.idx++;
    if (this.idx >= this.lines.length) this.close();
    else this.showLine();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.add('hidden');
    this.onEnd();
  }
  update(dt: number) {
    if (!this.open || this.shown >= this.full.length) return;
    this.shown = Math.min(this.full.length, this.shown + dt * 55);
    this.textEl.textContent = this.full.slice(0, Math.floor(this.shown));
    if (this.shown >= this.full.length) this.renderOptions();
  }
}
