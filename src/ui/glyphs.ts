// The interface's own line icons (no emoji): one small SVG path set per symbol, drawn with the current text colour.
// Used in HTML (glyph(name) → inline <svg>) and on canvases (drawGlyph → Path2D), e.g. the map pins.
// 24 × 24 grid, round strokes; a few shapes are filled (`fill` list).

interface GlyphDef { d: string; fill?: string }

export const GLYPHS = {
  // combat / skills
  espada: { d: 'M14.5 3.5 20.5 3.5 20.5 9.5 9 21 3 15Z M6 12l6 6 M4.5 19.5l-1.5 1.5' },
  espadas: { d: 'M4 4l9 9 M4 4h4 M4 4v4 M20 4l-9 9 M20 4h-4 M20 4v4 M7 17l-3 3 M17 17l3 3 M5.5 14.5l4 4 M18.5 14.5l-4 4' },
  alvo: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9Z', fill: 'M12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Z' },
  brilho: { d: 'M12 2.5c.8 4.8 2.2 6.2 7 7-4.8.8-6.2 2.2-7 7-.8-4.8-2.2-6.2-7-7 4.8-.8 6.2-2.2 7-7Z M19 15.5c.3 1.9.9 2.5 2.8 2.8-1.9.3-2.5.9-2.8 2.8-.3-1.9-.9-2.5-2.8-2.8 1.9-.3 2.5-.9 2.8-2.8Z' },
  punho: { d: 'M7 10V6.5a1.5 1.5 0 0 1 3 0V9 M10 9V5.5a1.5 1.5 0 0 1 3 0V9 M13 9V6a1.5 1.5 0 0 1 3 0v4 M16 10V8.5a1.5 1.5 0 0 1 3 0V14c0 4-3 7-7 7h-1c-3 0-5-2-5-5v-3.5a1.5 1.5 0 0 1 3 0V13' },
  escudo: { d: 'M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z M12 3v18' },
  vigor: { d: 'M13 2.5 5.5 13.5h5.5L10 21.5l8-11.5h-5.5Z' },
  redemoinho: { d: 'M4 7c4-3 13-3 16 0 M6 11c3-2 9-2 12 0 M8 15c2-1.5 6-1.5 8 0 M10 19c1-.8 3-.8 4 0' },
  olho: { d: 'M2.5 12C5 7.5 8.3 5.5 12 5.5S19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12Z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z' },
  pena: { d: 'M20 4C11 4 6 9 6 18 M20 4c0 8-5 12-11 12 M6 18l-2.5 2.5 M10 12h5 M8.5 15h4' },
  pedra: { d: 'M4 16.5 6.5 9 12 6l5.5 2 2.5 7-4 3.5H8Z M9 10.5l3-1.5 2.5 1' },
  bota: { d: 'M8 3h5v8l6 3.5c1.3.8 1.5 2.5 1.5 3.5v1.5H4V16l2-2V3 M4 17h16.5' },
  lampada: { d: 'M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z M9.5 19h5 M10.5 21.5h3' },
  cristal: { d: 'M12 2.5 18 9l-6 12.5L6 9Z M6 9h12 M9.5 9 12 21.5 14.5 9 M12 2.5 9.5 9 M12 2.5 14.5 9' },
  gota: { d: 'M12 3C9 7.5 6.5 10.5 6.5 14a5.5 5.5 0 0 0 11 0C17.5 10.5 15 7.5 12 3Z M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5' },
  onda: { d: 'M2.5 15c2.5 0 2.5-2 4.75-2s2.25 2 4.75 2 2.5-2 4.75-2 2.25 2 4.75 2 M2.5 19.5c2.5 0 2.5-2 4.75-2s2.25 2 4.75 2 2.5-2 4.75-2 2.25 2 4.75 2 M5 10.5C6 6 9.5 4 13 4.5c-2 1-3 2.6-3 4.5' },
  lua: { d: 'M15.5 3.5A8.5 8.5 0 1 0 20.5 15 7 7 0 0 1 15.5 3.5Z' },
  sol: { d: 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9Z M12 2v2.5 M12 19.5V22 M2 12h2.5 M19.5 12H22 M4.9 4.9l1.8 1.8 M17.3 17.3l1.8 1.8 M4.9 19.1l1.8-1.8 M17.3 6.7l1.8-1.8' },
  nuvem: { d: 'M7 18.5h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.3 1.6A3.3 3.3 0 0 0 7 18.5Z' },
  chuva: { d: 'M7 14.5h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.3 1.6A3.3 3.3 0 0 0 7 14.5Z M8.5 17.5l-1 3 M12.5 17.5l-1 3 M16.5 17.5l-1 3' },
  // world / status
  chama: { d: 'M12 21.5c-3.9 0-6.5-2.6-6.5-6.2 0-3.9 3.3-6 3.8-10.3 2.4 1.6 3.4 3.6 3.2 6 1-.7 1.7-1.8 1.9-3.2 2.4 2 4.1 4.7 4.1 7.5 0 3.6-2.6 6.2-6.5 6.2Z M12 21.5c-1.7 0-2.8-1.1-2.8-2.7 0-1.8 1.6-2.7 2.8-4.6 1.2 1.9 2.8 2.8 2.8 4.6 0 1.6-1.1 2.7-2.8 2.7Z' },
  lenha: { d: 'M3.5 15.5 17 8.5 M5 19 18.5 12 M17 8.5a1.8 1.8 0 1 1 1.5 3.5 M3.5 15.5A1.8 1.8 0 0 0 5 19 M9 6l2 2.5 M14 15.5l1.5 2' },
  tocha: { d: 'M10.5 21.5 9.5 11h5l-1 10.5Z M9 11h6 M12 9.5c-2 0-3-1.3-3-3 0-1.9 1.6-2.6 2-4.5 1.3.8 1.8 1.8 1.7 3 .5-.3.9-.9 1-1.6 1.1 1 1.3 2 1.3 3.1 0 1.7-1 3-3 3Z' },
  barraca: { d: 'M12 4 2.5 20h19Z M12 4v16 M8.5 20 12 13.5l3.5 6.5 M12 4l-1.5-2 M12 4l1.5-2' },
  picareta: { d: 'M3 8.5C7 4 13.5 3 19 5.5 M19 5.5 21 4 M19 5.5 9 21' },
  perigo: { d: 'M12 3.5 21.5 20h-19Z M12 9.5v5', fill: 'M12 16.2a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4Z' },
  estrela: { d: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8Z' },
  interrogacao: { d: 'M8.5 8.5a3.5 3.5 0 1 1 5.3 3c-1.1.7-1.8 1.4-1.8 2.8V15', fill: 'M12 17.8a1.3 1.3 0 1 0 0 2.6a1.3 1.3 0 1 0 0-2.6Z' },
  pino: { d: 'M12 21.5s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0c0 5-6.5 11.2-6.5 11.2Z M12 7.5a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6Z' },
  casa: { d: 'M3.5 11 12 4l8.5 7 M6 9.5V20h12V9.5 M10 20v-5h4v5' },
  missao: { d: 'M6 3v18 M6 4h11l-2.5 4L17 12H6' },
  pessoa: { d: 'M12 3.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7Z M4.5 21c.6-4.3 3.6-7 7.5-7s6.9 2.7 7.5 7' },
  // interface / touch
  mapa: { d: 'M3 6.5 8.5 4l7 2.5 5.5-2.5v13l-5.5 2.5-7-2.5L3 19.5Z M8.5 4v13 M15.5 6.5v13' },
  mochila: { d: 'M7 8.5A3.5 3.5 0 0 1 10.5 5h3A3.5 3.5 0 0 1 17 8.5V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1Z M10 5V3.5h4V5 M7 12h10 M10 12v2.5h4V12' },
  menu: { d: 'M4.5 7h15 M4.5 12h15 M4.5 17h15' },
  maca: { d: 'M12 7.5c-1.5-1.2-5.5-1.4-6.6 1.9-1.1 3.5.8 9.6 4 10.6 1 .3 1.8-.3 2.6-.3s1.6.6 2.6.3c3.2-1 5.1-7.1 4-10.6-1.1-3.3-5.1-3.1-6.6-1.9Z M12 7.5c0-2 .8-3.5 2.5-4.5' },
  mao: { d: 'M8 12V5.5a1.5 1.5 0 0 1 3 0V11 M11 10V4a1.5 1.5 0 0 1 3 0v6 M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6.5 7-2.6 0-4.4-1.4-5.6-3.5L3 13.4a1.5 1.5 0 0 1 2.4-1.8L8 14' },
  correr: { d: 'M14.5 3.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z M7 21l3-5.5 3 2.5 1-6 M9.5 9.5l3-1.5 3.5 3 3 .5 M14 12l-3.5-1L8 13.5 M4 12.5l3-.5' },
  check: { d: 'M5 12.5l4.5 4.5L19 7.5' },
  fechar: { d: 'M6 6l12 12 M18 6 6 18' },
  voltar: { d: 'M10 6l-6 6 6 6 M4 12h16' },
  martelo: { d: 'M13.5 5.5 8 11 M4.5 20.5 12 13 M10 7.5l3.5-3.5 5 1 1.5 1.5-3 3-1.5-1.5-2.5 2.5' },
  girar: { d: 'M4 13c0 3 3.6 5 8 5s8-2 8-5-3.6-5-8-5 M15 5l-3 3 3 3' },
  seta_cima: { d: 'M12 19V5 M6 11l6-6 6 6' },
  seta_baixo: { d: 'M12 5v14 M6 13l6 6 6-6' },
} satisfies Record<string, GlyphDef>;

export type GlyphName = keyof typeof GLYPHS;

/** inline SVG for HTML (inherits the text colour and size: 1.15em by default) */
export function glyph(name: GlyphName, cls = ''): string {
  const g: GlyphDef = GLYPHS[name];
  return `<svg class="glyph${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${g.d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>${g.fill ? `<path d="${g.fill}" fill="currentColor"/>` : ''}</svg>`;
}

export const isGlyph = (s: string): s is GlyphName => s in GLYPHS;

const paths = new Map<string, [Path2D, Path2D | null]>();
/** draws a glyph centred at (x, y) on a canvas, `size` px wide */
export function drawGlyph(ctx: CanvasRenderingContext2D, name: GlyphName, x: number, y: number, size: number, color: string) {
  let p = paths.get(name);
  if (!p) { const g: GlyphDef = GLYPHS[name]; p = [new Path2D(g.d), g.fill ? new Path2D(g.fill) : null]; paths.set(name, p); }
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(p[0]);
  if (p[1]) ctx.fill(p[1]);
  ctx.restore();
}
