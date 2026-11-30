import { describe, expect, it } from 'vitest';
import { assignSlot, defaultWheel, loadWheel, saveWheel, sliceAngle, sliceAt, trayCures, WHEEL_SLICES, type WheelSlot } from '../src/gameplay/loadout';

describe('roda de itens', () => {
  it('cada fatia aponta para ela mesma', () => {
    for (let i = 0; i < WHEEL_SLICES; i++) {
      const a = sliceAngle(i);
      expect(sliceAt(Math.cos(a) * 80, Math.sin(a) * 80)).toBe(i);
    }
  });
  it('soltar no meio cancela (nenhuma fatia)', () => {
    expect(sliceAt(3, -5)).toBe(-1);
    expect(sliceAt(0, 0)).toBe(-1);
  });
  it('jogo novo: só as mãos no topo, o resto vazio', () => {
    const w = defaultWheel();
    expect(w).toHaveLength(8);
    expect(w[0]).toEqual({ kind: 'tool', tool: 'mao' });
    expect(w.slice(1).every((s) => s === null)).toBe(true);
  });
  it('colocar algo que já está na roda muda de lugar (nunca repete)', () => {
    let w = defaultWheel();
    w = assignSlot(w, 3, { kind: 'item', id: 'bandagem' });
    w = assignSlot(w, 5, { kind: 'item', id: 'bandagem' });
    expect(w[3]).toBeNull();
    expect(w[5]).toEqual({ kind: 'item', id: 'bandagem' });
    w = assignSlot(w, 5, null);
    expect(w.filter(Boolean)).toHaveLength(1);
  });
  it('a bandeja do HUD mostra as duas primeiras curas da roda', () => {
    let w: WheelSlot[] = defaultWheel();
    expect(trayCures(w)).toEqual([null, null]);
    w = assignSlot(w, 6, { kind: 'item', id: 'fruta' });
    w = assignSlot(w, 2, { kind: 'item', id: 'tonico' });
    expect(trayCures(w)).toEqual(['tonico', 'fruta']);
  });
  it('salvar e carregar devolve a mesma roda', () => {
    let w = defaultWheel();
    w = assignSlot(w, 1, { kind: 'tool', tool: 'machado' });
    w = assignSlot(w, 4, { kind: 'item', id: 'peixe_assado' });
    expect(loadWheel(JSON.parse(JSON.stringify(saveWheel(w))), undefined, () => true)).toEqual(w);
  });
  it('save antigo (roda fixa): mantém as ferramentas que tinha e as duas curas', () => {
    const owned = new Set(['mao', 'machado', 'arco']);
    const w = loadWheel(undefined, ['bandagem', 'fruta'], (t) => owned.has(t));
    expect(w.slice(0, 5)).toEqual([
      { kind: 'tool', tool: 'mao' }, { kind: 'tool', tool: 'machado' }, { kind: 'tool', tool: 'arco' },
      { kind: 'item', id: 'bandagem' }, { kind: 'item', id: 'fruta' },
    ]);
    expect(w.slice(5).every((s) => s === null)).toBe(true);
  });
  it('save mexido à mão: ignora itens que não cabem na roda e repetidos', () => {
    const w = loadWheel([{ t: 'item', id: 'madeira' }, { t: 'tool', id: 'lanca' }, { t: 'tool', id: 'lanca' }, { t: 'tool', id: 'nada' }], undefined, () => true);
    expect(w[0]).toBeNull();
    expect(w[1]).toEqual({ kind: 'tool', tool: 'lanca' });
    expect(w[2]).toBeNull();
    expect(w[3]).toBeNull();
  });
});
