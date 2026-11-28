// Item & recipe database (data-driven: add new entries here).
export type ItemId =
  | 'madeira' | 'pedra' | 'fibra' | 'fruta' | 'concha' | 'cobre' | 'flor_lume' | 'fragmento'
  | 'machado' | 'picareta' | 'porrete' | 'lanca' | 'tonico' | 'bandagem' | 'amuleto';

export interface ItemDef {
  id: ItemId; name: string; desc: string; /** <img> markup filled at load by ui/icons.ts (3D-rendered) */ icon: string; kind: 'recurso' | 'ferramenta' | 'consumivel' | 'especial';
  heal?: number;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  madeira: { id: 'madeira', name: 'Madeira', desc: 'Vem das árvores e dos troncos trazidos pelo mar.', icon: '', kind: 'recurso' },
  pedra: { id: 'pedra', name: 'Pedra', desc: 'Pedra cinza-lilás das rochas da ilha.', icon: '', kind: 'recurso' },
  fibra: { id: 'fibra', name: 'Fibra', desc: 'Capim resistente, ótimo para amarrações.', icon: '', kind: 'recurso' },
  fruta: { id: 'fruta', name: 'Frutinha', desc: 'Doce e vermelha. Recupera um pouco de vida.', icon: '', kind: 'consumivel', heal: 15 },
  concha: { id: 'concha', name: 'Concha', desc: 'Bonita e rara na maré alta.', icon: '', kind: 'recurso' },
  cobre: { id: 'cobre', name: 'Minério de cobre', desc: 'Rocha com veios verdes. O começo da era dos metais.', icon: '', kind: 'recurso' },
  flor_lume: { id: 'flor_lume', name: 'Flor-lume', desc: 'Só brilha (e só se deixa colher) à noite.', icon: '', kind: 'recurso' },
  fragmento: { id: 'fragmento', name: 'Fragmento do céu', desc: 'Cristal ciano morno ao toque. Ninguém sabe de onde vem.', icon: '', kind: 'especial' },
  machado: { id: 'machado', name: 'Machado de pedra', desc: 'Corta árvores e palmeiras.', icon: '', kind: 'ferramenta' },
  picareta: { id: 'picareta', name: 'Picareta de pedra', desc: 'Quebra rochas grandes e minério de cobre.', icon: '', kind: 'ferramenta' },
  porrete: { id: 'porrete', name: 'Porrete de madeira', desc: 'Pesado e confiável. Bom contra cascas de pedra.', icon: '', kind: 'ferramenta' },
  lanca: { id: 'lanca', name: 'Lança de ponta de pedra', desc: 'Alcance maior e dano alto.', icon: '', kind: 'ferramenta' },
  tonico: { id: 'tonico', name: 'Tônico de flor-lume', desc: 'Recupera muita vida.', icon: '', kind: 'consumivel', heal: 70 },
  bandagem: { id: 'bandagem', name: 'Bandagem de fibra', desc: 'Recupera um pouco de vida.', icon: '', kind: 'consumivel', heal: 30 },
  amuleto: { id: 'amuleto', name: 'Amuleto de concha', desc: '+25 de vida máxima enquanto estiver com você.', icon: '', kind: 'especial' },
};

export interface Recipe { out: ItemId; qty: number; needs: Partial<Record<ItemId, number>>; unique?: boolean }
export const RECIPES: Recipe[] = [
  { out: 'machado', qty: 1, needs: { madeira: 3, pedra: 2, fibra: 2 }, unique: true },
  { out: 'picareta', qty: 1, needs: { madeira: 3, pedra: 3, fibra: 2 }, unique: true },
  { out: 'porrete', qty: 1, needs: { madeira: 4, fibra: 1 }, unique: true },
  { out: 'lanca', qty: 1, needs: { madeira: 4, pedra: 2, fibra: 3 }, unique: true },
  { out: 'bandagem', qty: 1, needs: { fibra: 3 } },
  { out: 'tonico', qty: 1, needs: { flor_lume: 2, fruta: 2 } },
  { out: 'amuleto', qty: 1, needs: { concha: 5, fibra: 2, cobre: 1 }, unique: true },
];

/** Weapon/tool stats. 'mao' = bare hands. */
export type ToolId = 'mao' | 'machado' | 'picareta' | 'porrete' | 'lanca';
export const TOOLS: Record<ToolId, { name: string; damage: number; reach: number; speed: number; stoneBonus: number }> = {
  mao: { name: 'Mãos', damage: 6, reach: 1.7, speed: 0.42, stoneBonus: 1 },
  machado: { name: 'Machado de pedra', damage: 12, reach: 2.0, speed: 0.55, stoneBonus: 1 },
  picareta: { name: 'Picareta de pedra', damage: 11, reach: 2.0, speed: 0.6, stoneBonus: 1.6 },
  porrete: { name: 'Porrete', damage: 15, reach: 2.0, speed: 0.6, stoneBonus: 1.5 },
  lanca: { name: 'Lança', damage: 18, reach: 2.8, speed: 0.58, stoneBonus: 1 },
};
export const HOTBAR: ToolId[] = ['mao', 'machado', 'picareta', 'porrete', 'lanca'];
