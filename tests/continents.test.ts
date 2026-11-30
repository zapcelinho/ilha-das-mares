import { describe, expect, it } from 'vitest';
import { biomeAt, CONT, continentalness, continentHeight } from '../src/world/continents';

const land = (x: number, z: number) => continentHeight(x, z) > 0.5;

describe('continentes', () => {
  it('ao norte da ilha começa o continente, ligado por terra (península)', () => {
    // walking north along the isthmus from the island's shore, the ground never dips into the sea
    for (let z = -220; z >= -1200; z -= 20) expect(land(CONT.neck[1][0] * 0 + 0, z) || land(-8, z) || land(8, z)).toBe(true);
    expect(land(-150, -2000)).toBe(true); // deep inside the home continent
  });
  it('ao sul, leste e oeste da ilha o mar continua aberto', () => {
    for (const [x, z] of [[0, 420], [480, 60], [-480, 60], [360, 360], [-360, 380]]) expect(land(x, z)).toBe(false);
  });
  it('outros continentes só aparecem a partir de ~2 km da ilha (fora do continente de casa)', () => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      for (const r of [900, 1400, 1900]) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const nearHome = Math.hypot((x - CONT.home.x) / CONT.home.rx, (z - CONT.home.z) / CONT.home.rz) < 1.35 || z < -300;
        if (!nearHome) expect(continentalness(x, z)).toBeLessThan(0);
      }
    }
  });
  it('existe mais terra longe (outros continentes)', () => {
    let n = 0;
    for (let i = 0; i < 400; i++) { const a = i * 2.39996, r = 3000 + (i % 20) * 300; if (land(Math.cos(a) * r, Math.sin(a) * r)) n++; }
    expect(n).toBeGreaterThan(40); // some land out there…
    expect(n).toBeLessThan(330); // …but not all of it
  });
  it('perto do começo o clima é ameno; mais longe aparecem deserto, gelo e montanhas', () => {
    for (const [x, z] of [[0, -400], [-100, -800], [100, -700]]) expect(['campo', 'floresta']).toContain(biomeAt(x, z));
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) { const a = i * 2.39996, r = 1500 + (i % 60) * 120; seen.add(biomeAt(Math.cos(a) * r, Math.sin(a) * r)); }
    for (const b of ['campo', 'floresta', 'deserto', 'gelo', 'montanha']) expect(seen.has(b)).toBe(true);
  });
  it('é determinístico (o mesmo lugar é sempre igual)', () => {
    expect(continentHeight(1234.5, -2345.6)).toBe(continentHeight(1234.5, -2345.6));
  });
});

import { worldHeight } from '../src/world/terrain';
describe('península', () => {
  it('dá para ir andando da ilha até o continente: terra firme acima da maré mais alta o caminho todo', () => {
    for (let z = -60; z >= -1300; z -= 10) {
      const best = Math.max(...[-30, -15, 0, 15, 30].map((x) => worldHeight(x, z)));
      expect(best, `z = ${z}`).toBeGreaterThan(1.8);
    }
  });
});
