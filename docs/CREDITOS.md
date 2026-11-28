# Créditos e licenças

## Conteúdo do jogo

Todo o conteúdo visual e sonoro foi **gerado por código** neste projeto — nenhum modelo, textura, HDRI ou arquivo de
áudio externo foi baixado ou incluído:

| Recurso | Origem |
| --- | --- |
| Terreno, praias, penhasco, poças de maré | Gerados proceduralmente (`src/world/terrain.ts`) |
| Árvores, palmeiras, arbustos, grama, flores, corais, rochas | Geometria facetada e pintada por código (`src/render/geo.ts`, `src/world/decor.ts`) |
| Ruínas, Porta do Sol, acampamento, píer, barco | Modelados por código (`src/world/structures.ts`) |
| Símbolos (sol, espiral, círculos concêntricos), placas | Desenhados em canvas em tempo de execução |
| Explorador, Dona Nai, caranguejo de pedra, gaivotas | Modelados e animados por código (`src/entities/`) |
| Céu, lua com fases, estrelas, nuvens, ilhas distantes, vulcão | Shaders e geometria procedurais (`src/world/sky.ts`) |
| Água, espuma, cáusticas, cachoeira | Shaders próprios |
| Ambiência, passos, efeitos, trilha | Sintetizados com a Web Audio API (`src/audio/audio.ts`) |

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

Fontes tipográficas: usadas as fontes do sistema (Palatino Linotype / Georgia e Segoe UI) — nada é baixado.
