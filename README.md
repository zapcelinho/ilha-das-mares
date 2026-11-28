# Zap Adventures — A Ilha das Marés

Protótipo jogável do jogo de mundo aberto da **Vertere Games**, feito em Three.js e executado direto no navegador.
É a "fatia" do GDD: uma ilha com praia, bosque, penhasco, lagoa e ruínas que só aparecem na maré baixa;
personagem em terceira pessoa; ciclo de dia e noite; lua e marés; coleta, fabricação, combate contra o
caranguejo de pedra e o primeiro mistério — a Porta do Sol.

## Como jogar

- **Online (sem instalar nada):** https://zapcelinho.github.io/ilha-das-mares/
- **Mais fácil:** dê dois cliques em `Iniciar.cmd`. Ele instala o que faltar, prepara o jogo e abre o navegador em `http://localhost:4190`.
- **Modo desenvolvimento:** `npm install` e depois `npm run dev` (abre em `http://localhost:5190`).

Requisitos: Node.js 20+ (testado com 24.18) e um navegador com WebGL 2 (Chrome, Edge ou Firefox atuais).

> Notebooks com duas placas de vídeo: em *Configurações do Windows → Sistema → Tela → Gráficos*, defina o navegador como
> **Alto desempenho** para usar a placa dedicada (ex.: RTX). Sem isso o navegador costuma usar a placa integrada.

## Controles

| Ação | Teclado e mouse | Controle |
| --- | --- | --- |
| Mover | W A S D | Analógico esquerdo |
| Câmera | Mouse (clique na tela para capturar) | Analógico direito |
| Correr (só correr gasta energia) | Shift | L3 |
| Pular · na água: subir (segurar) | Espaço | A |
| Agachar / levantar (alterna) · na água: mergulhar (segurar) | C ou Ctrl | R3 |
| Atacar / usar ferramenta · com o arco: segurar para puxar, soltar para atirar | Botão esquerdo | X |
| Bloquear (aparar no tempo certo) | Botão direito (segurar) | LB |
| Esquivar (rolar) | Q | B |
| Interagir / coletar · montar e descer do cavalo | E | Y |
| Chamar o cavalo (assobio) | B | — |
| Ferramentas (6 = vara de pesca, 7 = arco) | 1 – 7 (ou Shift + roda) | — |
| Comer / curar (prefere peixe assado) | F | — |
| Inventário e fabricação | Tab ou I | Start |
| Mapa | M | Select |
| Personagem | K | — |
| Árvore de habilidades | J | — |
| Acender / apagar a tocha | T | — |
| Magias: Lume · Cura das marés · Pulso da maré | Z · X · C | — |
| Golpe giratório · Arremesso | R · G | — |
| Primeira / terceira pessoa | V | — |
| Zoom da câmera | Roda do mouse | — |
| Modo foto | P (F captura) | — |
| Ocultar HUD | H | — |
| Pausa e configurações | Esc | — |
| Fechar qualquer menu | Esc ou botão ✕ | B |

**No celular:** analógico na esquerda para andar, arraste o dedo no resto da tela para girar a câmera, botões de ação à
direita (atacar, pular, interagir, esquivar, bloquear, correr) e atalhos no alto (mapa, inventário, pausa, comer, agachar,
tocha e habilidades). As habilidades aprendidas aparecem como botões redondos logo abaixo. Toque nas ferramentas da barra
para trocar. Jogue com o celular na horizontal.

**Fogueiras e tocha:** o fogo não é infinito. Fabrique **lenha** com madeira e ponha na fogueira (E perto dela). A fogueira
de pedra (a do acampamento e as que você monta) guarda até 18 h de fogo e queima devagar; a de madeira é rápida de fazer,
mas guarda só 8 h. Monte fogueiras novas clicando no kit dentro do inventário — onde houver fogo aceso dá para descansar,
salvar e refazer a árvore de habilidades. A maré alta apaga fogueiras montadas perto do mar. A **tocha** (T) ilumina por
cerca de 4 horas do jogo e apaga na água.

**Cavalo:** logo no começo, siga para o curral perto do acampamento: a pequena **Manuella** (neta da Dona Nai) te dá o
**Caju**, seu primeiro cavalo. **E** perto dele monta e desce; **Shift** galopa; **Espaço** salta; **B** assobia e ele vem
correndo. Ele não entra em água funda. Dá para atirar com o arco montado.

**Arco e flechas:** fabrique o **arco** (madeira e fibra) e **flechas** (madeira, pedra e fibra, 6 por vez). Equipe com 7,
segure o botão esquerdo para puxar a corda — a câmera aproxima — e solte para atirar. Quanto mais puxar, mais longe e mais
forte. Flechas cravadas no chão às vezes dá para recolher passando por cima.

**Energia e fôlego:** a **energia** (barra amarela) só gasta correndo — pular, atacar e rolar são livres. Na água funda
nadar também gasta energia; se ela acaba, você afunda. Fique parado para recuperar e boiar de volta. O **fôlego** (barra
azul-clara) só gasta com a cabeça embaixo d'água (uns 20 s); se acabar, você começa a se afogar. Mergulhe segurando **C**
(ou Ctrl) e suba segurando **Espaço**.

**Criaturas:** **lobos** em dupla no bosque (mais ousados à noite, deixam couro), **aranhas** em volta do penhasco
(deixam seda) e **cobras** escondidas no capim. Com 4 couros e 2 sedas dá para costurar o **gibão de couro** (−20% de dano).

**Pesca e escudo:** fabrique a **vara de pesca** (madeira e fibra), equipe com 6 e clique de frente para o mar ou a
lagoa. Quando a boia afundar, clique de novo rápido. Andar recolhe a linha. À noite e na maré alta os peixes mordem
mais depressa. Peixe cru cura pouco; na fogueira acesa (E) dá para **assar** e ele cura bem mais. O **escudo de
madeira** (madeira, fibra e cobre) aparece no braço quando você bloqueia: segura bem mais o golpe e cansa menos.

**Árvore de habilidades (J):** três ramos — Corpo a corpo, À distância e Mágico — com um ponto por nível de sobrevivência.
Os nós mais fundos custam mais e não dá para abrir tudo: escolha um caminho (misturar é permitido). O ramo Mágico usa a
mana (barra azul), a energia dos Fragmentos do céu. Refazer a árvore custa conchas, junto a uma fogueira acesa.

**Minimapa e marcações:** o minimapa no canto superior direito gira com a câmera; o relógio no canto dele mostra o sol
de dia e a lua (com a fase atual) à noite; o mar dentro dele sobe e desce com a maré, com a altura em metros e uma seta
vermelha indicando se está enchendo (▲) ou vazando (▼). No mapa (M), escolha um tipo de marcação e clique/toque para marcar
pontos de interesse, recursos, perigos, bases ou mistérios — eles aparecem no minimapa e na bússola. O nome do
personagem pode ser trocado no painel Personagem (K).

## O que existe no mundo

- **Enseada do Acampamento** — início: barraca, fogueira (descansar, salvar e passar o tempo), lampião, píer e a pescadora Dona Nai.
- **Bosque das Copas** — árvores, frutinhas, capim de fibra, cogumelos que brilham à noite e a flor-lume.
- **Penhasco do Vigia** — rocha em terraços, a árvore rubra (marco visível de toda a ilha), cobre e ferro escuro.
- **Lagoa da Cascata** — água doce sob a pedra, com cachoeira.
- **Ruínas das Marés** — arcos, colunas, o anel de pedra, poças de maré, o altar profundo e a Porta do Sol. Só a maré baixa abre o caminho.
- **Ilhota do Coral** — alcançada pelo banco de areia na maré baixa; santuário dos círculos concêntricos e um baú.
- **Santuário Celeste** (Capítulo II) — a ilha flutuante para onde a Porta do Sol leva: três pilares da lua, a Sentinela de
  Cristal, o Núcleo Celeste e o monólito que revela o que a magia realmente é.

Ciclos: um dia dura 16 minutos reais; duas marés por dia (baixas perto das 5h e das 17h); a lua completa o ciclo em 8 dias.
Na lua cheia e na nova o mar baixa muito mais (maré viva). À noite os caranguejos ficam mais fortes, mas a flor-lume aparece.

## Configurações

Quatro níveis gráficos (Econômico, Equilibrado, Alto, Ultra), escolhidos automaticamente pelo hardware na primeira execução,
além de escala de resolução, resolução dinâmica, contador de FPS, campo de visão, sensibilidade e inversão do mouse,
volumes separados (geral, música, efeitos, ambiente), tela cheia e — para depuração — velocidade do tempo e clima.

## Documentação

- [docs/TECNICO.md](docs/TECNICO.md) — arquitetura, decisões técnicas, como expandir, métricas de desempenho.
- [docs/CREDITOS.md](docs/CREDITOS.md) — origem e licença de cada recurso.
- `screenshots/melhores/` — capturas dos melhores momentos; `screenshots/validacao/` — capturas da validação.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento (porta 5190) com ganchos de teste em `window.__zap` |
| `npm run build` | Checagem de tipos + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção (porta 4190) |
| `npm test` | Testes automatizados (Vitest) |
