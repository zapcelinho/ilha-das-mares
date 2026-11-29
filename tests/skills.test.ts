import { describe, expect, it } from 'vitest';
import { SKILL_TREE, SkillTree } from '../src/gameplay/skills';
import { FIRE } from '../src/gameplay/items';

const node = (id: string) => SKILL_TREE.find((s) => s.id === id)!;

describe('class tree', () => {
  it('gives one point per survival level', () => {
    const t = new SkillTree();
    expect(t.available(1)).toBe(1);
    expect(t.available(6)).toBe(6);
  });
  it('requires the previous node of the same branch', () => {
    const t = new SkillTree();
    expect(t.blocker(node('mente'), 5, 0)).toMatch(/Lume/);
    t.learn('lume');
    expect(t.blocker(node('mente'), 5, 0)).toBeNull();
  });
  it('deep nodes cost more and the last magic node needs a sky fragment', () => {
    const t = new SkillTree();
    for (const id of ['lume', 'mente', 'cura', 'pulso']) t.learn(id);
    expect(t.spent()).toBe(5);
    expect(t.blocker(node('mare_viva'), 7, 0)).toMatch(/Fragmento/);
    expect(t.blocker(node('mare_viva'), 7, 1)).toBeNull();
    expect(t.blocker(node('mare_viva'), 6, 1)).toMatch(/ponto/);
  });
  it('never has enough points for the whole tree at the prototype levels', () => {
    const total = SKILL_TREE.reduce((a, s) => a + s.cost, 0);
    expect(total).toBeGreaterThan(15);
  });
  it('lists unlocked abilities and resets with a growing price', () => {
    const t = new SkillTree();
    t.learn('lume'); t.learn('golpe_firme');
    expect(t.abilities()).toEqual(['lume']);
    expect(t.resetCost()).toBe(3);
    t.reset();
    expect(t.learned.size).toBe(0);
    expect(t.resetCost()).toBe(6);
    const saved = new SkillTree();
    saved.load({ learned: ['lume', 'nao-existe'], resets: 2 });
    expect([...saved.learned]).toEqual(['lume']);
    expect(saved.resets).toBe(2);
  });
});

describe('fires', () => {
  it('the stone ring lasts longer than the wooden fire', () => {
    expect(FIRE.pedra.max).toBeGreaterThan(FIRE.madeira.max);
    expect(FIRE.pedra.perLog / FIRE.pedra.burn).toBeGreaterThan(FIRE.madeira.perLog / FIRE.madeira.burn);
  });
});

import { constellationLayout, neighborStar } from '../src/ui/skillTreeView';

describe('constellation skill tree', () => {
  const stars = constellationLayout();
  it('places every skill once', () => {
    expect(stars.length).toBe(SKILL_TREE.length);
    expect(new Set(stars.map((s) => s.id)).size).toBe(SKILL_TREE.length);
  });
  it('moves outwards from the explorer, tier by tier, in each branch', () => {
    for (const b of ['combate', 'distancia', 'magia']) {
      const chain = stars.filter((s) => s.branch === b).sort((x, y) => x.tier - y.tier).map((s) => Math.hypot(s.x, s.y));
      for (let i = 1; i < chain.length; i++) expect(chain[i]).toBeGreaterThan(chain[i - 1] + 60);
      expect(chain[0]).toBeGreaterThan(130); // clear of the explorer in the middle
    }
  });
  it('never lets two stars overlap', () => {
    for (const a of stars) for (const b of stars) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r + 12);
  });
  it('magic grows upwards, melee to the lower left and ranged to the lower right', () => {
    const first = (b: string) => stars.find((s) => s.branch === b && s.tier === 1)!;
    expect(first('magia').y).toBeLessThan(-100);
    expect(first('combate').x).toBeLessThan(0); expect(first('combate').y).toBeGreaterThan(0);
    expect(first('distancia').x).toBeGreaterThan(0); expect(first('distancia').y).toBeGreaterThan(0);
  });
  it('arrow keys hop to a star in that direction, never to itself', () => {
    expect(neighborStar(stars, 'lume', 0, -1)).toBe('mente'); // up the magic branch
    expect(neighborStar(stars, 'mente', 0, 1)).toBe('lume');
    for (const s of stars) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = neighborStar(stars, s.id, dx, dy);
      expect(n).not.toBe(s.id);
      if (n) { const t = stars.find((x) => x.id === n)!; expect((t.x - s.x) * dx + (t.y - s.y) * dy).toBeGreaterThan(0); }
    }
    // every star can be reached from any other with the arrows
    const seen = new Set(['golpe_firme']), todo = ['golpe_firme'];
    while (todo.length) {
      const id = todo.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = neighborStar(stars, id, dx, dy); if (n && !seen.has(n)) { seen.add(n); todo.push(n); } }
    }
    expect(seen.size).toBe(stars.length);
  });
});
