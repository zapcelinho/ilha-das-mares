# Redesign de UI/UX e HUD — "Adventure Fantasy UI" (plano de trabalho)

Pedido do dono em 29/11/2026. O texto completo está em [`BRIEFING.md`](BRIEFING.md) (chegou **cortado na seção 9**;
pergunte se há seções 10+ antes de encerrar). Este arquivo é o plano para qualquer Claude continuar o trabalho,
inclusive de outra conta.

**Estado:** fases 0 e 1 prontas. Próxima: **fase 2** (HUD de cima).
Branch de trabalho: `feature/ui-aventura` (sai de `main`). Marque cada fase aqui ao concluir.

- [x] Fase 0 — análise e plano (este arquivo)
- [x] Fase 1 — design system (tokens, fontes, componentes, scrollbars) — `src/ui/theme.css` + `src/ui/glyphs.ts`, refeita no estilo aprovado
- [ ] Pedidos novos do dono: ~~árvore de habilidades em **constelação**~~ (feita: `src/ui/skillTreeView.ts`) (céu estrelado, personagem no centro, ramos que
      acendem, zoom/arrastar) e **mapa de pergaminho** (papel velho, mar verde-água com ondinhas, rosa dos ventos, "X")
- [ ] Fase 2 — HUD de cima (status, bússola, minimapa + ambiente, rastreador de missões, nome da região)
- [ ] Fase 3 — HUD de baixo (hotbar de 8, barra de XP, avisos contextuais, HUD adaptativo, subida de nível)
- [ ] Fase 4 — inventário em 3 colunas + raridades
- [ ] Fase 5 — tela de fabricação separada
- [ ] Fase 6 — roda radial evoluída
- [ ] Fase 7 — seções que faltaram no briefing (perguntar ao dono), toque/celular, desempenho, documentação

---

## Como continuar de outra conta (leia primeiro)

1. `git clone https://github.com/zapcelinho/ilha-das-mares` → `git checkout feature/ui-aventura` → `npm install`.
2. Leia `CLAUDE.md` (regras do projeto: falar em português simples com o dono, não publicar sem ele pedir,
   **push em `main` publica o jogo** no GitHub Pages), depois `docs/TECNICO.md` e este plano.
3. `npm run dev` → http://localhost:5190. Testes: `npm test` e `npm run build` precisam passar.
4. Teste no navegador interno do Claude: o jogo abre numa tela "Entrar" → clique **Entrar** → **Pular abertura** →
   **Continuar jornada** (cada edição recarrega a página e é preciso repetir). Depois use `window.__zap`
   (`step`, `teleport`, `setHour`, `view`, `key`, `shot`). `__zap.shot(nome)` grava só o 3D (sem o HTML) em
   `screenshots/`; para ver o HUD/HTML use a captura do painel (às vezes vem atrasada: tire duas).
5. No Windows: **não** reescreva arquivos com `Get-Content`/`Set-Content` do PowerShell 5.1 (estraga acentos);
   use a ferramenta de edição. O `gh` fica em `C:\Program Files\GitHub CLI\gh.exe`.
6. Ao fim de cada fase: atualizar `CHANGELOG.md` / `docs/TECNICO.md`, marcar a fase acima, commit na branch e
   **perguntar ao dono** se pode publicar (PR → merge em `main`).

---

## O que já existe (mapa da interface atual)

| Peça | Onde | Observação |
| --- | --- | --- |
| Marcação do HUD | `index.html` (`#hud`) | cartão do jogador, cartão do inimigo, bússola, minimapa, missão, XP, hotbar, avisos |
| Lógica do HUD | `src/ui/hud.ts` (`Hud`) | `put()` só mexe no DOM quando o valor muda — **manter esse padrão** (desempenho) |
| Estilos | `src/ui/styles.css` (~640 linhas) | duas camadas: a original e "Visual 2" (placas escuras roxas com borda dourada). Tokens em `:root` |
| Retrato ao vivo | `src/ui/portrait.ts` | rosto real do personagem no cartão e corpo no inventário (camada 1 do Three.js) |
| Bússola | `Hud.compass()` | já gira com a câmera e mostra marcadores com distância; marcadores vêm do `game.ts` |
| Minimapa | `src/ui/minimap.ts` + `#daydial`, `#mm-time`, `#mm-tide` | relógio, mostrador de dia e maré já existem |
| Mapa grande | `src/ui/map.ts` | marcações do jogador, regiões descobertas |
| Missões | `src/gameplay/quests.ts` | dirigidas por dados: `title`, `detail(ctx)`, `marker(ctx)`, `done(ctx)` |
| Painéis | `src/ui/panels.ts` | abas Inventário / Personagem / Habilidades (Tab), Mapa (M), Menu (Esc), Configurações, Controles |
| Inventário | `Panels.renderInventory()` | grade de itens + **fabricação junto** (receitas de `RECIPES`) |
| Itens | `src/gameplay/items.ts` | `ITEMS`, `RECIPES`, `TOOLS`, `HOTBAR`. **Não existem** raridade, durabilidade, peso nem valor |
| Ícones | `src/ui/icons.ts` | ícones 3D renderizados com Three.js (regra: **nada de emoji** em itens/ferramentas) |
| Roda de itens | `src/ui/itemWheel.ts` + `src/gameplay/loadout.ts` | segure F: 7 ferramentas + 2 curas; toque rápido em F usa a cura 1 |
| "Hotbar" atual | `Hud.hotbarUpdate()` / `curesUpdate()` | na verdade é o *loadout*: ferramenta na mão + 2 curas. Teclas 1–7 trocam ferramenta (atalho escondido) |
| Habilidades | `#abilities`, `Hud.setAbilities()` | botões com recarga ao lado da hotbar |
| Avisos | `#prompt` (`setPrompt`), `#feed`, `#toast`, `#region` | aviso "E …" de interação, coletas, mensagens, nome da região |
| Diálogo | `src/ui/dialog.ts` | jogado no teclado (E / W-S / 1–9), mouse continua preso |
| Configurações | `src/config/settings.ts` | `hudHidden`, qualidade, FOV, volumes… (campos novos **opcionais**) |
| Toque/celular | `src/ui/touch.ts` + regras `body.touch-ui` no CSS | todo layout novo precisa de versão para toque |
| Save | `src/save/save.ts` | campos novos em `SaveData` sempre opcionais (saves antigos não podem quebrar) |

Estados de buff/debuff que existem de verdade (para os ícones sob as barras): tocha acesa (e horas), Lume ativo,
perto de fogueira (horas de lenha), gibão (−20% dano), amuleto (+25 vida), casca (habilidade), fôlego embaixo
d'água, energia esgotada, noite (monstros mais fortes). Hoje alguns aparecem como "chips" em `#status-chips` com
emoji — trocar por ícones próprios.

## Decisões já tomadas (seguir)

1. **Visual da interface = as cores e a luz do mundo** (decidido com o dono em 29/11, prévia aprovada em
   `previa-estilo.html`): areia, pedra lilás, roxo do entardecer, turquesa, cristal ciano dos fragmentos, luz dourada
   de cima e **sombras lilás**; placas **arredondadas** e levemente pintadas. O dono **recusou** três caminhos: o verde-
   escuro com borda dourada fina da 1ª versão da fase 1 ("genérico, cara de Claude"), o de desenho com contornos
   marrons ("desenho") e o low-poly facetado ("geométrico demais").
2. **Fontes:** Lilita One (títulos e botões, lembra o logo) e Nunito (textos), **empacotadas no projeto** (pacotes
   `@fontsource/lilita-one` e `@fontsource/nunito`, licença OFL) — nada de Google Fonts em tempo de jogo.
   Números pequenos e textos de combate sempre em Nunito.
2b. **Retrato e corpo do personagem** vêm do estúdio (`src/ui/studio.ts`): sempre iluminados, respirando, e o corpo
   gira 360° arrastando. Nunca usar a luz do mundo para eles (escurecia à noite).
3. **Sem dados falsos:** raridade entra como campo real em `ItemDef` (`rarity?: 'comum' | 'incomum' | 'raro' |
   'epico' | 'lendario' | 'mitico'`, padrão comum) com valores escolhidos item a item (ex.: fragmento/núcleo/escama =
   lendário/épico). **Durabilidade, peso e valor não existem**: não mostrar até existir o sistema (anotar como
   extensão planejada). Slots de equipamento: só os que funcionam hoje (ferramenta/arma na mão, escudo, roupa =
   gibão, amuleto, tocha); os outros (cabeça, pés…) ficam fora até haver itens.
4. **O jogo nunca pausa** (pedido recente do dono, "é um jogo online"). A roda de itens hoje deixa o mundo a 30%
   (`frame()`: `this.wheel.open → dt * 0.3`). O briefing diz "se for single-player, considere desacelerar" →
   **perguntar ao dono** se a roda deve continuar desacelerando ou não.
5. **Hotbar de 8:** evoluir o `loadout` para 8 espaços configuráveis (ferramentas, armas, consumíveis, magias),
   salvos como campo opcional no save; padrão montado com o que o jogador já tem (ferramentas + as 2 curas).
   Teclas 1–8; a roda (F) continua. A rodinha do mouse hoje é zoom da câmera → só usar para a hotbar com Shift ou
   não usar (o briefing diz "quando compatível").
6. **Fabricação separada:** nova aba/tela (`PanelTab` novo). Antes de escolher a tecla, conferir as livres em
   `Game.handleKeys()` e `Panels` (C = agachar, B = cavalo, K = personagem, J = habilidades, M = mapa).
7. **Missões com subobjetivos:** acrescentar em `quests.ts` um campo opcional `progress?(ctx): { label, have, need }[]`
   e usá-lo no rastreador (ex.: "Fragmentos encontrados 1/3").
8. **HUD adaptativo:** novo ajuste `hudMode: 'completo' | 'dinamico' | 'minimo'` (opcional no `Settings`); no
   dinâmico, missão/XP/bússola somem suavemente após alguns segundos sem uso e voltam em combate, ao mudar de
   objetivo, ao ganhar XP etc. `hudHidden` (H) continua.

## Fases em detalhe

### Fase 1 — design system
- Novo arquivo `src/ui/theme.css` (importado antes de `styles.css`) com todos os tokens: cores do briefing, raridades,
  fontes, espaçamentos, raios, sombras, durações de animação.
- Reescrever as duas camadas atuais de `styles.css` em cima dos tokens (painéis verde-escuros, bordas douradas
  finas, cantos orgânicos, ornamento discreto), sem mudar comportamento.
- Componentes CSS reutilizáveis: `.ui-panel`, `.ui-btn` (primário/secundário/fantasma), `.ui-tab`, `.ui-tooltip`,
  `.ui-modal`, `.ui-slot` (com raridade/selecionado/bloqueado/novo), `.ui-card`, `.ui-bar`, `.ui-toast`, `.ui-key`,
  `.ui-divider` (separador ornamental em SVG), scrollbar personalizada, estados hover/seleção/bloqueio/desativado.
- Trocar emojis restantes da interface (chips de status, habilidades, marcações do mapa, botões de toque) por
  ícones SVG próprios num `src/ui/glyphs.ts`.
- Verificar: menu inicial, HUD, todos os painéis, diálogo, morte, modo foto, versão toque.

### Fase 2 — HUD de cima
- Status sem placa grande: retrato circular com nível encaixado, nome, barras finas (vida vermelho-suave, mana azul,
  energia dourada) com "rastro" animado ao perder/ganhar, pulso discreto com vida baixa, linha de ícones de
  buff/debuff (dados reais listados acima). Cartão do inimigo no mesmo estilo.
- Bússola: N, NE, L, SE, S, SO, O, NO + ícones (missão, NPCs, acampamento, marcações do jogador) e distância do
  objetivo selecionado.
- Minimapa: moldura dourada, indicador de norte; em volta, ícones para hora, dia, clima, fase da lua, maré (nível e
  seta subindo/descendo) e nome da região.
- Rastreador de missões limpo, com subobjetivos/progresso, distância, recolher/expandir (tecla a definir) e
  animação de concluída.
- Nome da região ao entrar: animação cinematográfica discreta (já existe `showRegion`, refazer o visual).

### Fase 3 — HUD de baixo
- Hotbar de 8 (decisão 5), com tecla, quantidade, raridade, recarga, selecionado/indisponível, nome do item ao trocar.
- Barra de XP fina abaixo da hotbar, com número e brilho ao ganhar XP; subida de nível com partículas douradas e som.
- Avisos contextuais (Interagir, Conversar, Coletar, Abrir, Pescar, Fabricar, Examinar, Dormir, Equipar) com ícone e
  tecla, perto do objeto ou no centro de baixo. O texto já vem de `Game.interactTarget()`.
- HUD adaptativo (decisão 8) + opção nas Configurações.

### Fase 4 — inventário
- 3 colunas: personagem (retrato 3D já existe em `portrait.ts` modo `body`; girar/aproximar com o mouse) e slots de
  equipamento reais; mochila em grade (ícone grande, quantidade, raridade, equipado, selecionado, "novo"); detalhes
  do item com ações reais (Equipar, Consumir, Pôr na hotbar, Descartar com confirmação para itens importantes).
- Categorias, busca e ordenação (nome, quantidade, categoria, raridade, recentes — "recentes" precisa guardar a
  ordem de aquisição, campo opcional no save).
- Arrastar e soltar para a hotbar; menu de contexto (botão direito); tooltips.

### Fase 5 — fabricação
- Tela própria: categorias à esquerda, receitas no centro (pode fazer / falta material / bloqueada / nova), detalhes à
  direita (materiais tenho/preciso, quantidade, botão Fabricar com quantidade quando a receita permitir), animação
  e som ao fabricar. Lógica atual: `Game.craft(i)` + `Inventory.craft(recipe)`.

### Fase 6 — roda radial
- Mesmo funcionamento (segurar F, soltar escolhe), visual de instrumento de aventura: segmentos definidos, ícone
  ampliado no centro com nome/categoria/quantidade/equipado, itens indisponíveis apagados, aviso de
  confirmar/cancelar embaixo. Decisão 4 sobre desacelerar o tempo.

### Fase 7 — fechamento
- Perguntar ao dono pelas seções que faltaram no briefing.
- Revisar o layout de toque (`body.touch-ui`), telas pequenas (1024×768) e desempenho (alvo ~40 FPS na Intel UHD:
  nada de `backdrop-filter` pesado em muitos elementos, nada de alocar por quadro).
- Atualizar `CLAUDE.md`, `docs/TECNICO.md`, `CHANGELOG.md`, `docs/CREDITOS.md` (fontes).
