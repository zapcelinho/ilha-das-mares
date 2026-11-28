import { describe, expect, it } from 'vitest';
import { CYCLES, daysUntilHour, daysUntilLowTide, formatClock, hourOf, moonPhase, tideAmplitude, tideLevel, tideName } from '../src/world/cycles';
import { Inventory } from '../src/gameplay/inventory';
import { RECIPES } from '../src/gameplay/items';
import { Progression, xpForLevel } from '../src/gameplay/progression';
import { QUESTS, QuestLog } from '../src/gameplay/quests';
import { Noise2D } from '../src/core/noise';
import { rng, wrapAngle } from '../src/core/math';

describe('ciclos do mundo', () => {
  it('converte dias em horas', () => {
    expect(hourOf(3.5)).toBeCloseTo(12);
    expect(formatClock(3 + 17.25 / 24)).toBe('17:15');
  });
  it('lua cheia no meio do ciclo de 8 dias', () => {
    expect(moonPhase(4)).toBeCloseTo(0.5);
    expect(moonPhase(0)).toBeCloseTo(0);
  });
  it('marés vivas na lua cheia/nova e mortas nos quartos', () => {
    expect(tideAmplitude(4)).toBeCloseTo(CYCLES.maxAmp);
    expect(tideAmplitude(0)).toBeCloseTo(CYCLES.maxAmp);
    expect(tideAmplitude(2)).toBeCloseTo(CYCLES.minAmp);
    expect(tideAmplitude(6)).toBeCloseTo(CYCLES.minAmp);
  });
  it('duas marés altas por dia, às 11h e 23h', () => {
    const d = 4;
    expect(tideLevel(d + 11 / 24)).toBeCloseTo(tideAmplitude(d + 11 / 24), 2);
    expect(tideLevel(d + 17 / 24)).toBeCloseTo(-tideAmplitude(d + 17 / 24), 2);
    expect(tideLevel(d + 23 / 24)).toBeGreaterThan(1);
  });
  it('encontra a próxima maré baixa', () => {
    const start = 4 + 12 / 24;
    const dt = daysUntilLowTide(start);
    expect(hourOf(start + dt)).toBeGreaterThan(16.7);
    expect(hourOf(start + dt)).toBeLessThan(17.3);
  });
  it('calcula a espera até uma hora', () => {
    expect(daysUntilHour(3 + 20 / 24, 6)).toBeCloseTo(10 / 24);
  });
  it('nomeia a maré', () => {
    expect(tideName(4 + 11 / 24)).toContain('alta');
    expect(tideName(4 + 17 / 24)).toContain('baixa');
  });
});

describe('inventário e fabricação', () => {
  it('soma, remove e impede saldo negativo', () => {
    const inv = new Inventory();
    inv.add('madeira', 3);
    expect(inv.count('madeira')).toBe(3);
    expect(inv.remove('madeira', 5)).toBe(false);
    expect(inv.remove('madeira', 3)).toBe(true);
    expect(inv.count('madeira')).toBe(0);
  });
  it('fabrica o machado consumindo os materiais', () => {
    const inv = new Inventory();
    const axe = RECIPES.find((r) => r.out === 'machado')!;
    expect(inv.canCraft(axe)).toBe(false);
    inv.add('madeira', 3); inv.add('pedra', 2); inv.add('fibra', 2);
    expect(inv.craft(axe)).toBe(true);
    expect(inv.has('machado')).toBe(true);
    expect(inv.count('madeira')).toBe(0);
    // ferramentas únicas não são fabricadas duas vezes
    inv.add('madeira', 3); inv.add('pedra', 2); inv.add('fibra', 2);
    expect(inv.canCraft(axe)).toBe(false);
  });
  it('serializa e carrega', () => {
    const inv = new Inventory();
    inv.add('concha', 4);
    const copy = new Inventory();
    copy.load(JSON.parse(JSON.stringify(inv.toJSON())));
    expect(copy.count('concha')).toBe(4);
    copy.load({ inexistente: 3 } as any);
    expect(copy.entries().length).toBe(0);
  });
});

describe('progressão', () => {
  it('sobe de nível e aumenta vida', () => {
    const p = new Progression();
    let ups = 0;
    p.onLevelUp = () => ups++;
    p.gain('coleta', xpForLevel(1) + 1);
    expect(p.level).toBe(2);
    expect(ups).toBe(1);
    expect(p.maxHp).toBe(110);
  });
});

describe('missões', () => {
  it('avança na ordem certa', () => {
    const inv = new Inventory();
    const flags = new Set<string>();
    const q = new QuestLog();
    const ctx = () => ({ inv, flags, fragments: 0, npcPos: [0, 0] as [number, number] });
    q.update(ctx());
    expect(q.current.id).toBe('despertar');
    flags.add('talked_nai');
    q.update(ctx());
    expect(q.current.id).toBe('manuella'); // Manuella gives the horse right after Dona Nai
    flags.add('has_horse');
    inv.add('madeira', 4); inv.add('pedra', 3); inv.add('fibra', 2);
    q.update(ctx());
    expect(q.current.id).toBe('machado');

    inv.add('machado');
    flags.add('cut_tree');
    q.update(ctx());
    expect(q.current.id).toBe('mare');
    expect(QUESTS[QUESTS.length - 1].id).toBe('fim');
  });
});

describe('utilitários', () => {
  it('ruído determinístico', () => {
    const a = new Noise2D(7), b = new Noise2D(7);
    expect(a.noise(1.3, 2.7)).toBe(b.noise(1.3, 2.7));
    expect(Math.abs(a.fbm(10, 4))).toBeLessThan(1.2);
  });
  it('rng determinístico e ângulos', () => {
    expect(rng(5)()).toBe(rng(5)());
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI);
  });
});

describe('nado e energia', () => {
  it('fôlego dura uns 20 s embaixo d\'água e volta rápido na superfície', async () => {
    const { SWIM } = await import('../src/entities/player');
    expect(SWIM.maxBreath / SWIM.breathDrain).toBeGreaterThan(18);
    expect(SWIM.maxBreath / SWIM.breathDrain).toBeLessThan(30);
    expect(SWIM.breathRefill).toBeGreaterThan(SWIM.breathDrain * 4);
    // parado na água recupera energia; só volta a nadar depois de recuperar um pouco
    expect(SWIM.staminaIdleRegen).toBeGreaterThan(0);
    expect(SWIM.recoverAt).toBeGreaterThan(0);
  });
});
