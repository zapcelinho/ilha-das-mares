import { describe, expect, it } from 'vitest';
import { CURE_SLICES, sanitizeCures, sliceAngle, sliceAt, wheelEntries, WHEEL_SLICES } from '../src/gameplay/loadout';
import { HOTBAR } from '../src/gameplay/items';

describe('roda de itens', () => {
  it('cada fatia aponta para ela mesma', () => {
    for (let i = 0; i < WHEEL_SLICES; i++) {
      const a = sliceAngle(i);
      expect(sliceAt(Math.cos(a) * 80, Math.sin(a) * 80)).toBe(i);
    }
  });
  it('no centro não escolhe nada', () => {
    expect(sliceAt(3, -5)).toBe(-1);
  });
  it('a mão fica no topo e as curas embaixo', () => {
    expect(sliceAt(0, -100)).toBe(0);
    const e = wheelEntries();
    expect(e[0]).toEqual({ kind: 'tool', tool: 'mao' });
    for (const s of CURE_SLICES) expect(e[s].kind).toBe('cure');
    expect(sliceAt(0, 100)).toBeOneOf([...CURE_SLICES]);
    // todas as ferramentas aparecem uma vez
    const tools = e.filter((x) => x.kind === 'tool').map((x) => (x as { tool: string }).tool);
    expect(new Set(tools)).toEqual(new Set(HOTBAR));
  });
  it('curas inválidas de saves antigos viram as padrão', () => {
    expect(sanitizeCures(undefined)).toEqual(['fruta', 'peixe_assado']);
    expect(sanitizeCures(['bandagem', 'madeira'])).toEqual(['bandagem', 'peixe_assado']);
  });
});
