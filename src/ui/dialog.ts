const $ = (id: string) => document.getElementById(id)!;

export interface DialogOption { label: string; action: () => void }
export interface DialogLine { text: string; options?: DialogOption[] }

/** Typewriter dialog box with options; Enter/E/click advances. */
export class DialogBox {
  private el = $('dialog'); private nameEl = $('dialog-name'); private textEl = $('dialog-text'); private opts = $('dialog-opts');
  private lines: DialogLine[] = [];
  private idx = 0;
  private shown = 0;
  private full = '';
  private onEnd: () => void = () => {};
  open = false;
  constructor() {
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
  private showLine() {
    const l = this.lines[this.idx];
    this.full = l.text; this.shown = 0;
    this.textEl.textContent = '';
    this.opts.innerHTML = '';
  }
  private renderOptions() {
    const l = this.lines[this.idx];
    this.opts.innerHTML = '';
    const opts = l.options ?? [{ label: this.idx < this.lines.length - 1 ? 'Continuar ›' : 'Até mais', action: () => {} }];
    opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'btn' + (i === 0 ? ' primary' : '');
      b.textContent = o.label;
      b.addEventListener('click', () => { o.action(); this.next(); });
      this.opts.appendChild(b);
    });
  }
  /** keyboard advance */
  advance() {
    if (!this.open) return;
    if (this.shown < this.full.length) { this.shown = this.full.length; this.textEl.textContent = this.full; this.renderOptions(); return; }
    const l = this.lines[this.idx];
    if (l.options && l.options.length) { l.options[0].action(); }
    this.next();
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
