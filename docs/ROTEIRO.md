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

## Portão 1 — teste com jogadores (próximo passo)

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
