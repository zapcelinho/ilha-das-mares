# Mundo novo — continentes, biomas e vulcões (plano de trabalho)

Pedido do dono em 30/11/2026: "a ilha principal como um continente, mas a parte litorânea, com algumas ilhas em
volta, e um pouco mais distante outros continentes, vulcões e biomas diferentes como deserto, gelo etc."

## Decisões do dono (seguir)

1. **Península:** a ilha inicial vira a ponta litorânea de um continente, ligada por terra ao norte (sempre, sem
   depender da maré). Tudo o que existe na ilha (acampamento, píer, ruínas, penhasco, caverna do dragão) continua
   igual e no mesmo lugar.
2. **Biomas misturados, como no Minecraft:** manchas de bioma espalhadas pelo mundo (sem regra de norte frio / sul
   quente). Cada continente tem um pouco de tudo. Perto do começo o clima é ameno (campo e floresta), os biomas
   extremos ficam mais longe.
3. **Jangada** para atravessar o mar até os outros continentes (fica para uma fase própria).
4. **Vulcões com lava que queima**, com aviso claro antes (brilho, fumaça, calor).

## Como funciona (técnico)

- `src/world/continents.ts` (puro, testado): um campo de "continentalidade" de baixa frequência decide terra/mar;
  o continente de casa é forçado ao norte, ligado à ilha por um istmo; em volta da ilha (sul, leste, oeste) o mar
  fica livre até ~600 m; outros continentes só a partir de ~2 km. Clima (temperatura + umidade, ruído) escolhe o
  bioma; perto da origem o clima é puxado para ameno.
- `worldHeight()` = o maior entre ilha inicial, continentes e arquipélago. As ilhas pequenas aparecem nas águas
  costeiras (mais densas perto do litoral, raras no mar aberto) e nunca em cima de continente.
- Cores do chão e vegetação por bioma; os recursos do continente nascem em blocos perto do jogador (como as ilhas).

## Mundo conhecido (pedido do dono, 30/11/2026, com imagens de mapas de fantasia como referência)

O continente de casa é **desenhado à mão** em `src/world/knownWorld.ts` (dados + funções puras, testadas em
`tests/knownWorld.test.ts`): regiões com nome (elipses de borda irregular ou faixas ao longo de linhas, para serras),
o Lago Espelho, o Rio da Maré (a água é o próprio mar: o rio e o lago sobem e descem com a maré) e o vulcão Monte
Brasa (cone com cratera). `continents.ts` usa esse desenho dentro do continente (`homeK`) e o sorteio fora dele.
O mapa grande é ilustrado (`src/ui/mapIllustrated.ts`): desenhos a tinta por bioma, vulcão, navio e nuvens sobre o
que não foi explorado (`src/gameplay/explored.ts`, células de 100 m, salvo em `SaveData.explored`).
Para mudar o mundo: edite as coordenadas em `knownWorld.ts` (norte = −z, leste = +x; a ilha fica em 0, 0).

## Fases

- [x] **Fase 1 — geografia:** continente de casa (península ao norte), costa com ilhas, oceano, continentes
      distantes; relevo (planícies, colinas, cordilheiras); cores e vegetação básica por bioma (campo, floresta,
      deserto, gelo, montanha); nomes das regiões; mapa. Feita: `world/continents.ts`, `world/continentLife.ts`;
      as montanhas pintadas do horizonte (`sky.ts`) saíram. Por enquanto as árvores do gelo e do deserto são as comuns
      (poucas): pinheiros com neve e cactos vêm na fase 2.
- [x] **Fase 2 — biomas de verdade:** modelos novos (pinheiro com neve, cacto, arbusto seco), recursos próprios de cada
      bioma, neve caindo no gelo, miragem/calor no deserto, sons de passo (neve, areia). Feita: `render/biomeGeo.ts`,
      `world/biomeWeather.ts` (clima puro testado + partículas), item `figo_cacto`, superfície `snow`.
- [ ] **Fase 3 — vulcões:** montanhas com cratera, lava brilhando, fumaça visível de longe, rocha escura; lava tira
      vida (aviso antes); talvez uma ilha vulcânica.
- [ ] **Fase 4 — jangada:** fabricada na bancada, montar/navegar/guardar, mar aberto entre continentes.
- [ ] **Fase 5 — vida:** animais por bioma, ruínas/cavernas/baús gerados, moradores e missões curtas.

Ao fim de cada fase: testes + build, conferir no navegador (capturas), `CHANGELOG.md`, marcar aqui, perguntar ao dono
antes de publicar.
