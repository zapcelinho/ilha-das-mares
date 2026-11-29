# Roteiro de produção

Segue o plano do GDD: **quatro etapas, cada uma só começa quando a anterior passa no seu portão.**
Atualize as caixas conforme o trabalho avança.

| Etapa | Pergunta que responde | Situação |
| --- | --- | --- |
| 1. Protótipo | O jogo é gostoso de jogar? | **Conteúdo pronto (v0.2.0) — falta passar no portão 1** |
| 2. Fatia vertical | Uma parte pequena com qualidade de jogo final convence parceiros e jogadores? | A seguir |
| 3. Produção | O jogo completo (eras, biomas, profissões) se sustenta? | Futuro |
| 4. Multiplayer e lançamento | A economia e o mundo compartilhado funcionam com muita gente? | Futuro |

O protótipo já passou do que o GDD pedia (o GDD pedia só ilha, personagem, dia/noite, maré, coleta e um monstro).
O risco agora é **continuar adicionando coisas sem saber se o núcleo é divertido**.

---

## Primeiro teste (28/11, o próprio dono jogando)

- **Divertido:** explorar, coletar e fabricar.
- **Faltava:** ação, arma à distância, mais monstros, montaria logo no início (cavalo dado pela Manuella).
- **Trava:** o mapa acaba rápido — precisa crescer muito, a ponto de parecer infinito; falta interagir com o cenário
  (cavar, construir casa).
- **Ajustes:** energia gastava rápido e em tudo (agora só correndo); nado precisa de fôlego e de afundar sem energia.

Entregas decididas a partir desse teste:

| Versão | Conteúdo | Situação |
| --- | --- | --- |
| v0.3 Ação e montaria | Energia só correndo, nado com fôlego, arco e flechas, lobos/aranhas/cobras, Manuella e o cavalo Caju | Publicada |
| v0.3.1 Ajustes | Ficha do inimigo, coletáveis com contorno e nome, NPCs e cavalo no mapa, escada do píer, visual novo da interface | Publicada |
| v0.4 Mundo sem fim | Arquipélago gerado em blocos que carregam conforme você navega/cavalga, biomas novos, barco | **Em andamento** — parte 1 publicada (mundo em blocos + arquipélago com 4 tipos de ilha); faltam barco e biomas mais ricos |
| v0.5 Mexer no mundo | Cavar buracos (terreno deformável), construir casa em peças nos terrenos desbloqueados | Depois |

Notas técnicas para a v0.4: hoje a ilha é um mapa fixo de 440 × 440 m (terreno, água e grama dependem disso). Para
"infinito" será preciso trocar para **blocos de terreno gerados sob demanda** (com cache e descarregamento), a água
lendo a altura do bloco em vez de uma textura fixa, e coordenadas recentralizadas para não perder precisão longe da
origem. É a maior mudança de engenharia do projeto — vai num PR só dela.

Como ficou (parte 1): blocos de terreno sob demanda com cache, água e grama em janelas que seguem o jogador, ilhas
procedurais com recursos. A recentralização foi avaliada e **não foi necessária**: a precisão de ponto flutuante continua
boa até o limite de 12 km (ver `docs/TECNICO.md`). Próximos passos da v0.4: **barco** (atravessar o mar entre as ilhas
sem nadar), biomas com mais identidade (fauna, monstros e decoração próprios de cada tipo de ilha) e "neblina de guerra"
no mapa (hoje o mapa mostra todas as ilhas, só os nomes dependem de descobrir).

## Caverna do Dragão — feito em 29/11

Um morro de pedra oco a oeste do bosque, com um dragão chefe que dorme sobre um tesouro e cospe fogo. Ideias para
depois: uma missão que leve até lá (hoje só a trilha e o nome no mapa), receita que use as escamas (escudo de escamas,
resistente a fogo) e um modelo do Meshy para o dragão, se o dono quiser.

## Personagem novo (modelo 3D do Meshy) — feito em 29/11

Atualização: o Meshy gerou a versão com esqueleto e 5 animações (parado ×2, andar, correr, nadar), já no jogo
(`entities/mixamoBody.ts`). Para melhorar ainda mais: gerar no Meshy/Mixamo ataque com arma, pulo, rolar, montar e
mirar com arco — cada uma que chegar substitui a versão do jogo. Antes disso:
O modelo baixado do Meshy veio só com textura, sem esqueleto. Ele foi ligado ao rig do jogo por código
(`src/entities/skinnedModel.ts`, explicado em `docs/TECNICO.md`), então todas as animações antigas valem para ele.
Pendências: confirmar a licença do plano do Meshy; a Manuella já usa o modelo do Meshy (29/11); Dona Nai ainda é
procedural (dá para fazer o mesmo com o modelo dela); o piscar de olhos se perdeu (os olhos agora são pintura).

Plano original, para referência:

O dono gerou no **Meshy** um modelo 3D do explorador (igual à capa: cabelo espetado, bermuda, bolsa lateral,
sandálias), ainda cinza, com animação de corrida (só há um vídeo da tela; o arquivo ainda não foi baixado).
Para trocar o personagem procedural (`src/entities/characterRig.ts`) por ele:
1. Baixar do Meshy em **.glb** com esqueleto ("rig") e animações; conferir a licença do plano (uso comercial) e
   registrar em `docs/CREDITOS.md` (é gerado por IA: a Steam exige o aviso).
2. Pintar na paleta do GDD (vertex colors ou textura simples), reduzir polígonos (alvo: Intel UHD a ~40 FPS).
3. Animações necessárias: parado, andar, correr, pular, nadar, atacar (combo), bloquear, rolar, mirar com o arco,
   montar, coletar, acenar. As que faltarem: Mixamo ou gerar no Meshy.
4. Manter a mesma interface do `CharacterRig` (o jogo chama `animate()`, `head`, `setHeadVisible`, pontos das mãos para
   ferramentas/tocha/arco) para não mexer no resto. O rosto ao vivo (`ui/portrait.ts`) usa a cabeça e a camada 1.

## Portão 1 — teste com mais jogadores

- [ ] 5 a 8 pessoas jogam 20 minutos sem ajuda (gravar a tela ou observar em silêncio).
- [ ] Anotar onde travam, onde se perdem, o que repetem por vontade própria.
- [ ] Perguntas de saída: o que foi mais divertido? O que irritou? Jogaria de novo amanhã?
- [ ] Telemetria simples e anônima no próprio jogo (tempo até cada missão, mortes, onde desistiram) — opcional.
- **Passa no portão se:** a maioria termina o Capítulo I e diz que voltaria a jogar.

## Etapa 2 — Fatia vertical (qualidade de jogo final em uma área)

Foco: a **Enseada + Ruínas das Marés** no nível de qualidade de um jogo lançado.

Arte e sensação
- [ ] Personagem mais detalhado (rosto expressivo, roupa com dobras) e animações de qualidade (andar, correr, golpes).
- [ ] Sombras de nuvens passando pelo chão; névoa baixa da manhã; chuva com poças.
- [ ] Trilha sonora e efeitos com mais personalidade (hoje são 100% sintetizados).
- [ ] Interface final: tipografia própria, ícones, transições, acessibilidade (tamanho de texto, daltonismo).

Jogabilidade
- [ ] Ajustes vindos do teste do portão 1.
- [ ] Combate com mais variedade (2–3 inimigos com comportamentos diferentes) e feedback mais forte.
- [ ] Tutorial invisível revisado com base nos testes.

Engenharia (dívida técnica — fazer antes de crescer)
- [ ] Dividir `src/game.ts` (2 mil linhas) em sistemas: combate, interação, fluxo/estados, salvamento, HUD.
- [ ] Teste automático de ponta a ponta no navegador (Playwright): abre, inicia jogo, anda, coleta, salva — roda no GitHub.
- [ ] Testes do salvamento (abrir saves de versões antigas).
- [ ] Orçamento de desempenho medido em CI (tempo de quadro em cena fixa).
- [ ] Comprimir modelos e o bundle (hoje 1 MB de JS): carregar partes sob demanda.

**Portão 2:** a fatia é mostrada a parceiros/jogadores e a reação é "quero jogar isso".

## Etapa 3 — Produção (conteúdo do GDD)

Em ordem de era (o GDD usa as eras como guia de design):
- [ ] Era do Bronze: barco jogável na maré alta, mergulho com fôlego, primeiros metais (forja).
- [ ] Profissões com limite de maestria (o jogador domina poucas).
- [ ] Construção em terrenos desbloqueáveis.
- [ ] Novos biomas: deserto (calor) e montanha (frio) com tolerância ao ambiente.
- [ ] Subterrâneo: cavernas e masmorra com miniboss e boss.
- [ ] Decisões em aberto do GDD: nome final, origem do mistério, moedas, regras de morte.

## Etapa 4 — Multiplayer e lançamento

- [ ] Servidor com autoridade (inventário, trocas e combate decididos no servidor), banco de dados, operações atômicas.
- [ ] Mundos pequenos primeiro; economia entre jogadores; PvP só nas cavernas.
- [ ] Decidir plataforma: navegador + Steam (via empacotador) — com divulgação de IA exigida pela Steam.

---

## Como trabalhamos (processo)

- Cada mudança nasce numa **branch** (`feature/nome`), vira um **pull request** e só entra no `main` com a verificação
  automática verde. O `main` é sempre a versão publicada.
- Toda mudança visível é validada com capturas; toda lógica nova pura ganha teste.
- Cada entrega atualiza o `CHANGELOG.md`; versões são marcadas com tags (`v0.3.0`…) e GitHub Releases.
- Modelos e sons de terceiros só com licença livre (CC0/CC-BY) e registrados em `docs/CREDITOS.md`.
