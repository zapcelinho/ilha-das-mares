# Briefing original do dono (29/11/2026) — copiado sem alterações

> Atenção: a mensagem chegou **cortada no meio da seção 9** (termina em "Caso o jogo seja exclusivamente
> single-player, considere desacelerar temporariamente o tempo durante a"). As seções seguintes (10 em diante)
> não chegaram. Pergunte ao dono se há mais seções antes de dar o redesign por concluído.

# ZAP ADVENTURES — REDESIGN COMPLETO DE UI/UX E HUD

## 1. PAPEL E OBJETIVO

Atue como um diretor de arte sênior, Game UI/UX Designer e desenvolvedor especializado em interfaces de jogos 3D, RPGs de mundo aberto, exploração, aventura e sobrevivência.

Sua missão é analisar a estrutura atual do meu jogo, **Zap Adventures**, e implementar uma reformulação completa da interface gráfica, HUD, menus e experiência do usuário, elevando o acabamento visual ao nível de um jogo comercial profissional.

Utilize como referências de qualidade e experiência:

- The Legend of Zelda: Breath of the Wild.
- The Legend of Zelda: Tears of the Kingdom.
- Genshin Impact.
- Palia.
- Enshrouded.
- Hogwarts Legacy.
- Kena: Bridge of Spirits.

Não copie diretamente nenhuma dessas interfaces. Desenvolva uma identidade visual original para o Zap Adventures.

## 2. REGRAS FUNDAMENTAIS

Antes de implementar qualquer alteração:

- Analise toda a arquitetura atual do projeto.
- Identifique os componentes existentes de interface.
- Identifique todos os sistemas e suas respectivas dependências.
- Entenda como o HUD recebe e atualiza informações do jogo.
- Reaproveite os sistemas funcionais existentes.
- Preserve os personagens, modelos 3D, animações, cenários, mapas, itens, missões e mecânicas.
- Preserve a compatibilidade com os saves existentes.
- Não remova funcionalidades para simplificar a interface.
- Não substitua sistemas funcionais por componentes meramente ilustrativos.
- Não utilize dados fictícios em interfaces funcionais.
- Não utilize emojis como ícones definitivos.
- Não introduza bibliotecas desnecessárias.
- Mantenha a organização e modularização do código.

O objetivo é evoluir o jogo existente, não reconstruí-lo do zero.

Implemente as alterações progressivamente, testando cada sistema antes de avançar para o próximo.

## 3. DIREÇÃO ARTÍSTICA

Crie uma identidade visual chamada internamente de **Adventure Fantasy UI**.

A interface deve transmitir:

- Aventura.
- Descoberta.
- Natureza.
- Mistério.
- Magia.
- Progressão.
- Sensação de liberdade.
- Fantasia aconchegante.
- Qualidade premium.

O mundo possui uma estética cartoon 3D estilizada. A interface precisa complementar essa estética, sem parecer um painel administrativo, dashboard de software, site convencional ou MMORPG antigo.

Evite:

- Excesso de caixas e bordas.
- Painéis excessivamente grandes.
- Gradientes exagerados.
- Efeitos neon.
- Poluição visual.
- Excesso de transparência.
- Elementos genéricos de HTML.
- Barras de rolagem nativas do navegador.
- Botões com aparência de formulários administrativos.
- Textos pequenos demais.
- Uso excessivo de roxo.
- Efeitos futuristas incompatíveis com o universo do jogo.

Utilize formas orgânicas, detalhes ornamentais discretos, sombras suaves, texturas sutis e iconografia própria.

## 4. DESIGN SYSTEM GLOBAL

Crie um sistema visual centralizado e reutilizável para toda a interface.

### Paleta principal

| Aplicação | Cor |
|---|---|
| Fundo profundo | #192B27 |
| Painéis principais | #30443B |
| Painéis secundários | #263733 |
| Dourado ornamental | #E5C78F |
| Dourado ativo | #F4D293 |
| Pergaminho | #F2EBDD |
| Texto secundário | #B4C2B6 |
| Vida | #D96C60 |
| Mana | #79BCE8 |
| Energia | #DFC479 |
| Experiência | #BFA1ED |
| Magia celestial | #79C8DC |
| Sucesso | #79B87A |
| Perigo | #D95650 |

Utilize essas cores como ponto de partida, ajustando contraste e legibilidade quando necessário.

### Tipografia

Utilize duas famílias tipográficas complementares:

- Títulos: fonte serifada elegante, inspirada em fantasia e aventura, como Cinzel.
- Informações e textos: fonte moderna, amigável e legível, como Nunito Sans.

Evite aplicar a fonte ornamental em números pequenos, descrições extensas ou informações críticas durante o combate.

### Componentes reutilizáveis

Crie componentes padronizados para:

- Painéis.
- Botões.
- Abas.
- Tooltips.
- Modais.
- Slots de inventário.
- Cards de itens.
- Barras de progresso.
- Notificações.
- Indicadores de raridade.
- Indicadores de teclas.
- Menus contextuais.
- Caixas de confirmação.
- Separadores ornamentais.
- Scrollbars personalizadas.
- Estados de hover, seleção, bloqueio e desativação.

Centralize cores, fontes, espaçamentos, animações, sombras e demais tokens visuais.

## 5. REDESIGN DO HUD PRINCIPAL

O HUD deve ocupar pouco espaço, permitir uma visão ampla do cenário e apresentar somente informações relevantes.

### 5.1. Status do personagem — canto superior esquerdo

Crie um retrato circular do personagem atual, utilizando seu modelo ou retrato real.

Inclua:

- Nome do personagem.
- Nível integrado ao retrato.
- Barra de vida.
- Barra de mana.
- Barra de energia.
- Indicadores de buffs e debuffs ativos.
- Valores atuais e máximos dos atributos, quando relevante.

A vida deve utilizar vermelho suave, mana azul e energia dourada.

As barras devem possuir animações suaves ao receber dano, recuperar vida, consumir energia ou utilizar magia.

Quando a vida estiver baixa, apresente uma pulsação discreta e um indicador de perigo, sem comprometer a visibilidade do jogo.

Remova a necessidade de um grande painel retangular ao redor dessas informações.

### 5.2. Bússola — centro superior

Crie uma bússola horizontal minimalista e dinâmica.

Inclua:

- N, S, L, O e direções intermediárias.
- Marcadores de missões.
- Cidades e vilarejos.
- Pontos de interesse.
- NPCs relevantes.
- Objetivos personalizados.
- Distância até o objetivo selecionado, quando disponível.

A bússola deve acompanhar corretamente a rotação do personagem ou da câmera, conforme a lógica de navegação existente.

Utilize ícones pequenos, elegantes e facilmente identificáveis.

### 5.3. Minimapa — canto superior direito

Redesenhe o minimapa circular.

Inclua:

- Moldura ornamental dourada discreta.
- Indicador de orientação.
- Posição do jogador.
- Rotação coerente com a configuração escolhida.
- Pontos de interesse.
- NPCs.
- Missões.
- Entradas e saídas de regiões.
- Limites relevantes do terreno.

Abaixo ou ao redor do minimapa, organize as informações ambientais:

- Horário.
- Dia atual.
- Clima.
- Fase lunar.
- Nível da maré.
- Tendência de subida ou descida da maré.
- Nome da região atual.

Utilize ícones específicos para cada informação, evitando excesso de texto.

Ao entrar em uma nova região, apresente uma animação cinematográfica discreta com o nome do local.

### 5.4. Rastreador de missões — lateral direita

Substitua o painel atual por um rastreador de objetivos mais limpo.

Exiba:

- Nome da missão.
- Objetivo atual.
- Subobjetivos.
- Progresso numérico.
- Distância, se aplicável.
- Indicador de objetivo concluído.

Exemplo:

O Segredo Celeste

Aprenda uma nova magia.

Fragmentos encontrados: 3/5

Permita expandir ou recolher informações detalhadas.

Quando uma missão for concluída, apresente uma animação breve de conclusão e remova ou atualize o objetivo conforme o sistema existente.

### 5.5. Barra de atalhos — centro inferior

Crie uma hotbar horizontal com oito slots personalizáveis.

Cada slot deve possuir:

- Ícone real do item.
- Tecla correspondente, de 1 a 8.
- Quantidade disponível.
- Indicador de durabilidade, quando aplicável.
- Indicador de raridade.
- Indicador de recarga.
- Estado selecionado.
- Estado indisponível.

Permita:

- Seleção pelas teclas numéricas.
- Seleção pelo scroll do mouse, quando compatível com os controles existentes.
- Organização dos itens pelo inventário.
- Arrastar e soltar itens.
- Atalhos para ferramentas, armas, consumíveis e magias.

O slot selecionado deve possuir uma borda dourada, leve ampliação e destaque luminoso discreto.

Exiba temporariamente o nome do item ao equipá-lo.

Preserve a roda radial como método alternativo de seleção.

### 5.6. Barra de experiência

Posicione uma barra fina de experiência abaixo da hotbar.

Inclua:

- Nível atual.
- Experiência atual.
- Experiência necessária.
- Animação suave de preenchimento.
- Feedback visual ao receber XP.

Ao subir de nível, apresente uma animação especial com partículas, detalhes dourados e som apropriado.

### 5.7. HUD contextual

Implemente elementos que aparecem somente quando necessários:

- Interagir.
- Conversar.
- Coletar.
- Abrir.
- Pescar.
- Fabricar.
- Examinar.
- Dormir.
- Equipar.

Os comandos devem aparecer próximos ao objeto interativo ou ao centro inferior da tela.

Utilize pequenos indicadores visuais das teclas correspondentes.

### 5.8. HUD adaptativo

Crie um sistema que altere a visibilidade do HUD conforme o contexto:

- Exploração.
- Combate.
- Diálogo.
- Pesca.
- Construção.
- Fabricação.
- Cinemáticas.
- Inatividade.

Informações não essenciais devem desaparecer suavemente quando não utilizadas.

Inclua configurações para HUD completo, HUD dinâmico e HUD minimalista.

## 6. INVENTÁRIO COMPLETAMENTE REDESENHADO

Transforme o inventário atual em uma interface de RPG profissional, ampla, organizada e visualmente agradável.

Separe o inventário da fabricação para evitar excesso de informações em uma única tela.

O inventário deve possuir três áreas principais.

### Coluna esquerda — personagem e equipamentos

Apresente o modelo 3D real do personagem com iluminação própria, independente da iluminação do cenário.

Permita girar e aproximar o personagem, caso tecnicamente viável.

Organize os slots de equipamentos ao redor do personagem:

- Cabeça.
- Tronco.
- Mãos.
- Pernas.
- Pés.
- Mochila.
- Arma principal.
- Arma secundária.
- Escudo.
- Amuleto.
- Acessórios.

Implemente somente os tipos de equipamentos compatíveis com o sistema existente. Novos slots devem ser tratados como extensão funcional planejada, nunca como elementos falsos.

### Coluna central — mochila

Crie uma grade de slots quadrados, com tamanho consistente e ícones grandes.

Cada slot deve possuir:

- Ícone real do item.
- Quantidade.
- Raridade.
- Durabilidade.
- Estado equipado.
- Estado selecionado.
- Indicador de item recém-adquirido.

Slots vazios devem possuir uma aparência discreta.

Não exiba permanentemente o nome de todos os itens dentro da grade. Utilize tooltips e o painel de detalhes.

Adicione categorias:

- Todos.
- Armas.
- Ferramentas.
- Equipamentos.
- Consumíveis.
- Recursos.
- Materiais mágicos.
- Itens de missão.

Adicione busca, ordenação e filtros.

Permita organizar por nome, quantidade, categoria, raridade e aquisição recente.

### Coluna direita — detalhes do item

Ao selecionar um item, exiba:

- Ícone ampliado ou modelo 3D.
- Nome.
- Categoria.
- Raridade.
- Descrição.
- Atributos.
- Durabilidade.
- Quantidade.
- Peso, caso exista esse sistema.
- Valor comercial, caso exista.
- Requisitos de utilização.
- Ações disponíveis.

Exemplos de ações:

- Equipar.
- Desequipar.
- Consumir.
- Mover.
- Dividir pilha.
- Descartar.
- Adicionar à hotbar.

Quando o item for um equipamento, permita comparar seus atributos com o equipamento atualmente utilizado.

### Interações

Implemente:

- Drag and drop.
- Menu de contexto.
- Tooltips inteligentes.
- Divisão de pilhas.
- Organização automática.
- Movimentação entre slots.
- Associação aos atalhos.
- Confirmação antes de descartar itens importantes.

Preserve todas as regras e limitações existentes no inventário.

## 7. SISTEMA VISUAL DE RARIDADES

Padronize a identificação dos itens:

| Raridade | Cor |
|---|---|
| Comum | #929292 |
| Incomum | #4CA968 |
| Raro | #438CDA |
| Épico | #9D65D5 |
| Lendário | #E5B243 |
| Mítico | #DC5757 |

A raridade deve afetar discretamente:

- Borda do slot.
- Nome do item.
- Tooltip.
- Notificação de aquisição.
- Efeito luminoso para itens especiais.

Utilize também texto ou símbolos para que a raridade não dependa exclusivamente da percepção de cores.

## 8. TELA DE FABRICAÇÃO — CRAFTING

Crie uma tela independente de fabricação.

Organize a interface em três áreas.

### Esquerda: categorias

- Ferramentas.
- Armas.
- Armaduras.
- Consumíveis.
- Construção.
- Equipamentos.
- Magia.
- Outros.

### Centro: receitas

Apresente as receitas desbloqueadas em uma grade ou lista visual.

Exiba claramente:

- Receitas disponíveis.
- Receitas bloqueadas.
- Receitas que podem ser fabricadas.
- Receitas sem materiais suficientes.
- Receitas recém-descobertas.

### Direita: detalhes da receita

Inclua:

- Modelo ou ícone ampliado do item.
- Nome.
- Descrição.
- Resultado da fabricação.
- Quantidade produzida.
- Materiais necessários.
- Quantidade possuída.
- Quantidade exigida.
- Estação necessária.
- Requisitos de nível.
- Tempo de fabricação, quando aplicável.
- Botão de fabricação.

Permita selecionar a quantidade a fabricar quando a mecânica suportar isso.

Materiais suficientes devem ser identificados positivamente; materiais ausentes devem possuir indicadores claros.

Ao fabricar um item, apresente animações, partículas e feedback sonoro discretos.

## 9. RODA RADIAL DE EQUIPAMENTOS

Preserve e evolua a roda radial existente.

Crie uma interface circular elegante, com segmentos bem definidos e acabamento inspirado em instrumentos de aventura.

Características:

- Oito segmentos ou quantidade dinâmica conforme o sistema.
- Ícones reais dos itens.
- Ampliação do segmento selecionado.
- Destaque dourado.
- Transição suave.
- Quantidade de consumíveis.
- Indicadores de durabilidade.
- Indicadores de recarga.
- Itens indisponíveis visualmente desativados.

No centro da roda, exiba:

- Ícone ampliado do item selecionado.
- Nome.
- Categoria.
- Durabilidade ou quantidade.
- Estado equipado.

Na parte inferior, informe o comando para confirmar ou cancelar.

Ao manter pressionada a tecla correspondente, abra a roda. Ao soltar, equipe o item selecionado, respeitando os controles existentes.

Caso o jogo seja exclusivamente single-player, considere desacelerar temporariamente o tempo durante a

*(mensagem cortada aqui)*
