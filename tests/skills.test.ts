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
