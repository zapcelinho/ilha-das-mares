# CLAUDE.md — Zap Adventures: A Ilha das Marés

Jogo de mundo aberto estilizado da **Vertere Games**, em Three.js no navegador. Este arquivo é lido
automaticamente pelo Claude ao abrir a pasta: mantenha-o atualizado quando o projeto mudar de forma relevante.

## Como falar com o dono do projeto

- Ele é iniciante em programação: explique em **português simples**, sem jargão, com passos concretos.
- Todo texto que o jogador vê é em **português brasileiro**.
- O personagem principal se chama **Lucca** (nome padrão; o jogador pode trocar na ficha). "Zap Adventures" é o nome do
  jogo, não do personagem.
- Não faça commit, push nem publique sem ele pedir. Um push em `main` **publica o jogo** no GitHub Pages.

## Trabalho em andamento

**Redesign de UI/UX e HUD ("Adventure Fantasy UI")** na branch `feature/ui-aventura`: plano e estado de cada fase
em `docs/redesign/PLANO.md`, pedido original do dono em `docs/redesign/BRIEFING.md`. Leia o plano antes de mexer
na interface.

## Onde está tudo

| Coisa | Onde |
| --- | --- |
| Código | `src/` (TypeScript, ~10,5 mil linhas) |
| Documento de design (GDD) | `C:\Users\mclza\Downloads\Design do jogo da VERTERE GAMES mundo, jogabilidade e mecânicas.md` |
| Concept arts de referência | `C:\Users\mclza\Downloads\*.png` (ilha ao pôr do sol, caranguejo rochoso, jovem explorador, ruínas) |
| Documentação técnica | `docs/TECNICO.md` · créditos/licenças em `docs/CREDITOS.md` · histórico em `CHANGELOG.md` |
| Roteiro de produção | `docs/ROTEIRO.md` |
| Repositório | github.com/zapcelinho/ilha-das-mares (branch `main`) |
| Jogo online | https://zapcelinho.github.io/ilha-das-mares/ (publicado a cada push em `main`) |
| Modelos 3D importados | `public/models/{itens,cenario,mar}` — só Quaternius **CC0**; registre cada novo arquivo em `docs/CREDITOS.md` |

## Comandos

```
npm run dev        # desenvolvimento em http://localhost:5190 (com ganchos de teste em window.__zap)
npm test           # testes (Vitest) — precisam passar antes de qualquer entrega
npm run build      # checagem de tipos + build de produção em dist/
npm run preview    # serve o build em http://localhost:4190 (o Iniciar.cmd faz isso)
```

## Arquitetura (resumo; detalhes em docs/TECNICO.md)

- `src/game.ts` — laço principal, estados (abertura, menu, jogo, diálogo, foto, cena), integra tudo. **Grande demais
  (2 mil linhas):** código novo deve ir para módulos próprios em `gameplay/`, `world/`, `ui/`, não para cá.
- `world/` terreno, água, céu/nuvens, ciclos (dia, lua, marés — funções puras em `cycles.ts`), colisão, ruínas,
  santuário celeste (Capítulo II), grama, acampamento. **Mundo sem fim:** a altura vem de `worldHeight()` (ilha inicial +
  continentes de `continents.ts` — a ilha é a ponta de uma península ao norte, biomas misturados; plano em
  `docs/mundo/PLANO.md`; o continente de casa é desenhado à mão em `knownWorld.ts` — lago, rio da maré, vulcão,
  regiões com nome — + arquipélago procedural de `archipelago.ts`), em blocos gerados sob demanda; `terrainStream.ts`
  monta as malhas perto do jogador, `rollingField.ts` as texturas de água/grama que o seguem, `isleLife.ts` e
  `continentLife.ts` os recursos das ilhas novas e dos continentes. Nada de
  mapa fixo: não use tamanhos fixos do mundo (`WORLD.half` só descreve a ilha inicial).
- `entities/` personagem procedural com rig (`characterRig.ts`), jogador, caranguejos, dragão (`dragon.ts`, chefe da
  caverna em `world/dragonCave.ts`), NPC, fauna, vida marinha.
- `gameplay/` itens e receitas (`items.ts`; **fabricar só numa bancada**: a do acampamento ou a portátil, `world/workbench.ts`), inventário, progressão, missões (`quests.ts`, dirigidas por dados),
  recursos coletáveis, fogueiras, árvore de habilidades.
- `render/` pipeline de pós-processamento, geometria facetada (`geo.ts`), materiais (vento, translucidez), assets GLB.
- `ui/` HUD, painéis, mapa e minimapa, diálogos, controles de toque, roda de itens (`itemWheel.ts`, segure F; 8 espaços que o **jogador** escolhe no inventário, lógica pura em
  `gameplay/loadout.ts`; soltar no meio cancela),
  estúdio do personagem (`studio.ts`: cópia do explorador numa cena própria com luz fixa, sempre iluminado e
  respirando; alimenta o rosto do HUD e o corpo das fichas, que gira 360° arrastando — o dono pediu que **não** use a
  luz do mundo), árvore de habilidades em constelação (`skillTreeView.ts`: SVG com zoom/arrastar/setas; posições e
  navegação são funções puras testadas), mapa grande em pergaminho e ilustrado (`mapParchment.ts` + `mapIllustrated.ts`: árvores, montanhas, vulcão a tinta e
  nuvens sobre o que não foi explorado, `gameplay/explored.ts`; o minimapa mantém as cores do
  jogo via `paintHeights` em `map.ts`), **ícones 3D** (`icons.ts`, renderizados com
  Three.js — **não usar emojis** para itens/ferramentas, é pedido explícito do dono).
- Física: colisão cinemática própria (heightfield + cilindros + caixas), não Rapier. Convenção: `addBox(..., rot)`
  usa o mesmo `rotation.y` do mesh (há teste em `tests/world.test.ts`).

## Regras de qualidade

1. Direção de arte do GDD: low-poly facetado com cor pintada, luz dourada, sombras lilás (nunca pretas), paleta
   areia/pêssego/rosa/lilás/turquesa/verde-musgo, coral como destaque, ciano só para bioluminescência e fragmentos.
   Isso vale para o **mundo 3D**. A **interface** segue o design system de `src/ui/theme.css`: as cores do mundo (areia,
   pedra lilás, roxo do entardecer, turquesa, cristal ciano), luz dourada, sombras lilás, placas arredondadas levemente
   pintadas, fontes Lilita One (títulos/botões) e Nunito (textos), ícones SVG de `src/ui/glyphs.ts`. Use os materiais
   `--m-*`, as sombras `--lift`/`--edge` e os componentes `.ui-*` dali, nunca cores soltas nem emojis. O dono **recusou**
   visual genérico (placas escuras com borda dourada fina), de desenho (contornos grossos) e low-poly facetado na UI.
   Nada do HUD pode cobrir o Lucca nem chamar mais atenção que ele: avisos de interação são só tecla + texto, sem
   fundo, ao lado do personagem (pedido do dono).
2. Toda mudança visível é **verificada no navegador** com capturas (`__zap.view(...)`, `__zap.shot(nome)` grava em
   `screenshots/`). Compilar não basta.
3. `npm test` e `npm run build` passando antes de entregar. Lógica nova e pura ganha teste em `tests/`.
4. Desempenho: o painel interno de testes usa a **Intel UHD** (alvo mínimo ~40 FPS no Equilibrado a 1024×768);
   a máquina do dono tem RTX 4050 (Chrome já configurado para alto desempenho). Não aloque objetos por quadro
   em caminhos quentes; prefira instancing e fusão de malhas.
5. Saves antigos não podem quebrar: campos novos em `SaveData` são opcionais.

## Testar sem a janela visível

Para testar à mão, o menu de pausa tem o **Modo Deus** (`gameplay/godMode.ts`, painel `deus` em `ui/panels.ts`):
invencível, todos os itens, mapa revelado, teleporte por clique no mapa. O painel de navegador interno costuma ficar
oculto (sem `requestAnimationFrame`). Use os ganchos:
`__zap.step(seg)`, `setDay(d)`, `setHour(h)`, `teleport(x, z)`, `view([x,y,z],[alvo])`, `cam(yaw, pitch, dist)`,
`give(item, n)`, `flag(nome)`, `info()`, `shot(nome)`. Para medir desempenho, sincronize com `gl.readPixels`.
