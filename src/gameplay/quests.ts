// Data-driven main quest ("Capítulo I — O que a maré esconde"). Add steps by appending to QUESTS.
import type { Inventory } from './inventory';
import { MANUELLA, POI, type V2 } from '../world/layout';

export interface QuestCtx {
  inv: Inventory;
  flags: Set<string>;
  fragments: number;
  npcPos: V2;
}

export interface QuestStep {
  id: string;
  title: string;
  detail: (c: QuestCtx) => string;
  done: (c: QuestCtx) => boolean;
  marker?: (c: QuestCtx) => V2 | null;
  xp: number;
}

const have = (c: QuestCtx, id: Parameters<Inventory['count']>[0], n: number) => Math.min(c.inv.count(id), n);

export const QUESTS: QuestStep[] = [
  {
    id: 'despertar', title: 'Uma voz no píer',
    detail: () => 'Converse com Dona Nai, a pescadora da enseada.',
    done: (c) => c.flags.has('talked_nai'),
    marker: (c) => c.npcPos, xp: 20,
  },
  {
    id: 'manuella', title: 'Um amigo de quatro patas',
    detail: () => 'Siga o caminho para dentro da ilha: a Manuella cuida de um cavalo no curral perto do acampamento.',
    done: (c) => c.flags.has('has_horse'),
    marker: () => MANUELLA.corral, xp: 25,
  },
  {
    id: 'coleta', title: 'Mãos à obra',
    detail: (c) => `Reúna materiais: madeira ${have(c, 'madeira', 4)}/4 · pedra ${have(c, 'pedra', 3)}/3 · fibra ${have(c, 'fibra', 2)}/2`,
    done: (c) => c.inv.has('machado') || (c.inv.has('madeira', 4) && c.inv.has('pedra', 3) && c.inv.has('fibra', 2)),
    xp: 30,
  },
  {
    id: 'machado', title: 'A primeira ferramenta',
    detail: () => 'Vá até a bancada ao lado da fogueira do acampamento, aperte E e fabrique um Machado de pedra.',
    done: (c) => c.inv.has('machado'),
    marker: () => POI.workbench, xp: 30,
  },
  {
    id: 'arvore', title: 'Madeira de verdade',
    detail: () => 'Com o machado na mão, corte uma árvore. No inventário (Tab) você escolhe o que fica na roda de itens (segure F).',
    done: (c) => c.flags.has('cut_tree'), xp: 30,
  },
  {
    id: 'mare', title: 'O que a maré esconde',
    detail: () => 'Quando a maré baixar, siga o caminho de pedras até as Ruínas das Marés, a leste.',
    done: (c) => c.flags.has('reached_ruins'),
    marker: () => POI.plaza, xp: 50,
  },
  {
    id: 'guardiao', title: 'O guardião de pedra',
    detail: () => 'Derrote o Guardião de Pedra que protege a praça. Esquive (Q), bloqueie no tempo certo (botão direito) e golpeie de frente.',
    done: (c) => c.flags.has('guardian_dead'),
    marker: () => POI.plaza, xp: 80,
  },
  {
    id: 'fragmentos', title: 'Fragmentos do céu',
    detail: (c) => `Encontre os Fragmentos do Céu (${c.fragments}/3). Um no anel de pedra, um no altar profundo (só na maré viva) e um perto da árvore rubra (só brilha à noite).`,
    done: (c) => c.fragments >= 3,
    marker: (c) => (!c.flags.has('frag_0') ? POI.ringRuin : !c.flags.has('frag_1') ? POI.deepPit : !c.flags.has('frag_2') ? POI.redTree : null),
    xp: 120,
  },
  {
    id: 'porta', title: 'A Porta do Sol',
    detail: () => 'Leve os três fragmentos à Porta do Sol e encaixe-os nos pedestais.',
    done: (c) => c.flags.has('door_open'),
    marker: () => POI.sunDoor, xp: 200,
  },
  {
    id: 'ceu', title: 'Além da porta',
    detail: () => 'A Porta do Sol está aberta. Atravesse a luz e descubra para onde ela leva.',
    done: (c) => c.flags.has('reached_sky'),
    marker: () => POI.sunDoor, xp: 60,
  },
  {
    id: 'pilares', title: 'Os pilares da lua',
    detail: () => 'Ative os três pilares do Santuário Celeste na ordem certa. Leia a inscrição perto do portal.',
    done: (c) => c.flags.has('pillars_done'), xp: 120,
  },
  {
    id: 'sentinela', title: 'A Sentinela de Cristal',
    detail: () => 'O guardião do santuário despertou. Derrote a Sentinela de Cristal.',
    done: (c) => c.flags.has('sentinel_dead'), xp: 180,
  },
  {
    id: 'nucleo', title: 'O Núcleo Celeste',
    detail: () => 'A barreira caiu. Pegue o Núcleo Celeste no centro do santuário.',
    done: (c) => c.flags.has('core_taken'), xp: 150,
  },
  {
    id: 'fim', title: 'Capítulo II concluído',
    detail: () => 'A magia sempre foi tecnologia vinda de cima. Use os fragmentos para aprender magias (J) e continue explorando: o resto da jornada ainda está por vir.',
    done: () => false, xp: 0,
  },
];

export class QuestLog {
  index = 0;
  onAdvance: (completed: QuestStep, next: QuestStep) => void = () => {};
  get current() { return QUESTS[Math.min(this.index, QUESTS.length - 1)]; }
  update(c: QuestCtx) {
    let guard = 0;
    while (this.index < QUESTS.length - 1 && QUESTS[this.index].done(c) && guard++ < 10) {
      const done = QUESTS[this.index];
      this.index++;
      this.onAdvance(done, this.current);
    }
  }
}
