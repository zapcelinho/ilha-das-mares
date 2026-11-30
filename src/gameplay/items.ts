// Item & recipe database (data-driven: add new entries here).
export type ItemId =
  | 'madeira' | 'pedra' | 'fibra' | 'fruta' | 'concha' | 'cobre' | 'flor_lume' | 'fragmento'
  | 'machado' | 'picareta' | 'porrete' | 'lanca' | 'tonico' | 'bandagem' | 'amuleto'
  | 'lenha' | 'tocha' | 'fogueira_madeira' | 'fogueira_pedra' | 'nucleo'
  | 'escudo' | 'vara' | 'peixe' | 'peixe_assado'
  | 'arco' | 'flecha' | 'couro' | 'seda' | 'gibao' | 'escama' | 'bancada' | 'figo_cacto';

export interface ItemDef {
  id: ItemId; name: string; desc: string; /** <img> markup filled at load by ui/icons.ts (3D-rendered) */ icon: string; kind: 'recurso' | 'ferramenta' | 'consumivel' | 'especial' | 'construcao';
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
  lenha: { id: 'lenha', name: 'Lenha', desc: 'Achas secas para alimentar fogueiras e tochas.', icon: '', kind: 'recurso' },
  tocha: { id: 'tocha', name: 'Tocha', desc: 'Ilumina o caminho na mão esquerda (tecla T). Queima por cerca de 4 horas do jogo e apaga na água.', icon: '', kind: 'especial' },
  fogueira_madeira: { id: 'fogueira_madeira', name: 'Fogueira de madeira', desc: 'Clique para montar à sua frente. Rápida de fazer, mas a lenha dura pouco (até 8 h).', icon: '', kind: 'construcao' },
  fogueira_pedra: { id: 'fogueira_pedra', name: 'Fogueira de pedra', desc: 'Clique para montar à sua frente. O anel de pedra segura o fogo por muito mais tempo (até 18 h).', icon: '', kind: 'construcao' },
  escudo: { id: 'escudo', name: 'Escudo de madeira', desc: 'Fica no braço esquerdo ao bloquear: segura muito mais o golpe e cansa menos.', icon: '', kind: 'especial' },
  vara: { id: 'vara', name: 'Vara de pesca', desc: 'Equipe na roda de itens (segure F) e clique de frente para a água. Quando a boia afundar, clique de novo! Na maré alta e à noite os peixes mordem mais rápido.', icon: '', kind: 'ferramenta' },
  peixe: { id: 'peixe', name: 'Peixe cru', desc: 'Dá para comer assim, mas assado na fogueira rende muito mais.', icon: '', kind: 'consumivel', heal: 8 },
  peixe_assado: { id: 'peixe_assado', name: 'Peixe assado', desc: 'Quentinho, do jeito que a Dona Nai faz. Recupera bastante vida.', icon: '', kind: 'consumivel', heal: 45 },
  nucleo: { id: 'nucleo', name: 'Núcleo celeste', desc: 'Um coração de luz que zumbe baixinho. Não é pedra, não é cristal: é uma máquina.', icon: '', kind: 'especial' },
  arco: { id: 'arco', name: 'Arco de madeira', desc: 'Equipe na roda de itens (segure F), segure o botão direito para mirar e puxar a corda, clique com o esquerdo para atirar. Quanto mais puxar, mais longe e mais forte. Segurar puxado cansa os braços (gasta energia). Precisa de flechas.', icon: '', kind: 'ferramenta' },
  flecha: { id: 'flecha', name: 'Flecha', desc: 'Haste de madeira com ponta de pedra. Às vezes dá para recolher do chão depois do tiro.', icon: '', kind: 'recurso' },
  couro: { id: 'couro', name: 'Couro de lobo', desc: 'Pele grossa deixada pelos lobos do bosque.', icon: '', kind: 'recurso' },
  seda: { id: 'seda', name: 'Seda de aranha', desc: 'Fio fino e muito resistente das aranhas do penhasco.', icon: '', kind: 'recurso' },
  escama: { id: 'escama', name: 'Escama de dragão', desc: 'Dura como pedra e ainda morna. Prova de que você venceu o dragão da caverna.', icon: '', kind: 'especial' },
  bancada: { id: 'bancada', name: 'Bancada portátil', desc: 'Clique para montar à sua frente e fabricar em qualquer lugar. Depois, na própria bancada, guarde-a de volta na mochila.', icon: '', kind: 'construcao' },
  figo_cacto: { id: 'figo_cacto', name: 'Figo de cacto', desc: 'Fruta rosada do deserto, cheia de água. Recupera um pouco de vida.', icon: '', kind: 'consumivel', heal: 18 },
  gibao: { id: 'gibao', name: 'Gibão de couro', desc: 'Roupa de couro costurada com seda: você recebe 20% menos dano.', icon: '', kind: 'especial' },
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
  { out: 'escudo', qty: 1, needs: { madeira: 5, fibra: 3, cobre: 1 }, unique: true },
  { out: 'vara', qty: 1, needs: { madeira: 2, fibra: 4 }, unique: true },
  { out: 'arco', qty: 1, needs: { madeira: 3, fibra: 4 }, unique: true },
  { out: 'flecha', qty: 6, needs: { madeira: 1, pedra: 1, fibra: 1 } },
  { out: 'gibao', qty: 1, needs: { couro: 4, seda: 2 }, unique: true },
  { out: 'lenha', qty: 3, needs: { madeira: 2 } },
  { out: 'tocha', qty: 1, needs: { madeira: 1, fibra: 2, lenha: 1 } },
  { out: 'fogueira_madeira', qty: 1, needs: { madeira: 3, lenha: 2, fibra: 1 } },
  { out: 'fogueira_pedra', qty: 1, needs: { pedra: 8, madeira: 2, lenha: 2 } },
  { out: 'bancada', qty: 1, needs: { madeira: 8, pedra: 2, fibra: 4 } },
];

/** Fire tuning, in game hours. The stone ring holds more fuel and burns it slower. */
export const FIRE = {
  pedra: { name: 'Fogueira de pedra', max: 18, perLog: 4, burn: 1, start: 4 },
  madeira: { name: 'Fogueira de madeira', max: 8, perLog: 2.5, burn: 1.25, start: 3 },
  torchHours: 4,
} as const;

/** Weapon/tool stats. 'mao' = bare hands. */
export type ToolId = 'mao' | 'machado' | 'picareta' | 'porrete' | 'lanca' | 'vara' | 'arco';
export const TOOLS: Record<ToolId, { name: string; damage: number; reach: number; speed: number; stoneBonus: number }> = {
  mao: { name: 'Mãos', damage: 6, reach: 1.7, speed: 0.42, stoneBonus: 1 },
  machado: { name: 'Machado de pedra', damage: 12, reach: 2.0, speed: 0.55, stoneBonus: 1 },
  picareta: { name: 'Picareta de pedra', damage: 11, reach: 2.0, speed: 0.6, stoneBonus: 1.6 },
  porrete: { name: 'Porrete', damage: 15, reach: 2.0, speed: 0.6, stoneBonus: 1.5 },
  lanca: { name: 'Lança', damage: 18, reach: 2.8, speed: 0.58, stoneBonus: 1 },
  vara: { name: 'Vara de pesca', damage: 3, reach: 1.7, speed: 0.5, stoneBonus: 1 },
  arco: { name: 'Arco de madeira', damage: 4, reach: 1.6, speed: 0.5, stoneBonus: 1 },
};
export const HOTBAR: ToolId[] = ['mao', 'machado', 'picareta', 'porrete', 'lanca', 'vara', 'arco'];
