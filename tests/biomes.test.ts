import { describe, expect, it } from 'vitest';
import { climateAt } from '../src/world/biomeWeather';
import { TILE, tileSpots, variantFor } from '../src/world/continentLife';
import { biomeAt } from '../src/world/continents';
import { worldHeight } from '../src/world/terrain';

const spotsAround = (x: number, z: number) => {
  const ti = Math.floor(x / TILE), tj = Math.floor(z / TILE);
  const out = [];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) out.push(...tileSpots(ti + di, tj + dj));
  return out;
};

describe('biomas de verdade (fase 2)', () => {
  it('o ar é normal na ilha inicial e no mar', () => {
    for (const [x, z] of [[0, 0], [-60, 90], [0, 420], [480, 60]]) {
      const c = climateAt(x, z, worldHeight(x, z));
      expect(c.snow).toBe(0);
      expect(c.heat).toBe(0);
    }
  });

  it('neva no gelo e faz calor no deserto', () => {
    expect(biomeAt(0, -3500)).toBe('gelo');
    expect(climateAt(0, -3500, worldHeight(0, -3500)).snow).toBeGreaterThan(0.5);
    expect(biomeAt(1080, -2520)).toBe('deserto');
    expect(climateAt(1080, -2520, worldHeight(1080, -2520)).heat).toBeGreaterThan(0.5);
  });

  it('pinheiros com neve no frio, verdes no calor', () => {
    expect(variantFor('pinheiro', 'gelo', 10, 0.3)).toBeLessThan(2);
    expect(variantFor('pinheiro', 'montanha', 40, 0.9)).toBeLessThan(2);
    expect(variantFor('pinheiro', 'floresta', 10, 0.3)).toBeGreaterThanOrEqual(2);
  });

  it('o deserto tem cactos e arbustos secos, sem árvores comuns', () => {
    const types = new Set(spotsAround(1080, -2520).filter((s) => biomeAt(s.x, s.z) === 'deserto').map((s) => s.type));
    expect(types.has('cacto')).toBe(true);
    expect(types.has('arbusto_seco')).toBe(true);
    expect(types.has('arvore')).toBe(false);
  });

  it('o gelo tem pinheiros nevados e nenhuma palmeira', () => {
    const ice = spotsAround(0, -3500).filter((s) => biomeAt(s.x, s.z) === 'gelo');
    const pines = ice.filter((s) => s.type === 'pinheiro');
    expect(pines.length).toBeGreaterThan(3);
    expect(pines.every((s) => s.variant < 2)).toBe(true);
    expect(ice.some((s) => s.type === 'palmeira' || s.type === 'arvore')).toBe(false);
  });
});
