import { describe, expect, it } from 'vitest';
import { ARCHI, archipelagoHeight, isleAt, isleHeight, islesNear, isleOf, oceanFloor } from '../src/world/archipelago';
import { CHUNK_M, heightAt, islandHeight, worldHeight } from '../src/world/terrain';
import { isleSpots } from '../src/world/isleLife';
import { CollisionWorld } from '../src/world/collision';
import { POI } from '../src/world/layout';
import { continentHeight } from '../src/world/continents';

describe('arquipélago sem fim', () => {
  it('é determinístico: a mesma célula sempre tem a mesma ilha', () => {
    const a = isleAt(3, -2), b = isleAt(3, -2);
    expect(a).toEqual(b);
    // and a far-away cell is just as stable as a nearby one
    expect(isleAt(-37, 41)?.name).toBe(isleAt(-37, 41)?.name);
  });

  it('existem ilhas no mar em todas as direções, inclusive muito longe (o norte agora é o continente)', () => {
    for (const [x, z] of [[2000, 0], [-2000, 0], [0, 2000], [1500, 900], [-1500, 900]]) {
      expect(islesNear(x, z, 2).length).toBeGreaterThan(2);
    }
    let far = 0;
    for (const [x, z] of [[9000, -7000], [-8000, 6000], [7000, 8000], [-9000, -5000]]) far += islesNear(x, z, 3).length;
    expect(far).toBeGreaterThan(3);
  });

  it('nenhuma ilha nasce em cima de um continente', () => {
    for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) {
      const s = isleAt(i, j);
      if (s) expect(continentHeight(s.x, s.z)).toBeLessThan(-8);
    }
  });

  it('os quatro biomas aparecem', () => {
    const seen = new Set<string>();
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const s = isleAt(i, j); if (s) seen.add(s.biome); }
    expect([...seen].sort()).toEqual(['bosque', 'dunas', 'praia', 'rochosa']);
  });

  it('nenhuma ilha invade a ilha inicial', () => {
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const s = isleAt(i, j);
      if (s) expect(Math.hypot(s.x, s.z) - s.radius * 1.45).toBeGreaterThanOrEqual(ARCHI.homeClear - 1e-6);
    }
  });

  it('cada ilha tem terra firme no centro e mar fundo longe dela', () => {
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const s = isleAt(i, j);
      if (!s) continue;
      if (!s.atoll) expect(isleHeight(s, s.x, s.z)).toBeGreaterThan(2);
      expect(isleHeight(s, s.x + s.radius * 3, s.z)).toBe(-Infinity);
    }
  });

  it('nomes em português e ids de região estáveis', () => {
    const s = islesNear(1500, 1500, 1)[0];
    expect(s.id).toBe(`ilha_${s.ci}_${s.cj}`);
    expect(s.name).toMatch(/^(Ilha|Ilhota|Atol|Banco|Mata|Rochedo|Penedo|Areal|Dunas) /);
    expect(isleOf(s.x, s.z)?.id).toBe(s.id);
  });
});

describe('terreno em blocos', () => {
  it('a ilha inicial é exatamente a mesma de antes (vértices nas mesmas coordenadas)', () => {
    for (const [x, z] of [[0, 0], [-62, 96], [124, 26], [12, -72], [150, -98], [-200, 180]]) {
      expect(heightAt(x, z)).toBeCloseTo(islandHeight(x, z), 5);
    }
  });

  it('longe de tudo o fundo do mar é o mesmo de perto da ilha', () => {
    // a spot of open sea between islands
    let found = false;
    for (let x = 300; x < 3000 && !found; x += 37) {
      if (archipelagoHeight(x, 1234) === -Infinity) { expect(worldHeight(x, 1234)).toBeCloseTo(oceanFloor(x, 1234), 6); found = true; }
    }
    expect(found).toBe(true);
  });

  it('não há degraus nas emendas entre blocos', () => {
    let maxJump = 0;
    const s = isleAt(1, 1) ?? isleAt(2, 1)!;
    for (let x = s.x - 140; x < s.x + 140; x += 0.37) maxJump = Math.max(maxJump, Math.abs(heightAt(x + 0.05, s.z) - heightAt(x, s.z)));
    expect(maxJump).toBeLessThan(1);
    // exactly on a chunk border both sides agree
    const bx = CHUNK_M * 7;
    expect(heightAt(bx - 1e-9, 333)).toBeCloseTo(heightAt(bx, 333), 3);
  });

  it('o acampamento continua acima da maré e a praça das ruínas abaixo', () => {
    expect(heightAt(POI.camp[0], POI.camp[1])).toBeGreaterThan(2.2);
    expect(heightAt(POI.plaza[0], POI.plaza[1])).toBeLessThan(-0.5);
  });
});

describe('recursos das ilhas', () => {
  it('cada ilha ganha sempre os mesmos recursos, em terra', () => {
    const s = isleAt(2, 2) ?? isleAt(2, 3)!;
    const a = isleSpots(s), b = isleSpots(s);
    expect(a.length).toBeGreaterThan(5);
    expect(a).toEqual(b);
    for (const sp of a) if (sp.type === 'arvore' || sp.type === 'palmeira') expect(sp.y).toBeGreaterThan(1);
  });

  it('cobre só nasce nas ilhas rochosas', () => {
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const s = isleAt(i, j);
      if (s && s.biome !== 'rochosa') expect(isleSpots(s).some((sp) => sp.type === 'cobre')).toBe(false);
    }
  });

  it('colisores removidos somem do mundo', () => {
    const w = new CollisionWorld();
    const c = w.addCircle(5000, 5000, 1, -5, 5);
    expect(w.query(5000, 5000, 2)).toContain(c);
    w.remove(c);
    expect(w.query(5000, 5000, 2)).not.toContain(c);
    expect(w.all).not.toContain(c);
  });
});
