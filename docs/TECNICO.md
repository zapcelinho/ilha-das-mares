# Documentação técnica

## Pilha

| Peça | Versão | Por quê |
| --- | --- | --- |
| Three.js | 0.187 | Renderização WebGL 2, pós-processamento (EffectComposer, GTAO, Bloom, OutputPass) |
| Vite | 8.4 | Servidor de desenvolvimento e build |
| TypeScript | 7.0 | Tipagem estrita (`npm run typecheck`) |
| Vitest | 5.1 | Testes da lógica do jogo |

Nenhum asset externo é baixado: terreno, vegetação, ruínas, personagens, criaturas, céu, água e áudio são gerados
por código (veja [CREDITOS.md](CREDITOS.md)). Isso mantém a direção de arte do GDD (low-poly facetado com cor pintada,
"um tom base, um de sombra e um de luz por material") e elimina riscos de licença.

## Decisões principais

- **WebGLRenderer em vez de WebGPURenderer.** O WebGPU ainda não está disponível em todos os navegadores/GPUs integradas;
  o WebGL 2 roda em qualquer máquina atual e o estilo não exige recursos exclusivos do WebGPU.
- **Física própria em vez de Rapier.** O jogo precisa de um controlador de personagem robusto sobre um heightfield com
  colisores estáticos (cilindros e caixas orientadas), sem pilhas de corpos rígidos nem ragdolls. Um mundo de colisão
  cinemático (`src/world/collision.ts`, com hash espacial) é mais leve, determinístico e fácil de depurar do que trazer um
  motor de física completo em WASM. A amostragem de altura reproduz exatamente os triângulos renderizados, então os pés
  nunca flutuam nem afundam. Se no futuro houver objetos físicos (barcos, caixas empurráveis), o Rapier entra ao lado sem
  substituir o controlador.
- **Tone mapping Neutral (Khronos PBR Neutral)** preserva as cores pastel da paleta; ACES deixava a areia alaranjada.
- **Mundo sem fim (v0.4):** a altura do mundo é uma função pura, `worldHeight(x, z)` em `world/terrain.ts`: a ilha inicial
  (desenhada à mão em `islandHeight`) perto da origem, o fundo do mar e o arquipélago procedural de `world/archipelago.ts`
  (uma ilha possível por célula de 340 m, decidida por hash da célula — sempre a mesma ilha no mesmo lugar; bancos de areia
  entre vizinhas). As alturas ficam num cache de blocos de 64 m (32 células de 2 m, vértices nas mesmas coordenadas pares
  da grade antiga, então a ilha inicial não mudou), gerados na primeira consulta e esquecidos por idade (LRU).
  `heightAt` continua reproduzindo exatamente os triângulos desenhados; `peekHeight` usa a fórmula analítica onde o bloco
  ainda não existe (mapa, texturas distantes).
- **Streaming do terreno (`world/terrainStream.ts`):** blocos detalhados (2 m) num raio de 3 blocos (±224 m), com
  "saias" verticais nas bordas contra rachaduras; além disso, ladrilhos de 256 m com células de 8 m até ~900 m (onde a
  névoa fecha), sem o fundo do mar (a água funda o esconde) e com buracos onde há bloco detalhado. Tudo é montado numa
  fila com orçamento de ~3 ms por quadro; um bloco detalhado só é descartado depois que o ladrilho por baixo foi refeito
  sem o buraco (o chão nunca pisca). Blocos recém-descartados ficam guardados (até 90) para a volta ser instantânea.
  Teleporte, carregar save e o boot montam tudo de uma vez (`WorldStream.prime`, ~0,5–0,8 s).
- **Recursos das ilhas novas (`world/isleLife.ts`):** ao chegar a ~260 m da costa, a ilha ganha seus recursos (sempre os
  mesmos, por semente) como um lote do `ResourceSystem`; a ~420 m o lote é removido (malhas, colisores e nós). Esses nós
  não entram no save (ids ≥ 1.000.000) e voltam inteiros quando você retorna.
- **Precisão longe da origem:** as coordenadas **não** são recentralizadas. Avaliado: float32 tem passo de ~1 mm a 12 km,
  e as funções de ruído dos shaders (água, cáusticas) continuam estáveis nessa faixa; por isso o limite do mundo é 12 km.
  Se um dia o mundo passar de ~30 km, aí sim será preciso recentralizar (mover o mundo em vez do jogador).
- **Água por profundidade:** texturas de altura do terreno alimentam o shader da água, que calcula profundidade por pixel
  para a cor (raso turquesa → fundo azul), transparência, espuma da arrebentação e ondas. São duas janelas que seguem o
  jogador (`world/rollingField.ts`): uma larga (1,2 km, texel de 3 m) e uma fina (224 m, texel de 0,9 m, a mesma da
  grama), refeitas em fatias a cada quadro e trocadas de uma vez. Cáusticas são desenhadas no
  shader do terreno abaixo do nível da maré.
- **Marca da maré:** o terreno escurece abaixo da linha da última maré alta (uniforme `uTideHigh`), mostrando por onde o mar passou.
- **Sombras:** uma luz direcional (sol de dia, lua à noite) com mapa de sombra que acompanha o jogador. Só blocos de terreno
  com relevo projetam sombra.

## Estrutura de pastas

```
src/
  main.ts                 inicialização e tela de carregamento
  game.ts                 laço principal, estados (abertura, menu, jogo, diálogo, foto, cena), integração dos sistemas
  core/                   math (rng, damp, ângulos), noise (simplex 2D), input (teclado, mouse, gamepad)
  config/settings.ts      níveis gráficos, detecção de hardware, preferências persistidas
  render/                 pipeline (pós-processamento: bloom, GTAO, gradação com brilho do sol, tonalização e grão;
                          resolução dinâmica), geo (geometria facetada e pintada, fusão de malhas), materials (vento na
                          vegetação, materiais compartilhados), particles, flame (chama em shader com billboard
                          cilíndrico), spellFx (orbe do Lume, ondas, pedras arremessadas), motes (pólen, vaga-lumes)
  world/                  layout (pontos de interesse e regiões), terrain (altura do mundo, blocos, malhas),
                          archipelago (ilhas procedurais — puro), terrainStream, rollingField, worldStream,
                          isleLife (recursos das ilhas novas), water, sky, atmosphere (paleta por hora),
                          environment (sol, lua, névoa, clima), cycles (dia, lua, marés — puro), collision,
                          scatter (distribuição e instancing), decor, structures (ruínas, acampamento, píer, porta),
                          sanctuary (Santuário Celeste do Capítulo II: ilha flutuante, pilares, barreira, núcleo)
  entities/               characterRig (personagem procedural + animação + luz de contorno), skinnedModel (modelo do
                          explorador feito no Meshy, "vestido" no rig procedural), player (inclui a tocha),
                          crab (IA, também usada pela Sentinela de Cristal), npc, fauna, toolModels
  gameplay/               items e receitas (+ ajuste das fogueiras em FIRE), inventory, progression, quests,
                          resources (nós coletáveis), fires (fogueiras com lenha finita, maré apaga, luzes em pool),
                          skills (árvore de classes, pontos, habilidades e recargas)
  camera/                 cameraRig (3ª/1ª pessoa com colisão), cinematic (planos de câmera com legendas)
  ui/                     HUD, painéis (inventário, personagem, mapa, configurações, controles, menu), diálogo, mapa
  audio/audio.ts          áudio 100% sintetizado (Web Audio): ambiência, passos por superfície, efeitos, trilha generativa
  save/save.ts            salvamento em localStorage
tests/                    testes (ciclos, inventário, fabricação, progressão, missões, terreno, colisões)
```

## O mundo nunca pausa

Como num jogo online, abrir o menu (Esc), o inventário, o mapa ou conversar **não para o mundo**: `Game.frame()`
continua rodando `updatePlay` com o painel aberto (com `input.enabled = false`, então o herói só fica parado) e os
monstros seguem ativos (`Game.worldLive`). Com a aba escondida/minimizada o navegador para de desenhar; ao voltar,
`Game.catchUp()` avança o relógio pelo tempo fora. Conversas não soltam o mouse: o `DialogBox` é jogado no teclado
(E avança/fecha, W/S/1–9 escolhem) e `Input.consume()` "gasta" a tecla que fechou a conversa, para ela não abrir de
novo no mesmo quadro. Esc numa conversa encerra e abre o menu.

## Como expandir

- **Nova região:** adicione o ponto em `POI` e uma entrada em `REGIONS` (`src/world/layout.ts`); molde o relevo em
  `islandHeight()` (`src/world/terrain.ts`) e espalhe conteúdo com `scatter()`.
- **Novo item ou receita:** `ITEMS` e `RECIPES` em `src/gameplay/items.ts` (a interface de fabricação se monta sozinha).
- **Novo recurso coletável:** entrada em `RES` e bloco de distribuição em `ResourceSystem.build()` (`src/gameplay/resources.ts`).
- **Nova missão:** acrescente um passo em `QUESTS` (`src/gameplay/quests.ts`) com `done()` e, se quiser, `marker()` para a bússola/mapa.
- **Novo NPC:** use `CharacterRig` com outra `CharacterLook` (`src/entities/characterRig.ts`) e uma rotina como `Npc`.
- **Nova criatura:** siga `Crab` (modelo + máquina de estados) e registre em `Game.spawnCrabs()`.
- **Nova habilidade:** nó em `SKILL_TREE` e entrada em `ABILITIES` (`src/gameplay/skills.ts`); o efeito vai em
  `Game.castAbility()`. A barra de habilidades e o painel J se montam sozinhos.
- **Luzes novas:** o número de luzes muda o shader de todos os materiais, então fogueiras montadas usam um *pool* fixo de
  luzes (`FireSystem`), e a tocha e o Lume dividem uma única luz que segue o jogador.

### Caverna do Dragão — `world/dragonCave.ts`, `entities/dragon.ts`, `gameplay/dragonLair.ts`

A oeste do bosque (`DRAGON_CAVE` em `layout.ts`). O terreno só dá o chão plano; o morro é feito de duas cascas
facetadas na mesma grade (a de fora vista de fora, a de dentro vista de dentro) costuradas em volta da boca, o que
forma um túnel curto. Colisão: um anel de caixas altas dentro da rocha (paredes para jogador, dragão e câmera) com um
vão na boca, e um círculo de "teto" que segura a câmera embaixo da cúpula. Dentro, `Environment.indoor` diminui o sol e
a luz do céu (a tocha passa a valer como à noite) e uma luz laranja sai do tesouro.

O dragão segue a mesma "superfície" de combate dos caranguejos (`pos`, `radius`, `takeHit`, `stun`…), então golpes,
flechas, pedras e magias funcionam nele sem código novo. Estados: dorme → acorda rugindo → persegue; mordida de perto
(pode ser bloqueada/aparada) e baforada de fogo a média distância (inspira 1 s, sopra 2,4 s girando devagar: dá para
sair do cone de lado, rolar através ou bloquear). Nunca sai da caverna; se o jogador sai, ele volta ao tesouro, se cura
e dorme de novo. Vencido, grava `dragon_dead` e fica caído sobre o tesouro. Testes em `tests/dragon.test.ts`.

### Explorador com esqueleto (Meshy + Mixamo) — `entities/mixamoBody.ts`

`public/models/personagem/explorador-rig.glb` (o explorador de mochila) tem o esqueleto Mixamo (28 ossos, sem dedos)
e 2 animações: andar e correr. O código também aceita parado (2) e nadar, se um modelo futuro trouxer; enquanto
faltarem, a pose procedural preenche esses estados. Ele foi montado com `tools/personagem-glb.cjs` a partir do GLB animado do Meshy (que vem sem textura):
põe as texturas do modelo "texture" (mesmos UVs), guarda só as rotações e a altura do quadril, e reempacota (1,65 MB).

- **Andar/correr/parado/nadar** vêm das animações, misturadas pela velocidade. A velocidade natural de cada animação é
  medida ao carregar (quanto o pé apoiado escorrega por segundo) e o ritmo acompanha a velocidade do jogador.
- **Todo o resto** (golpes, mira, bloqueio, assobio, rolamento, pulo, agachar, montar, sentar) continua vindo do
  `CharacterRig`, que segue rodando invisível. A cada quadro as rotações das articulações dele são copiadas para os
  ossos Mixamo, em relação à pose de ligação de cada um (`ossoMundo = juntaRig · juntaRigRepouso⁻¹ · ossoLigação`),
  e misturadas por cima das animações. Ações de braço só pegam tronco, cabeça e braços: as pernas continuam correndo.
- **Outros personagens:** a lista `MODELS` define cada modelo (arquivo, altura, caixa da mochila opcional);
  `loadRigModel(chave)` carrega no início e `useRigModel(chave, rig)` veste um `CharacterRig`. A Manuella
  (`manuella-rig.glb`, 44 ossos) usa isso: parada e acenando, a pose vem do rig procedural dela (escala 1,03: irmã mais velha, um pouco mais alta que o jogador).
- As articulações do rig são posicionadas nos próprios ossos (`fitRigToPoints`), e as mãos do rig passam a ser filhas
  das mãos do esqueleto, então ferramentas, tocha, escudo e arco seguem as animações.
- A mochila vinha com pesos automáticos nos braços e na cabeça (achatava com os braços para cima): os vértices atrás
  das costas (caixa `BACKPACK`) são presos só ao osso Spine2.
- Se o arquivo não carregar, fica o boneco procedural. O caminho "modelo sem esqueleto com pesos gerados por código"
  (abaixo, `skinToRig`) continua disponível para modelos estáticos.

### Personagem importado sem esqueleto (reserva)

O GLB do Meshy é uma "estátua" em pose A, sem ossos nem animações. Em vez de gerar esqueleto e animações fora do jogo,
`skinnedModel.ts` liga o modelo aos grupos de articulação do `CharacterRig` (quadril, coluna, cabeça, pernas, joelhos,
pés, ombros e cotovelos), que viram os "ossos" de um `SkinnedMesh`:

1. As articulações foram **medidas no modelo** (`EXPLORER_LANDMARKS`, em unidades do GLB) e o rig é montado nelas;
   o comprimento das pernas vai para `rig.legs` (o pé continua tocando o chão nas animações).
2. Pose de ligação: o rig parado com os braços abertos no mesmo ângulo da pose A do modelo.
3. Pesos por vértice: distância até cada osso dividida pela grossura do membro, os 4 maiores. Duas regras corrigem os
   casos difíceis: o que fica para fora do tronco na altura dos braços é só do braço (as mãos encostam no quadril na
   pose A) e a bolsa é só do quadril.
4. Esconder a cabeça (câmera colada) encolhe o osso da cabeça, já que um `SkinnedMesh` não esconde partes.

Para trocar o modelo: medir as articulações de novo (fatias do modelo em Y) e conferir em `previa-meshy.html`
(só no `npm run dev`), que mostra o personagem em 9 poses. Se o GLB não carregar, o corpo procedural continua.

## Desempenho

Técnicas usadas: grama densa posicionada na GPU ao redor da câmera (lê altura, cor e densidade de texturas do terreno; custa ~2–3 ms na Intel UHD); instancing para vegetação, rochas e recursos; fusão de malhas estáticas por material (ruínas, acampamento,
personagens, nuvens); matrizes estáticas congeladas; terreno em blocos com culling por frustum; entidades distantes ocultas;
HUD que só toca no DOM quando algo muda; resolução dinâmica (até 60%); quatro níveis de qualidade.

Medições reais (tempo de quadro sincronizado com a GPU, cena do acampamento / das ruínas), feitas no navegador interno
do ambiente de desenvolvimento, que usa a **Intel UHD Graphics** integrada do notebook, janela de ~1200×890:

| Nível | Acampamento | Ruínas | FPS aprox. |
| --- | --- | --- | --- |
| Econômico | 12,4 ms | 11,3 ms | ~80 |
| Equilibrado | 24,9 ms | 23,3 ms | ~40 (a resolução dinâmica sobe isso) |
| Alto | 67 ms | 63 ms | ~15 |
| Ultra | 101 ms | 91 ms | ~10 |

Na GPU integrada o jogo escolhe **Equilibrado** com resolução dinâmica. A RTX 4050 da máquina não foi medida
(o navegador interno não a usa); os níveis Alto e Ultra (oclusão de ambiente GTAO, MSAA 4×, sombras 4K) foram pensados para ela.

## Ganchos de teste

Em `npm run dev` (ou com `?debug` na URL) o objeto `window.__zap` expõe: `step(segundos)`, `setHour(h)`, `setDay(d)`,
`teleport(x, z)`, `view(pos, alvo)`, `shot(nome)` (salva PNG em `screenshots/`), `give(item, n)`, `info()`,
`key(código)` (aperta uma tecla virtual) e `game` (acesso completo ao jogo).
Eles permitem validar o jogo mesmo com a aba em segundo plano.

## Limitações conhecidas

- Multiplayer, servidor com autoridade e economia entre jogadores estão no GDD, mas fora do escopo deste protótipo
  (a arquitetura de dados — inventário, missões, flags — já é serializável para um servidor no futuro).
- Os céus começam no Santuário Celeste (Capítulo II); subterrâneo, masmorras de grupo e os ramos tecnológicos das classes
  ainda não existem. Os ramos Corpo a corpo e À distância têm bônus e uma habilidade cada; armas de distância (arco,
  besta) ainda não existem: o arremesso usa pedras.
- O mapa mostra todas as ilhas (só os nomes dependem de descobrir); ainda não há barco para atravessar o mar entre elas.
- As ilhas novas ainda não têm fauna, monstros nem decoração próprios do bioma (só recursos coletáveis e grama).
- Desempenho da v0.4 medido na Intel UHD, Equilibrado, 1024×768, cena do acampamento: 21,7 ms por quadro
  (v0.3: 21,3 ms) e 457 chamadas de desenho (v0.3: 440). Sobre uma ilha nova ~19 ms; em mar aberto ~15 ms.
