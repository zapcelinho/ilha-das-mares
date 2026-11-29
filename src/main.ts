import { Game } from './game';
import { glyph, isGlyph } from './ui/glyphs';
import './ui/theme.css';

// buttons written in index.html that ask for an interface icon: <button data-glyph="mapa">
for (const el of document.querySelectorAll<HTMLElement>('[data-glyph]')) { const n = el.dataset.glyph ?? ''; if (isGlyph(n)) el.innerHTML = glyph(n); }

const fill = document.getElementById('load-fill')!;
const msg = document.getElementById('load-msg')!;
const enter = document.getElementById('btn-enter')!;
const loading = document.getElementById('loading')!;

function fail(e: unknown) {
  console.error(e);
  msg.textContent = 'Não foi possível iniciar o WebGL neste navegador. Atualize o navegador ou os drivers de vídeo.';
}

async function start() {
  let game: Game;
  try {
    game = new Game();
  } catch (e) { fail(e); return; }
  await game.boot((p, m) => { fill.style.width = `${Math.round(p * 100)}%`; msg.textContent = m; });
  enter.classList.remove('hidden');
  msg.textContent = 'A ilha está pronta.';
  const go = () => {
    enter.removeEventListener('click', go);
    if (game.touch.enabled) {
      // phones: go fullscreen and landscape when the browser allows it (Android Chrome does; iPhone ignores it)
      const de = document.documentElement as any;
      Promise.resolve(de.requestFullscreen?.({ navigationUI: 'hide' }))
        .then(() => (screen.orientation as any)?.lock?.('landscape'))
        .catch(() => {});
    }
    loading.classList.add('fade');
    setTimeout(() => loading.classList.add('hidden'), 1300);
    game.enter();
  };
  enter.addEventListener('click', go);
  window.addEventListener('keydown', function onKey(e) {
    if (e.code === 'Enter' && !enter.classList.contains('hidden') && !loading.classList.contains('fade')) { window.removeEventListener('keydown', onKey); go(); }
  });
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as any).__zap = game.debug();
}

start().catch(fail);
