import { describe, expect, it } from 'vitest';
import { GOD_PLACES, godKit } from '../src/gameplay/godMode';
import { worldHeight } from '../src/world/terrain';
import { ITEMS } from '../src/gameplay/items';

describe('modo Deus', () => {
  it('todo lugar de teleporte fica em terra firme, acima da maré alta', () => {
    for (const p of GOD_PLACES) expect(worldHeight(p.x, p.z), p.name).toBeGreaterThan(p.tidal ? -2.5 : 1.8);
  });
  it('o kit tem todos os itens, ferramentas uma vez só', () => {
    const kit = new Map(godKit());
    expect(kit.size).toBe(Object.keys(ITEMS).length);
    expect(kit.get('machado')).toBe(1);
    expect(kit.get('madeira')).toBe(50);
    expect(kit.get('fragmento')).toBe(3);
  });
});
