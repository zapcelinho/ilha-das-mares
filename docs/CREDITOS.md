# Créditos e licenças

## Conteúdo do jogo

A maior parte do conteúdo visual e todo o som foram **gerados por código** neste projeto. As exceções são os modelos 3D
importados (todos CC0), listados na seção seguinte. Nenhuma textura, HDRI ou arquivo de áudio externo foi incluído:

| Recurso | Origem |
| --- | --- |
| Terreno, praias, penhasco, poças de maré | Gerados proceduralmente (`src/world/terrain.ts`) |
| Árvores, palmeiras, arbustos, grama, flores, corais, rochas | Geometria facetada e pintada por código (`src/render/geo.ts`, `src/world/decor.ts`) |
| Ruínas, Porta do Sol, acampamento, píer, barco | Modelados por código (`src/world/structures.ts`) |
| Caverna do Dragão e o tesouro | Modelados por código (`src/world/dragonCave.ts`) |
| Símbolos (sol, espiral, círculos concêntricos), placas | Desenhados em canvas em tempo de execução |
| Dona Nai, Manuella (se o modelo do Meshy não carregar), caranguejo de pedra, dragão da caverna, gaivotas (e o explorador, se o modelo do Meshy não carregar) | Modelados e animados por código (`src/entities/`) |
| Céu, lua com fases, estrelas, nuvens, ilhas distantes, vulcão | Shaders e geometria procedurais (`src/world/sky.ts`) |
| Água, espuma, cáusticas, cachoeira | Shaders próprios |
| Ambiência, passos, efeitos, trilha | Sintetizados com a Web Audio API (`src/audio/audio.ts`) |

## Modelos 3D importados

Em `public/models/itens/` e `public/models/cenario/`, carregados por `src/render/assets.ts` (se algum falhar, o jogo volta ao modelo feito por código):

| Arquivo | Uso no jogo | Origem | Licença |
| --- | --- | --- | --- |
| Axe, WoodenTorch, Bandages | machado, tocha, ícone da bandagem | Quaternius — Survival Pack | CC0 1.0 |
| Spear, Shield_Round | lança, escudo de madeira | Quaternius — Medieval Weapons Pack | CC0 1.0 |
| Chest_Closed, Chest_Open, Potion3_Filled | baú da ilhota, ícone do tônico | Quaternius — RPG Items Pack | CC0 1.0 |
| FishingRod_Lvl1, Clownfish, BlueTang | vara de pesca, ícones de peixe | Quaternius — Cute Fish Pack | CC0 1.0 |
| PalmTree_1–4, Plant_1, Plant_3, Bush_1 (em `public/models/cenario/`) | palmeiras da praia, plantas e arbustos | Quaternius — Nature Pack | CC0 1.0 |
| Coconut_Half (em `public/models/cenario/`) | cocos caídos na areia | Quaternius — Crops Pack | CC0 1.0 |
| Cauldron, Bench_1, Barrel, Bags, Bag_Open, Package_1, Crate, MarketStand_1 (em `public/models/cenario/`) | caldeirão, banco, barris, sacos, caixote e barraca de troca do acampamento | Quaternius — Medieval Village Pack | CC0 1.0 |
| BoatWSail (em `public/models/mar/`) | veleiro ancorado no píer | Quaternius — Ships Pack / Cute Fish Pack | CC0 1.0 |
| Dolphin, Manta_ray, Shark, Whale (em `public/models/mar/`) | golfinhos, arraia, tubarão e baleia no mar aberto | Quaternius — Fish Pack | CC0 1.0 |
| Bow_Wooden, Arrow (em `public/models/itens/`) | arco de madeira e flechas (ponta recolorida para pedra) | Quaternius — Medieval Weapons Pack | CC0 1.0 |
| Horse (em `public/models/criaturas/`) | Caju, o cavalo da Manuella (cores ajustadas; sela e manta feitas por código) | Quaternius — Animals Pack | CC0 1.0 |
| Wolf, Spider, Snake (em `public/models/criaturas/`) | lobos (pelagem recolorida), aranhas e cobras | Quaternius — Animals Pack / Easy Enemies Pack | CC0 1.0 |

Autor: [Quaternius](https://quaternius.com) (domínio público, crédito opcional). Arquivos obtidos do espelho
[trebeljahr/quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase). Algumas cores foram ajustadas no
código (ex.: lâminas de metal viram pedra) para combinar com a ilha. A vegetação é convertida em geometria
com cores por vértice na paleta da ilha, para usar o mesmo material (vento, luz de contorno) das plantas feitas por código.

## Personagem principal (Meshy)

| Arquivo | Uso no jogo | Origem | Licença |
| --- | --- | --- | --- |
| `public/models/personagem/explorador-rig.glb` | o explorador de mochila (jogador), com esqueleto e animações de andar e correr | Gerado pelo dono do projeto no [Meshy](https://www.meshy.ai) (IA, "Backpack Explorer"), esqueleto e animações automáticos do Meshy (padrão Mixamo) | Conforme o plano do Meshy usado (ver nota) |
| `public/models/personagem/manuella-rig.glb` | a Manuella (NPC do curral), com esqueleto e animações de andar e correr | Gerado pelo dono do projeto no Meshy (IA), esqueleto e animações automáticos do Meshy (padrão Mixamo) | Conforme o plano do Meshy usado (ver nota) |

O arquivo original (10 MB) foi reduzido para 0,95 MB: texturas de cor e relevo em 1024 px JPEG, sem a textura de metal/rugosidade
e sem a animação "Wave for Help" (`tools/personagem-glb.cjs`). O da Manuella (8 MB) ficou com 0,79 MB do mesmo jeito.
**Nota de licença:** no plano gratuito do Meshy os modelos saem em CC BY 4.0 (exige dar crédito ao Meshy); nos planos
pagos o dono do modelo é quem o gerou. Confirmar o plano antes de vender o jogo.

A direção de arte segue as referências internas da Vertere Games (concept arts da ilha ao pôr do sol, do caranguejo de
pedra e do jovem explorador). Nenhum nome, marca ou personagem de terceiros foi usado.

**Divulgação de IA (exigência da Steam):** o código e o conteúdo procedural deste protótipo foram escritos com
assistência de IA (Claude).

## Bibliotecas

| Biblioteca | Licença |
| --- | --- |
| [three](https://github.com/mrdoob/three.js) (incluindo `examples/jsm`) | MIT |
| [vite](https://github.com/vitejs/vite) | MIT |
| [typescript](https://github.com/microsoft/TypeScript) | Apache-2.0 |
| [vitest](https://github.com/vitest-dev/vitest) | MIT |
| @types/three, @types/node | MIT |

Fontes tipográficas da interface, empacotadas no jogo (nada é carregado da internet durante o jogo):

| Fonte | Uso | Pacote | Licença |
| --- | --- | --- | --- |
| [Cinzel](https://github.com/NDISCOVER/Cinzel) (Natanael Gama) | títulos curtos | `@fontsource/cinzel` | SIL Open Font License 1.1 |
| [Nunito Sans](https://github.com/googlefonts/NunitoSans) (Vernon Adams, Jacques Le Bailly e outros) | textos, números | `@fontsource/nunito-sans` | SIL Open Font License 1.1 |

Se elas não carregarem, o jogo usa as fontes do sistema (Palatino Linotype / Georgia e Segoe UI).
Os ícones da interface (`src/ui/glyphs.ts`) foram desenhados para o projeto em SVG.
