import { describe, expect, it } from 'vitest';
import { Explored } from '../src/gameplay/explored';

describe('mapa: lugares explorados', () => {
  it('um jogo novo já conhece a ilha inicial, e nada longe dela', () => {
    const e = new Explored();
    expect(e.has(0, 0)).toBe(true);
    expect(e.has(-60, 100)).toBe(true);
    expect(e.has(0, -1500)).toBe(false);
  });
  it('andar revela em volta e salva/carrega igual', () => {
    const e = new Explored();
    expect(e.reveal(0, -1500, 220)).toBe(true);
    expect(e.reveal(0, -1500, 220)).toBe(false);
    expect(e.has(150, -1500)).toBe(true);
    const f = new Explored();
    f.load(e.toJSON(), 0, 0);
    expect(f.cells.size).toBe(e.cells.size);
    expect(f.has(150, -1500)).toBe(true);
  });
  it('save antigo (sem a lista) revela onde o jogador está', () => {
    const f = new Explored();
    f.load(undefined, 800, -2000);
    expect(f.has(800, -2000)).toBe(true);
  });
});
