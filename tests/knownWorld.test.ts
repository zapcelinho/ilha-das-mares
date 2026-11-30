import { describe, expect, it } from 'vitest';
import { biomeAt, contRegionAt, continentHeight } from '../src/world/continents';
import { KNOWN_REGIONS, LAKE, RIVER, VOLCANO, regionWeight } from '../src/world/knownWorld';

describe('mundo conhecido (continente desenhado à mão)', () => {
  it('cada região tem o bioma que o desenho promete no centro', () => {
    for (const r of KNOWN_REGIONS) {
      if (r.line || r.id === 'kw_cinzas') continue;
      expect(regionWeight(r, r.x, r.z), r.id).toBeGreaterThan(0.6);
      expect(biomeAt(r.x, r.z), r.id).toBe(r.biome);
    }
    expect(biomeAt(0, -2830)).toBe('montanha'); // Serra do Trovão
  });
  it('o lago tem água no meio e terra em volta', () => {
    expect(continentHeight(LAKE.x, LAKE.z)).toBeLessThan(-3);
    expect(continentHeight(LAKE.x + LAKE.r * 1.6, LAKE.z)).toBeGreaterThan(2);
  });
  it('o rio corre do lago até o mar sem secar no caminho (água da maré)', () => {
    const p = RIVER.path;
    for (let i = 0; i < p.length - 1; i++) for (let t = 0; t < 1; t += 0.1) {
      const x = p[i][0] + (p[i + 1][0] - p[i][0]) * t, z = p[i][1] + (p[i + 1][1] - p[i][1]) * t;
      expect(continentHeight(x, z), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThan(-1.7);
    }
  });
  it('o vulcão é alto e tem cratera', () => {
    const rim = Math.max(...[0, 1, 2, 3].map((k) => continentHeight(VOLCANO.x + Math.cos(k * 1.57) * VOLCANO.rim, VOLCANO.z + Math.sin(k * 1.57) * VOLCANO.rim)));
    expect(rim).toBeGreaterThan(70);
    expect(continentHeight(VOLCANO.x, VOLCANO.z)).toBeLessThan(rim - 20);
  });
  it('os lugares têm nome', () => {
    expect(contRegionAt(LAKE.x, LAKE.z)?.name).toBe('Lago Espelho');
    expect(contRegionAt(VOLCANO.x + 150, VOLCANO.z)?.name).toBe('Monte Brasa');
    expect(contRegionAt(1080, -2520)?.name).toBe('Deserto das Miragens');
  });
});
