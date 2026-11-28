# Histórico de versões

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e numeração [SemVer](https://semver.org/lang/pt-BR/):
`MAIOR.MENOR.CORREÇÃO`. Enquanto o jogo estiver em protótipo, a versão fica em `0.x`.

## [Não lançado] — v0.3 "Ação e montaria"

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
