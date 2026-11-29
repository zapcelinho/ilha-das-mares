// Class tree (GDD "Classes"): three branches, points from the survival level, deeper nodes cost more.
// The points never cover the whole tree, so the player picks a path (mixing branches is allowed).
import type { GlyphName } from '../ui/glyphs';

export type Branch = 'combate' | 'distancia' | 'magia';
export type AbilityId = 'lume' | 'cura' | 'pulso' | 'giro' | 'arremesso';

export interface SkillNode {
  id: string;
  branch: Branch;
  tier: number; // 1..5, each needs the previous one in its branch
  name: string;
  desc: string;
  cost: number;
  ability?: AbilityId;
  /** extra price: items consumed when learning (the GDD's sky fragments power the magic) */
  needs?: { fragmento?: number };
  icon: GlyphName;
}

export const BRANCHES: Record<Branch, { name: string; color: string; desc: string; icon: GlyphName }> = {
  // the constellation's three colours: coral, golden light and the fragments' cyan
  combate: { name: 'Corpo a corpo', color: '#ff8a6e', desc: 'Golpes, defesa e resistência.', icon: 'espadas' },
  distancia: { name: 'À distância', color: '#ffd27a', desc: 'Precisão, mobilidade e arremessos.', icon: 'alvo' },
  magia: { name: 'Mágico', color: '#7fe6f0', desc: 'A energia dos fragmentos caídos do céu.', icon: 'brilho' },
};

export const SKILL_TREE: SkillNode[] = [
  { id: 'golpe_firme', branch: 'combate', tier: 1, cost: 1, icon: 'punho', name: 'Golpe firme', desc: '+15% de dano corpo a corpo.' },
  { id: 'casca', branch: 'combate', tier: 2, cost: 1, icon: 'escudo', name: 'Pele de casca', desc: 'Recebe 15% menos dano.' },
  { id: 'folego', branch: 'combate', tier: 3, cost: 1, icon: 'vigor', name: 'Vigor de guerreiro', desc: '+25 de energia máxima.' },
  { id: 'aparar', branch: 'combate', tier: 4, cost: 2, icon: 'espadas', name: 'Mestre do aparar', desc: 'Janela de aparar 60% maior; aparar devolve 20 de energia.' },
  { id: 'giro', branch: 'combate', tier: 5, cost: 2, icon: 'redemoinho', ability: 'giro', name: 'Golpe giratório', desc: 'Habilidade (R): gira a arma e acerta tudo ao redor. 25 de energia, recarga 7 s.' },

  { id: 'alcance', branch: 'distancia', tier: 1, cost: 1, icon: 'olho', name: 'Olho de águia', desc: '+25% de alcance dos ataques.' },
  { id: 'passos', branch: 'distancia', tier: 2, cost: 1, icon: 'pena', name: 'Passos leves', desc: 'Correr e nadar gastam 35% menos energia.' },
  { id: 'arremesso', branch: 'distancia', tier: 3, cost: 1, icon: 'pedra', ability: 'arremesso', name: 'Arremesso', desc: 'Habilidade (G): arremessa uma pedra na direção da câmera. Gasta 1 pedra, recarga 2,5 s.' },
  { id: 'corrida', branch: 'distancia', tier: 4, cost: 2, icon: 'correr', name: 'Corredor da costa', desc: 'Anda e corre 12% mais rápido.' },
  { id: 'certeiro', branch: 'distancia', tier: 5, cost: 2, icon: 'alvo', name: 'Tiro certeiro', desc: 'Arremessos causam 60% mais dano e atordoam.' },

  { id: 'lume', branch: 'magia', tier: 1, cost: 1, icon: 'lampada', ability: 'lume', name: 'Lume', desc: 'Magia (Z): um orbe de luz te acompanha por 2 minutos. 15 de mana.' },
  { id: 'mente', branch: 'magia', tier: 2, cost: 1, icon: 'cristal', name: 'Mente clara', desc: '+30 de mana máxima e mana volta 50% mais rápido.' },
  { id: 'cura', branch: 'magia', tier: 3, cost: 1, icon: 'gota', ability: 'cura', name: 'Cura das marés', desc: 'Magia (X): recupera 40 de vida em 4 s. 25 de mana, recarga 14 s.' },
  { id: 'pulso', branch: 'magia', tier: 4, cost: 2, icon: 'onda', ability: 'pulso', name: 'Pulso da maré', desc: 'Magia (C): uma onda empurra, fere e atordoa tudo num raio de 6 m. 30 de mana, recarga 10 s.' },
  { id: 'mare_viva', branch: 'magia', tier: 5, cost: 2, icon: 'lua', needs: { fragmento: 1 }, name: 'Maré viva', desc: 'Magias custam 30% menos mana e ficam 50% mais fortes nas noites de lua cheia ou nova. Consome 1 Fragmento do céu.' },
];

export const ABILITIES: Record<AbilityId, { name: string; key: string; code: string; icon: GlyphName; cd: number; mana?: number; stamina?: number }> = {
  lume: { name: 'Lume', key: 'Z', code: 'KeyZ', icon: 'lampada', cd: 2, mana: 15 },
  cura: { name: 'Cura das marés', key: 'X', code: 'KeyX', icon: 'gota', cd: 14, mana: 25 },
  pulso: { name: 'Pulso da maré', key: 'C', code: 'KeyC', icon: 'onda', cd: 10, mana: 30 },
  giro: { name: 'Golpe giratório', key: 'R', code: 'KeyR', icon: 'redemoinho', cd: 7, stamina: 25 },
  arremesso: { name: 'Arremesso', key: 'G', code: 'KeyG', icon: 'pedra', cd: 2.5 },
};
export const ABILITY_ORDER: AbilityId[] = ['lume', 'cura', 'pulso', 'giro', 'arremesso'];

/** Skill points come from the survival level: one per level. */
export const pointsForLevel = (level: number) => level;

export class SkillTree {
  learned = new Set<string>();
  resets = 0;

  has(id: string) { return this.learned.has(id); }
  spent() { let n = 0; for (const s of SKILL_TREE) if (this.learned.has(s.id)) n += s.cost; return n; }
  available(level: number) { return pointsForLevel(level) - this.spent(); }

  /** Why a node can't be learned right now (null = it can). */
  blocker(node: SkillNode, level: number, fragments: number): string | null {
    if (this.has(node.id)) return 'Já aprendida';
    const prev = SKILL_TREE.find((s) => s.branch === node.branch && s.tier === node.tier - 1);
    if (prev && !this.has(prev.id)) return `Requer ${prev.name}`;
    if (this.available(level) < node.cost) return `Requer ${node.cost} ponto${node.cost > 1 ? 's' : ''}`;
    if (node.needs?.fragmento && fragments < node.needs.fragmento) return 'Requer 1 Fragmento do céu';
    return null;
  }
  learn(id: string) { this.learned.add(id); }
  abilities(): AbilityId[] { return ABILITY_ORDER.filter((a) => SKILL_TREE.some((s) => s.ability === a && this.has(s.id))); }

  /** Reset price grows each time (GDD: always reachable for free by playing). */
  resetCost() { return 3 * (this.resets + 1); }
  reset() { this.learned.clear(); this.resets++; }

  toJSON() { return { learned: [...this.learned], resets: this.resets }; }
  load(d: { learned?: string[]; resets?: number } | undefined) {
    this.learned = new Set((d?.learned ?? []).filter((id) => SKILL_TREE.some((s) => s.id === id)));
    this.resets = d?.resets ?? 0;
  }
}
