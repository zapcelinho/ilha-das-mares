// Invisible progression: a base survival level fed by everything, plus practice-based professions.
export type Skill = 'lenhador' | 'mineracao' | 'coleta' | 'combate' | 'exploracao';
export const SKILL_NAMES: Record<Skill, string> = {
  lenhador: 'Lenhador', mineracao: 'Mineração', coleta: 'Coleta', combate: 'Combate', exploracao: 'Exploração',
};

export const xpForLevel = (lvl: number) => Math.round(60 * Math.pow(lvl, 1.35));

export class Progression {
  level = 1;
  xp = 0;
  skills: Record<Skill, { level: number; xp: number }> = {
    lenhador: { level: 1, xp: 0 }, mineracao: { level: 1, xp: 0 }, coleta: { level: 1, xp: 0 },
    combate: { level: 1, xp: 0 }, exploracao: { level: 1, xp: 0 },
  };
  onLevelUp: (level: number) => void = () => {};
  onSkillUp: (skill: Skill, level: number) => void = () => {};

  get maxHp() { return 100 + (this.level - 1) * 10; }
  get maxStamina() { return 100 + (this.level - 1) * 8; }

  gain(skill: Skill, amount: number) {
    const s = this.skills[skill];
    s.xp += amount;
    while (s.xp >= xpForLevel(s.level) * 0.6) { s.xp -= Math.round(xpForLevel(s.level) * 0.6); s.level++; this.onSkillUp(skill, s.level); }
    this.xp += amount;
    while (this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; this.onLevelUp(this.level); }
  }
  toJSON() { return { level: this.level, xp: this.xp, skills: this.skills }; }
  load(d: ReturnType<Progression['toJSON']> | undefined) {
    if (!d) return;
    this.level = d.level; this.xp = d.xp;
    for (const k of Object.keys(this.skills) as Skill[]) if (d.skills?.[k]) this.skills[k] = { ...d.skills[k] };
  }
}
