# Histórico de versões

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e numeração [SemVer](https://semver.org/lang/pt-BR/):
`MAIOR.MENOR.CORREÇÃO`. Enquanto o jogo estiver em protótipo, a versão fica em `0.x`.

## [Não lançado] — Roda de itens, rosto ao vivo, explorador novo e correções

### Adicionado
- **Modo Deus (para testar):** botão no menu de pausa (Esc). Ligado, o Lucca não perde vida, tem energia e mana
  sem fim, não se afoga e as magias não têm espera; clicar no mapa teleporta (ou marca, à escolha). O painel também
  dá todos os itens, revela o mapa inteiro, sobe 5 níveis, cura, muda a hora do dia, liga uma corrida três vezes mais
  rápida e teleporta para cada lugar da ilha e do continente. Um aviso "Modo Deus" fica na tela enquanto estiver ligado.

- **Mundo conhecido, desenhado à mão:** o continente ao norte da ilha agora tem um desenho fixo, como um mapa de
  livro de fantasia: Campos do Istmo na chegada, o **Lago Espelho** no meio e o **Rio da Maré** descendo até o mar a
  oeste (a água sobe e desce com a maré), o Bosque do Rio, a Floresta Antiga a leste, a Pradaria Dourada, o Deserto das
  Miragens a nordeste, o vulcão **Monte Brasa** a oeste (rocha escura e cratera; lava e fumaça vêm depois), a Serra do
  Trovão e, atrás dela, as Terras do Gelo Eterno. Cada lugar mostra o nome ao chegar. Além do continente, o mundo
  continua infinito e sorteado.
- **Mapa ilustrado:** o mapa grande (M) ganhou desenhos a tinta de árvores, pinheiros, montanhas com neve, dunas,
  cactos, o vulcão fumegando e um navio no mar; cores de cada bioma; nomes caligráficos dos lugares visitados (sem
  se sobrepor) e o **Mar das Marés**. O que você ainda não explorou fica **coberto de nuvens**, que somem conforme
  você anda (salvo no jogo; saves antigos começam com a ilha e o lugar onde você está).
- **Biomas de verdade (mundo novo, fase 2):** **pinheiros** (com neve no gelo e nos picos, verdes na floresta),
  **cactos** com flores que dão o **figo de cacto** (recupera vida) e **arbustos secos** que dão lenha; pedras sem musgo
  no deserto e no gelo; praias de seixos sem palmeiras no frio. **Neve caindo** no gelo e nos picos (com chuva vira
  nevasca) e **ar quente** no deserto (névoa dourada e areia voando; com chuva vira vento de areia). **Passos na neve**
  fazem barulho de neve e levantam pó branco.
- **Continentes (mundo novo, fase 1):** a ilha do acampamento agora é a ponta de uma **península**: ao norte, o
  Istmo do Norte leva por terra até um continente enorme. Em volta da ilha o mar continua aberto, com as ilhas
  pequenas (agora mais perto dos litorais e raras no mar aberto); a partir de uns 2 km existem **outros continentes**.
  Os continentes têm **biomas misturados, como no Minecraft**: campos, florestas densas, desertos de dunas, terras de
  gelo cobertas de neve e cordilheiras com picos nevados, cada um com cores, relevo e vegetação próprios, e um nome
  que aparece quando você chega. Perto do começo o clima é ameno; os biomas extremos ficam mais longe. As montanhas
  pintadas que enfeitavam o horizonte (e não existiam de verdade) saíram: tudo o que se vê agora dá para visitar.
- **O Caju não fica mais preso no mar:** deixado sozinho, ele nunca fica onde a maré alcança. Se você descer dele
  numa areia que a maré alta vai cobrir, ele sobe sozinho uns passos para chão seco; se a maré pegá-lo (ou um save
  antigo o deixou na água), ele **nada** até a terra seca mais próxima, com a cabeça para fora d'água. Ao ouvir o
  assobio (B) ele também atravessa a água nadando em vez de desistir.
- **Bancadas de fabricação:** fabricar agora é numa bancada. Há uma no acampamento, ao lado da fogueira (aperte E
  nela), onde saem as primeiras ferramentas. Lá você também fabrica a **bancada portátil** (8 madeiras, 2 pedras,
  4 fibras): clique nela na bolsa para montá-la à sua frente, fabrique ali mesmo e depois toque em "Guardar na
  mochila" para levar com você e montar de novo onde quiser (até 3 montadas ao mesmo tempo). A fabricação ganhou
  uma aba própria; longe de uma bancada ela mostra as receitas e o que falta, mas não fabrica.
- **Roda de itens do seu jeito:** a roda (segure F) tem 8 espaços que você escolhe no inventário (Tab → Roda de
  itens): ferramentas, armas e o que cura. Espaços sem nada ficam vazios. Soltar o F com o mouse no meio da roda
  cancela. O toque rápido em F usa a primeira cura da roda. Saves antigos mantêm as ferramentas que já tinham e as
  duas curas.
- **Avisos de interação discretos:** "E Descer do Caju", "E Fogueira…" e os outros avisos não têm mais fundo nem
  ficam em cima do Lucca: aparecem ao lado dele, à direita, só com a tecla e um texto claro com sombra suave, um pouco
  transparente. Textos longos quebram em duas linhas em vez de sair da tela.
- **Mapa de explorador (M):** o mapa grande agora é uma carta antiga em pergaminho: papel envelhecido e manchado com
  bordas rasgadas e queimadas, mar verde-água com ondinhas desenhadas, terra em aquarela com o contorno da costa a
  tinta, linhas de rumo, rosa dos ventos com o norte em vermelho e uma escala gravada. Nomes de lugares escritos a
  tinta. O minimapa continua com as cores do jogo, para ler rápido durante a ação.
- **O personagem principal se chama Lucca:** é o nome padrão no HUD e na ficha (quem nunca trocou o nome e ainda
  aparecia como "Zap" passa a ver "Lucca"; nomes escolhidos pelo jogador continuam iguais).
- **Árvore de habilidades em constelação (J):** as habilidades agora são estrelas num céu noturno, com o explorador
  no centro e os três ramos saindo dele (Mágico para cima, Corpo a corpo à esquerda, À distância à direita). Estrelas
  aprendidas acendem na cor do ramo e o caminho entre elas brilha; a próxima que dá para aprender pulsa. Um cartão
  mostra os detalhes (habilidade ativa e tecla, custo, o que falta). Arraste para mover, roda do mouse ou pinça para
  aproximar, setas (ou WASD) para pular de estrela em estrela e **E** para aprender.
- **Retrato sempre iluminado e personagem que gira:** o rosto no canto da tela e o corpo nas fichas agora vêm de um
  "estúdio" com luz própria. Não escurecem mais à noite, em cavernas ou embaixo d'água, e o personagem fica respirando.
  Na aba **Personagem** (K) e no inventário dá para arrastar o explorador para girá-lo 360°.
- **Interface nova com a cara do jogo:** menus, HUD e janelas agora usam as mesmas cores e a mesma luz do mundo:
  placas arredondadas em areia, pedra lilás e roxo do entardecer, detalhes em turquesa e no cristal dos fragmentos,
  luz dourada vindo de cima e sombras lilás. Títulos e botões na fonte Lilita One (grossa e arredondada como o logo) e
  textos na Nunito (as duas vêm junto com o jogo). Botões, abas, itens, receitas, diálogo, roda de itens, minimapa,
  bússola, tela de desmaio, modo foto e controles de toque foram redesenhados. Os emojis que sobravam na interface
  viraram ícones desenhados para o jogo.
- **Caverna do Dragão:** a oeste do bosque, no fim de uma trilha nova, há um morro de pedra com uma caverna escura.
  Lá dentro um dragão dorme sobre um monte de ouro. Chegue perto e ele acorda rugindo: morde de perto e **cospe fogo**
  (ele puxa o ar e a garganta brilha antes; saia de lado, role ou bloqueie — com escudo queima bem menos). Depois da
  baforada ele fica ofegante: é a hora de atacar. Se você sair da caverna ele volta a dormir. Vencê-lo dá muita
  experiência e 3 **escamas de dragão**. Leve uma tocha: lá dentro é escuro.
- **Manuella nova:** a irmã mais velha, no curral, agora é o modelo 3D feito no Meshy, um pouco mais alta que o explorador (cabelo cacheado com faixa, colete roxo,
  bermuda cargo e botas). Ela continua acenando quando você chega e virando para conversar.
- **Explorador novo:** o personagem do jogador agora é o modelo 3D feito no Meshy (igual à capa: cabelo espetado,
  túnica com listras, bolsa de couro, bermuda verde e sandálias), com textura pintada. Ele usa as mesmas animações de
  antes (andar, correr, pular, nadar, golpes, rolar, mirar com o arco, montar), também no rosto da ficha e no inventário.
  Se o arquivo não carregar, o personagem antigo feito por código aparece no lugar.
- **Novo explorador (de mochila):** o jogador agora é o explorador de cabelo cacheado, camisa polo, bermuda cargo,
  botas e mochila nas costas, feito no Meshy. Andar e correr usam as animações dele; parado, nadar e as ações usam as
  do jogo. A mochila fica firme nas costas mesmo com os braços para cima.
- **Explorador com esqueleto:** andar, correr, ficar parado e nadar agora usam as animações feitas no Meshy (muito
  mais naturais). Golpes, mira, bloqueio, rolamento, pulo, montaria e assobio continuam com as animações do jogo,
  misturadas por cima: dá para correr e golpear ao mesmo tempo. As ferramentas ficam presas nas mãos de verdade.
- **Assobio para chamar o cavalo:** ao apertar B o personagem leva os dedos à boca e assobia ("fiu-fiuuu").
- **Roda de itens (segure F):** ferramentas e armas em volta de uma roda e duas **curas** embaixo; o mouse (ou o
  analógico direito) aponta, soltar o F escolhe. O mundo fica em câmera lenta enquanto a roda está aberta. Um toque
  rápido em F usa a cura 1. No celular, tocar no indicador de baixo abre a roda; no controle, segure RB.
- **Rosto ao vivo na ficha:** o círculo do canto superior esquerdo mostra o rosto do personagem em tempo real, com a
  luz do jogo. Ao levar dano ele pisca vermelho e treme, e as bordas da tela piscam vermelho (mais forte em golpes maiores).
- **Inventário com o personagem (Tab):** à esquerda o personagem em 3D ao vivo, girando devagar, com o que está
  equipado (na mão, escudo, roupa, amuleto, tocha, flechas e as duas curas); nos alimentos da bolsa, os botões 1 e 2
  escolhem as curas da roda. As curas escolhidas ficam salvas.

### Alterado
- **Conversas no teclado:** com os personagens (e na fogueira) o mouse continua preso e a seta não aparece. **E**
  continua a conversa e fecha no fim; quando há respostas, **W/S** (ou os números 1–9) escolhem e **E** confirma.
- **O jogo nunca pausa:** como num jogo online, o mundo continua com o menu (Esc), o inventário ou o mapa abertos — o
  relógio, as marés e os monstros também. O menu "Pausa" agora se chama "Menu". Com o jogo minimizado, o tempo da ilha
  também passa: ao voltar, o relógio avança o tempo que você ficou fora.
- **Menus reorganizados:** o Tab mostra só Inventário, Personagem e Habilidades. O mapa abre com M ou clicando no
  minimapa. Configurações e Controles saíram das abas e viraram botões no menu do Esc; cada um abre numa janela própria
  (Esc ou "← Voltar" volta ao menu).
- **Nome dos coletáveis:** só o nome do item, em letras douradas maiúsculas (saiu a palavra "coletável" e a caixa escura).
- A barra de quadrados 1–7 embaixo saiu; no lugar, um indicador com a ferramenta na mão e as duas curas.
  As teclas 1–7 continuam funcionando como atalho.

### Corrigido
- Os nomes das regiões da ilha no mapa grande não se sobrepõem mais quando o mapa está afastado.
- A conversa não recomeça mais sozinha ao fechar com E (o mesmo aperto abria a conversa de novo).
- **Degraus que não subiam e "brilhos":** entre dois blocos encostados (como a escadinha da Porta do Sol) havia uma
  fresta onde o pé caía para o chão de baixo; na água, o personagem virava "nadando", era empurrado para trás e cada
  tentativa soltava respingos brancos. Agora o pé conta como em cima do bloco até a borda, os passos (e respingos) só
  contam quando o personagem realmente anda, e os respingos ficaram menores e azulados.
- **Lume com "sombra quadrada":** o brilho da magia era um quadrado que cortava em linha reta onde encostava no chão,
  nas paredes ou na cabeça; agora ele é desenhado um pouco à frente e fica sempre redondo.

## [0.4.1] — 2026-11-28 — Arco novo e mapa com zoom

### Adicionado
- **Mapa com zoom e arrastar:** roda do mouse (ou pinça no celular) aproxima e afasta no ponto do cursor, arrastar move
  o mapa, e botões laterais para aproximar, afastar, centralizar em você e ver o mapa inteiro. De perto o terreno é
  redesenhado com mais detalhe, e uma régua mostra a escala (10 m, 100 m, 1 km…).
- **Rastro nas flechas:** uma faixa clara e fina segue a flecha no ar e some quando ela crava ou acerta.

### Alterado
- **Arco:** segure o **botão direito** para mirar (a corda vai sendo puxada) e clique com o **esquerdo** para atirar;
  enquanto continuar mirando, a próxima flecha já é encaixada. No celular: segure o escudo e toque na espada; no
  controle: LB mira, X atira.
- **Segurar o arco cansa:** mirar gasta energia (mais com a corda toda puxada, cerca de 8 s ao máximo) e a energia não
  volta enquanto mira; sem energia o arco abaixa e só sobe de novo depois de recuperar um pouco.
- Escada do píer sem corrimão; removidos a escada de madeira do fim do píer e o bote da Dona Nai, que não tinha uso
  (modelos `Dock_Stairs` e `Boat` saíram do jogo). O veleiro ancorado continua.

## [0.4.0] — 2026-11-28 — "Mundo sem fim" (parte 1)

O mapa acabava rápido (primeiro teste com jogador). Agora o mar continua para todos os lados, cheio de ilhas.
Esta é a primeira parte da v0.4: o "motor" do mundo infinito. O barco e biomas mais ricos vêm nos próximos PRs.

### Adicionado
- **Arquipélago sem fim** em volta da ilha inicial: uma ilha a cada ~340 m, sempre a mesma no mesmo lugar, em quatro
  tipos — **praia** (baixa, às vezes um atol com lagoa no meio), **bosque** (colinas verdes e muita madeira),
  **rochosa** (penhascos lilás em degraus, com cobre) e **dunas** (areia dourada e capim seco).
- Cada ilha tem nome próprio (ex.: "Ilha da Lua Cheia", "Rochedo das Águias") que aparece na tela ao chegar e conta
  como região descoberta (+ experiência de exploração).
- **Bancos de areia** ligam algumas ilhas vizinhas e um deles sai da ilha inicial: aparecem na maré baixa.
- Árvores, palmeiras, rochas, capim, arbustos, conchas, madeira de praia e cobre nascem nas ilhas novas quando você
  se aproxima, e dá para coletar tudo como na ilha inicial.
- O mapa cresce conforme você descobre ilhas e mostra o nome delas; o minimapa desenha o entorno de onde você estiver.

### Alterado
- O terreno virou **blocos gerados sob demanda**: detalhados perto do jogador, simplificados até onde a névoa alcança,
  montados aos poucos a cada quadro para não travar. A ilha inicial ficou idêntica.
- A água e a grama usam janelas de textura que acompanham o jogador.
- O limite do mundo (a correnteza) passou de 300 m para 12 km do acampamento.
- O cenário distante (vulcão e silhuetas no horizonte) acompanha a câmera.

## [0.3.1] — 2026-11-28 — Ajustes de interface e mundo

Pedidos do dono depois de jogar a v0.3.

### Adicionado
- **Ficha do inimigo:** quando um monstro vê o jogador e entra em combate, aparece ao lado da ficha do personagem um
  cartão com o nome e a vida dele (chefes ganham selo dourado "Chefe"). Substitui a barra de chefe no topo da tela.
- **Coletáveis em destaque:** os itens que dá para coletar mais perto ganham um leve contorno claro, e o mais próximo
  mostra o nome com a etiqueta "coletável".
- **Dona Nai, Manuella e o Caju no mapa e no minimapa**, com ícones desenhados (pessoa e ferradura); pinos e nomes que
  ficariam um em cima do outro se afastam sozinhos.
- **Escada do píer até a areia**, com corrimão: dá para subir no píer pela praia.

### Alterado
- **Visual novo da interface:** fichas com retrato (inicial do nome e nível), placas escuras com borda dourada, barras
  com trilho fundo, brilho, marcações a cada 10% e "rastro" claro quando a vida cai; mesmo acabamento na missão, avisos,
  barra de ferramentas, minimapa, diálogos e painéis (abas, inventário em grade com espaços vazios, receitas, botões).

### Corrigido
- Tirada a manta coral da sela do cavalo: na animação ela aparecia como um quadrado vermelho atravessado.

## [0.3.0] — 2026-11-28 — "Ação e montaria"

Resultado do primeiro teste com jogador: explorar, coletar e fabricar estão divertidos; faltava ação, arma à distância,
monstros, montaria e um nado de verdade.

### Adicionado
- **Manuella** e o **Caju**: a neta da Dona Nai dá o primeiro cavalo logo no início (nova missão "Um amigo de quatro
  patas"). Montar/descer (E), galopar (Shift), saltar (Espaço), chamar com assobio (B), sela com manta coral, curral.
- **Arco e flechas**: puxar segurando o botão, soltar para atirar; força e alcance pela puxada; câmera aproxima ao mirar;
  flechas cravam no chão e às vezes podem ser recolhidas; dá para atirar montado.
- **Monstros novos** com animação: lobos em dupla no bosque (mais ousados à noite), aranhas do penhasco e cobras do capim.
- Itens **couro**, **seda** e **gibão de couro** (−20% de dano).
- **Nado com fôlego**: mergulhar (C/Ctrl) e subir (Espaço); fôlego só gasta com a cabeça submersa; sem energia o
  personagem afunda, parado recupera e boia; sem fôlego, se afoga. Vista submersa com névoa turquesa e superfície por baixo.
- Barra de fôlego no HUD; aviso quando a energia acaba na água.

### Alterado
- **Energia** (antes chamada de "fôlego") só gasta correndo e nadando: pular, atacar e rolar são livres; corrida gasta menos.
- O salvamento guarda a missão pelo nome (saves antigos são convertidos sozinhos) e a posição do cavalo.
- Créditos com os novos modelos Quaternius (CC0).

## Base de produção (2026-11-28)

### Adicionado
- `CLAUDE.md` com o contexto do projeto para continuar de qualquer conta.
- Verificação automática no GitHub (tipos, testes e build) em todo envio e pull request.
- Roteiro de produção em `docs/ROTEIRO.md`.

### Alterado
- A publicação no GitHub Pages só acontece se os testes passarem.

## [0.2.0] — 2026-11-28

### Adicionado
- **Capítulo II:** Santuário Celeste além da Porta do Sol, pilares da lua, Sentinela de Cristal e Núcleo Celeste.
- Árvore de habilidades (corpo a corpo, à distância, mágico), magias com mana, golpe giratório e arremesso.
- Fogueiras com lenha (pedra e madeira), tocha, pesca com vara, peixe assado e escudo de madeira.
- Controles de toque para celular, capa, minimapa com relógio de dia/noite e marcações no mapa.
- Relógio mostra nível do mar em metros e se a maré está enchendo ou vazando.
- Modelos 3D Quaternius (CC0): ferramentas, baú, praia, acampamento, barcos e vida marinha (golfinhos, arraia, tubarão, baleia).
- Ícones dos itens renderizados em 3D com Three.js (sem emojis); câmera por cima do ombro.
- Nuvens em cúmulos com sombreamento próprio, copas de árvore com três formatos e galhos.

### Alterado
- Personagem mais fiel à capa, passo com flexão de joelhos, agachar em alternância.
- Resolução limitada em telas com escala do Windows; resolução dinâmica estável; qualidade baixa sozinha quando necessário.

## [0.1.0] — 2026-11-27

### Adicionado
- Primeira versão pública: ilha com seis regiões, ciclo de dia e noite, fases da lua e marés que revelam as ruínas.
- Explorador em terceira pessoa, coleta, fabricação, combate com esquiva/bloqueio/aparar, caranguejos e o Guardião de Pedra.
- Missão do Capítulo I até a abertura da Porta do Sol, Dona Nai, salvamento, configurações e áudio procedural.
