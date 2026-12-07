# Auditoria de UX/UI do portal público

**Data:** 04/12/2026 · **Alvo:** `apps/portal` (Next 16) em produção
**Amostra:** `apitofutportal-production.up.railway.app/adm-2026`
**Status:** diagnóstico. **Nenhum código foi alterado.**

---

## 1. Por que esta auditoria existe

A auditoria de dezembro cobriu o **painel do organizador** em três fases
(commits `a7d8445`, `c92dcbd`, `de94e5e`). O portal recebeu **um arquivo**,
na fase 1: 28 linhas em `apps/portal/app/globals.css`, que deram 44 px de
altura às abas, `scroll-snap` e a sombra de rolagem que avisa haver aba
escondida à direita.

As fases 2 e 3 foram **inteiramente painel**. `Confronto`, `ListaOuTabela`,
`Vazio`, `Esqueleto`, `BarraDeAcao`, o anel de foco global e o
`prefers-reduced-motion` vivem em `apps/painel/src/componentes/` e em
`apps/painel/src/index.css`. O portal é outra aplicação, com CSS próprio, e
**não herdou nada disso**.

Este documento mede o portal com o mesmo método: números obtidos do site
rodando, não estimativas.

---

## 2. Como medi

- Navegador real, em produção, nas larguras **320 / 360 / 375 / 414 / 440 /
  768 / 1024 px**. As quatro primeiras cobrem o parque de celulares em pé;
  375 é o iPhone SE/13 mini, 360 é a maioria dos Android.
- Alvo de toque: altura do elemento clicável, **descontando** o caso em que
  ele vive dentro de um `<label>` grande — foi o falso positivo que a
  auditoria do painel registrou e que eu não queria repetir.
- Contraste: razão WCAG calculada a partir das cores computadas, com o
  limite certo para cada tamanho (4,5:1 normal · 3:1 texto grande).
- Recorte: `scrollWidth` contra `clientWidth`, separando **o que rola**
  (recuperável pelo dedo) **do que é cortado** por `overflow:hidden`
  (perdido para sempre).

### O que NÃO foi medido, e por quê

| tela | motivo |
|---|---|
| `/c/{competicao}/{atleta}` — carteirinha | sem atleta publicado nesta competição |
| `/e/{slug}` — página do evento | nenhum evento publicado em produção |
| `/i/{codigo}` — ingresso do comprador | exige compra real |
| `/p/{pedidoId}` — acompanhamento do pedido | idem |

São quatro telas do módulo de dinheiro. Elas usam o mesmo `globals.css`,
então **os achados globais (foco, contraste da faixa, movimento) valem para
elas por construção** — mas o layout específico de cada uma não foi
verificado. Se a fase for aprovada, o primeiro passo é semear um evento de
teste em produção ou subir o portal local com dados.

---

## 3. Achados, por gravidade

### 🔴 A1 · A classificação perde colunas no celular, sem rolagem e sem aviso

O mais sério, e o único que **esconde dado em vez de incomodar**.

`.cartao` tem `overflow-x: hidden`. A tabela de classificação é mais larga
que o cartão, e as colunas que sobram **não rolam: somem**. Não há barra, não
há sombra, não há sinal de que existe mais coisa à direita.

| largura | colunas perdidas |
|---|---|
| 768 px | nenhuma |
| 440 px | nenhuma (5 px de folga) |
| **414 px** | **SG** |
| **375 px** | **GC, SG** |
| **360 px** | **GC, SG** |

O corte começa por volta de **445 px** — ou seja, **todo celular em pé**.

Por que importa mais do que parece: **SG (saldo de gols) é critério de
desempate**. A tabela mostra a ordem das equipes e esconde o número que
explica a ordem. O visitante que quer conferir por que o 2º está à frente do
3º não tem como — e nem sabe que falta informação.

E este caso é o **melhor** possível: a competição medida tem 10 colunas. O
número é configurável (RF005) e vai a 14 com cartões, aproveitamento e coluna
extra. Quanto mais a liga configura, mais ela perde.

> É exatamente o problema que o `ListaOuTabela` resolveu no painel na fase 3.
> O portal não tem equivalente.

---

### 🔴 A2 · Metade da paleta de cores reprova no contraste da faixa

A faixa do topo é `linear-gradient(120deg, var(--cor), …)` com texto branco
fixo, e `--cor` é a **cor que o organizador escolheu no assistente**. Não há
nenhuma salvaguarda: o portal pinta branco sobre a cor que vier.

Contraste do branco sobre cada cor da paleta oferecida (`CORES`, em
`apps/painel/src/lib/dominio.ts`):

| cor | | razão | subtítulo 14 px (4,5:1) | título 26 px (3:1) |
|---|---|---|---|---|
| `#16A34A` | verde — **o padrão** | 3,30 | ❌ | ✅ |
| `#2563EB` | azul | 5,17 | ✅ | ✅ |
| `#DC2626` | vermelho | 4,83 | ✅ | ✅ |
| `#7C3AED` | roxo | 5,70 | ✅ | ✅ |
| `#EA580C` | laranja | 3,56 | ❌ | ✅ |
| `#0891B2` | ciano | 3,68 | ❌ | ✅ |
| `#DB2777` | rosa | 4,60 | ✅ | ✅ |
| `#CA8A04` | âmbar | **2,94** | ❌ | ❌ |
| `#0F172A` | quase preto | 17,85 | ✅ | ✅ |
| `#059669` | esmeralda | 3,77 | ❌ | ✅ |

**5 das 10 reprovam** para "Contagem / MG · 05/12/2026 → 05/12/2026" (14 px).
A âmbar reprova até para o nome da competição em 26 px negrito — e é
justamente a cor do portal que motivou esta auditoria.

A cor **padrão do assistente é o verde**, que está entre as reprovadas. Ou
seja: o organizador que não escolhe nada já nasce fora da norma.

---

### 🟠 B1 · Nenhum anel de foco em link ou botão

`globals.css` tem foco só para `input`, `select` e `textarea` (linha 153).
`a` e `button` — as abas, os filtros de estatística, os links de jogo — não
têm indicador nenhum.

É o mesmo defeito que a fase 3 corrigiu no painel com uma regra global de
`:focus-visible`. O portal é a superfície **pública**: é onde mais aparece
quem navega por teclado ou leitor de tela.

---

### 🟠 B2 · `prefers-reduced-motion` não é respeitado, e há animação infinita

Zero ocorrências de `prefers-reduced-motion` em 502 linhas de CSS. E existem
**duas** animações `pulsa 1.4s infinite` — a etiqueta "ao vivo" e o placar ao
vivo. Pulsação infinita é o caso de manual da regra: quem marcou "reduzir
movimento" no sistema pediu para não ver isso.

---

### 🟠 B3 · O portal tem UMA media query

Uma, em 502 linhas: `@media (max-width: 560px)` para `.grade2`. Todo o resto
se vira com `flex-wrap`, `minmax` e sorte. É a causa-raiz de A1 e de C3: não
existe um ponto no código onde o layout decida ser diferente no celular.

Comparação honesta: o painel resolveu isso com componentes que mudam de
**forma** abaixo de 640 px, não com ajuste de medidas.

---

### 🟡 C1 · Alvos de toque abaixo de 44 px

| tela | quais | altura |
|---|---|---|
| Estatísticas | Artilharia · Assistências · Goleiros · Disciplina | 36 px |
| Ajuda | os 4 atalhos de busca sugerida | 28 px |
| Área da equipe | "Começar inscrição", "Acessar minha equipe" | 42 px |
| Detalhe do jogo | o link "← voltar para a competição" | 15 px |

As abas principais estão corretas (44 px, da fase 1). As **sub**abas de
estatística ficaram de fora — e são justamente os quatro botões mais tocados
da aba mais tocada depois da tabela.

Os 15 px do link de voltar no detalhe do jogo são o pior número da auditoria.

---

### 🟡 C2 · Contraste do horário do jogo

`.placar.pendente` é `#64748b` sobre `#e2e8f0` → **3,86:1**, abaixo dos 4,5
exigidos. É a pílula que mostra o horário de início — provavelmente o dado
mais lido da tabela. O rótulo "1ª rodada" (11 px, `#64748b` sobre branco) dá
4,34:1, também abaixo.

---

### 🟡 C3 · Abaixo de ~340 px a linha do jogo é cortada

A 320 px o `.cartao` da tabela tem 286 px úteis para uma linha de 300 px: **14
px somem à direita**, na ponta do nome do visitante. Com os nomes curtos desta
competição ("BRASIL", "HOLANDA") o prejuízo é cosmético; com "ATLÉTICO
MINEIRO" ou "SOCIEDADE ESPORTIVA PALMEIRAS" o nome fica ilegível.

A faixa de 320 px é pequena hoje, mas é onde ficam os aparelhos mais baratos
— e futebol de base não é um público de iPhone Pro.

---

### 🟡 C4 · A faixa de abas é a navegação principal e não é `<nav>`

`<div className="barra-abas">` com `<Link className="aba ativa">`. Sem `<nav>`,
sem `aria-label`, sem `aria-current`. Um leitor de tela não anuncia que aquilo
é a navegação nem qual aba está aberta.

**As subabas de estatística fazem certo** (`<nav aria-label="Estatísticas">`
com `aria-current="page"`, linha 398). A inconsistência é dentro da mesma
tela: o padrão existe no arquivo e não foi aplicado à navegação maior.

---

### 🟡 C5 · Estados vazios dizem o quê, raramente o porquê, nunca o próximo passo

O portal tem **14** estados vazios. Pela régua que o painel adotou na fase 2
(dizer **o que não há**, **por quê** e **qual o próximo passo**):

| estado | diz o quê | diz por quê | próximo passo |
|---|---|---|---|
| "Nenhuma partida ao vivo agora. Quando uma começar…" | ✅ | ✅ | ✅ |
| "Nenhum resultado ainda. Os placares aparecem assim que…" | ✅ | ✅ | ✅ |
| "Tabela ainda não gerada — o organizador ainda não montou os jogos" | ✅ | ✅ | — |
| "🔒 Conteúdo ainda não liberado" | ✅ | ✅ | — |
| **"Nenhum lance registrado."** | ✅ | ❌ | ❌ |
| **"Escalação não divulgada."** | ✅ | ❌ | ❌ |
| **"Nenhum gol registrado ainda."** (× 4 rankings) | ✅ | ❌ | ❌ |

Os quatro bons estão todos em `[slug]/page.tsx`; os fracos, na página de
detalhe do jogo e nos rankings. "Escalação não divulgada" é especialmente
ruim: não diz se é porque o jogo não começou, porque o organizador não
lançou, ou porque o status da competição esconde nomes — que são três
situações diferentes, e a terceira é regra de privacidade de menor de idade.

---

### 🟢 D · O que está certo e não deve ser mexido

Registro para a fase de execução não "consertar" o que funciona:

- **A página nunca anda de lado.** Em todas as larguras medidas,
  `scrollWidth === clientWidth` no documento. É o defeito mais comum em
  portal responsivo e aqui ele não existe.
- **As abas principais têm 44 px** e a sombra de rolagem de 4 camadas está
  renderizando em produção. A fase 1 entregou o que prometeu.
- **Imagens com `alt`**: 19 de 19 na tabela, 7 de 7 na classificação. Zero
  faltando em todas as telas medidas.
- **Um `<h1>` por página** em todas as telas, menos no detalhe do jogo.
- **`<main>` presente** em todas.
- **A aba bloqueada mostra cadeado em vez de sumir** — decisão deliberada,
  registrada em comentário, e boa: o visitante vê que há mais a caminho.
- **O gradiente da faixa e a hierarquia tipográfica** são bons. O problema de
  A2 é o contraste, não o desenho.

---

## 4. Notas por módulo

Escala 0–10. **Usab.** usabilidade · **Vis.** visual · **Nav.** navegabilidade ·
**Cons.** consistência · **Prod.** produtividade (quantos toques para a
resposta) · **Acess.** acessibilidade.

| módulo | Usab. | Vis. | Nav. | Cons. | Prod. | Acess. | média |
|---|---|---|---|---|---|---|---|
| Tabela de jogos | 8 | 8 | 7 | 8 | 8 | 5 | **7,3** |
| **Classificação** | **4** | 7 | 6 | 7 | **3** | 4 | **5,2** |
| Resultados | 8 | 8 | 7 | 8 | 8 | 5 | **7,3** |
| Estatísticas | 6 | 7 | 6 | 6 | 6 | 4 | **5,8** |
| Escalações | 7 | 7 | 7 | 8 | 7 | 5 | **6,8** |
| Tempo real | 8 | 8 | 7 | 8 | 8 | 4 | **7,2** |
| **Detalhe do jogo** | 5 | 7 | **3** | 6 | 5 | **3** | **4,8** |
| Área da equipe | 7 | 7 | 7 | 7 | 6 | 5 | **6,5** |
| Ajuda | 7 | 7 | 7 | 7 | 7 | 5 | **6,7** |
| *Carteirinha, evento, ingresso, pedido* | *não medidos* | | | | | | |
| **Portal (média)** | **6,7** | **7,3** | **6,3** | **7,2** | **6,4** | **4,4** | **6,4** |

**Como ler.** Acessibilidade é a nota baixa em **toda** linha, porque três
achados são globais: sem foco visível, sem `prefers-reduced-motion`, e a faixa
reprovando contraste com metade das cores. Não é um problema de tela; é do
`globals.css`.

**Classificação** tem a pior produtividade (3) porque a resposta que o
visitante foi buscar — por que esta equipe está à frente daquela — **não está
disponível** no celular.

**Detalhe do jogo** tem a pior navegabilidade (3): o único caminho de volta é
um link de 15 px de altura, e a página não tem `<h1>`.

---

## 5. Plano proposto, em quatro faixas

### Faixa 1 — ganhos imediatos (1 commit, ~1 dia)

Tudo em `globals.css`, zero mudança de componente, risco quase nulo:

1. **Anel de foco global** com `:focus-visible` — mesma regra do painel.
2. **Bloco `prefers-reduced-motion`** desligando as duas animações `pulsa`.
3. **Piso de 44 px** em `.subaba`, `.aba`, `.cat`, `.abas-equipe button` e
   nos links de volta.
4. **Contraste de `.placar.pendente`** e dos rótulos de 11 px: trocar
   `#64748b` por `#475569` resolve os dois (passa de 3,86 para 5,5).
5. **`<nav aria-label>` + `aria-current`** na faixa de abas, copiando o que as
   subabas já fazem.

### Faixa 2 — a classificação no celular — ✅ FEITA (dezembro/2026)

O achado A1, que é a razão desta auditoria.

Duas saídas, e eu recomendo a segunda:

| opção | o que faz | custo | por que não / por que sim |
|---|---|---|---|
| **a)** envolver a tabela em `overflow-x:auto` | o dado volta a ser alcançável, rolando de lado | ~10 linhas | resolve o "sumiu", não resolve o "quem está na frente": comparar o 2º com o 7º exige ver as duas pontas |
| **b)** `ListaOuTabela` do portal | abaixo de 640 px vira lista: posição · escudo e nome · **pontos** em destaque · `3V 0E 0D · SG +5` numa linha de apoio | ~150 linhas, componente novo | é o que o painel já faz, e a decisão de qual coluna é essencial fica com quem monta a tela |

Fazer **(a) agora e (b) na sequência** é tentador, mas (a) vira dívida: dois
jeitos de mostrar a mesma tabela. Prefiro ir direto em (b), com (a) como plano
B se o prazo apertar.

**Feito: (b), e (a) onde ela era o conserto certo** — a tabela do
computador, que com treze colunas também passava da largura do cartão.

Duas coisas que a auditoria não tinha visto, e que apareceram ao montar
a lista de colunas:

1. **O portal ignorava `colunasVisiveis`.** Este documento supôs que o
   número de colunas "vai a 14 com cartões, aproveitamento e coluna
   extra". Não ia: a página de abas fixava **dez colunas** e descartava a
   configuração que a API mandava. Liga que escondia "gols contra" via a
   coluna assim mesmo; liga que ligava cartões não via nenhum. E com a
   regra de que só se desempata por coluna visível, o portal exibia como
   critério de ordenação uma coluna fora da conta.
2. **Havia duas classificações.** A da página de abas e a de
   `/{slug}/{categoriaId}` — que não é página órfã: é onde o "voltar" do
   detalhe do jogo cai. Esta segunda honrava a configuração; a primeira,
   não. Passaram a ser um componente só.

De brinde, a página da categoria ganhou o link de voltar de 44 px que a
fase 1 tinha corrigido só na página do jogo — ela não fora medida.

### Faixa 3 — contraste da marca — ✅ FEITA (dezembro/2026)

O achado A2. Três caminhos, em ordem de preferência:

1. **Escurecer a cor só onde ela vira fundo de texto branco.** `color-mix`
   com preto até a razão passar de 4,5:1, calculado em CSS. A marca continua
   reconhecível, ninguém reconfigura nada, e competições existentes são
   corrigidas sozinhas. **É a minha recomendação.**
2. **Escolher a cor do texto conforme a luminância do fundo** (branco ou
   `#0F172A`). Mais correto na teoria; na prática uma faixa âmbar com texto
   quase preto muda bastante o visual de quem já publicou.
3. **Trocar a paleta do assistente** por 10 cores que passem. Resolve o
   futuro e não resolve o passado — e mexe no painel, não no portal.

A decisão é sua: é a única da lista que muda a **aparência** de competições
que já estão no ar.

**Feito: o caminho 1**, com duas correções que a medição exigiu e que este
diagnóstico não tinha visto.

O problema era maior do que a faixa. Na âmbar, a **aba ativa** dava 2,62 e
a **pílula de status** 2,34 — as duas piores que a faixa (2,94) que motivou
a auditoria. E as legendas da faixa são brancas a **85% de opacidade**, o
que derruba o número abaixo do que esta tabela calculou para branco cheio.

- a cor escurece de 1% em 1% até passar, e só o necessário: cinco das dez
  saem idênticas, e o pior caso (âmbar) escurece 22%;
- são **duas** derivadas, não uma — `--cor-forte` para fundo de texto
  branco e `--cor-tinta` para a cor virando texto. Com uma só, a mais
  exigente, azul e vermelho escureceriam sem precisar;
- as legendas da faixa deixaram de ser brancas a 85%: com o alvo medido
  contra o branco cheio, qualquer opacidade reprovaria de novo. A
  hierarquia passa a vir do tamanho da letra;
- a pílula trocou o véu branco pelo preto.

Resultado medido nas dez cores × quatro superfícies: **zero reprovações**.

### Faixa 4 — estrutura — ✅ FEITA (dezembro/2026)

- **Detalhe do jogo**: `<h1>`, caminho de volta de verdade (não um link de
  15 px), e os dois estados vazios reescritos pela régua da fase 2.
- **Estados vazios do portal** padronizados num componente, como o `Vazio` do
  painel — em especial "Escalação não divulgada", que hoje confunde três
  situações diferentes numa frase só.
- **Linha do jogo abaixo de 340 px**: o marcador empilhado do `Confronto`,
  portado para o portal.
- **As quatro telas não medidas** (carteirinha, evento, ingresso, pedido):
  semear dados em produção e repetir a medição antes de prometer qualquer
  coisa sobre elas.

**Feito, as quatro — e três correções a este diagnóstico, todas da
medição.**

1. **"Escalação não divulgada" não confundia três situações: confundia
   quatro, e nenhuma delas é a privacidade.** Com a competição em
   `publicada` a API devolve `escalacoes: null` — o cartão não chega a
   ser desenhado e o aviso de 🔒 responde no lugar. As que estavam de
   fato coladas numa frase só: jogo que ainda não começou (vai encher),
   jogo encerrado sem lançamento (não vai), **W.O.** e **cancelado**
   (não houve escalação). O W.O. é o que mais engana, e este documento
   não o tinha visto: placar na faixa, cronologia vazia, nenhuma
   explicação.
2. **Havia duas linhas de jogo**, no mesmo par de páginas em que a fase
   2 encontrou duas classificações — e a cópia de
   `/{slug}/{categoriaId}` estava mais atrás: sem escudo e **sem a
   linha de data, hora e campo**. Viraram um componente só, e a página
   da categoria ganhou de volta onde e quando cada jogo acontece.
3. **As quatro telas não medidas tinham pouco, mas o que tinham não
   estava nesta lista.** Carteirinha e pedido: zero achados. Evento e
   ingresso: um alvo de 17 px cada. E então **quatro links escritos com
   `color: var(--cor)` no style do elemento**, nas três telas de
   dinheiro — a cor crua do organizador virando texto, 3,30:1 do verde
   padrão sobre branco. É resíduo da fase 3, que repontuou as REGRAS do
   `globals.css` e não alcança style inline. `.link-cor` conserta os
   dois de uma vez: 17 → 44 px, 3,30 → 5,43.

Duas notas de escopo:

- **o empilhamento entra em 360 px, não em 340.** 320 e 350 passam a
  empilhar; 375 (o iPhone mais estreito ainda em uso) fica como estava,
  porque ali a medição não achou corte;
- **o marcador empilhado não traz os gols por linha**, como o do
  `Confronto` do painel. Lá eles são dois números separados no markup;
  aqui o placar é UMA pílula, e separá-la exigiria emitir a linha do
  jogo duas vezes no HTML — dobrar o DOM de uma tabela de cinquenta
  jogos por causa de uma largura. A pílula fica à direita, centrada
  entre os dois nomes.

Medido em 320, 360, 375 e 1024 px, com nomes de equipe de 51
caracteres: **zero elementos cortados, zero rolagem horizontal de
página, zero alvos abaixo de 44 px** nas quatro telas que faltavam.

### Tablet — o portal não precisa de faixa (dezembro/2026)

A fase 5 da auditoria do PAINEL foi o tablet (640–1024 px). Medido aqui
também, porque o `CLAUDE.md` avisa que o portal não herda nada do
painel e a leitura natural seria supor que falta uma faixa.

**Não falta.** `app/globals.css` tem um único breakpoint para cima
(`min-width: 640px`) e `.miolo` com `max-width: 960px`. O portal é uma
coluna de leitura por desenho: a 768 px ele entrega 736 px dos 960
possíveis, e a única troca de forma — lista no celular, tabela no
computador — está em 640, que é o lugar certo. O que no painel era
defeito (grade de telefone numa tela de computador) aqui não existe,
porque o portal nunca teve grade de muitas colunas para começar.

Registrado para que a próxima leitura não abra uma faixa 5 por simetria.

---

## 6. Restrições respeitadas

As mesmas que você fixou na auditoria do painel, e que valem aqui:

- nenhuma funcionalidade removida;
- nenhuma regra de negócio alterada;
- nada de API, banco ou permissão tocado;
- **nenhum código modificado antes da sua aprovação**;
- estética nunca acima da leitura — a faixa 2 existe porque hoje falta
  **dado**, não porque a tabela esteja feia.

Um ponto onde a faixa 3 encosta numa regra: a cor da competição é escolha do
organizador (RF003). A opção 1 **não** muda o que está gravado — escurece
apenas na renderização da faixa. O valor no banco e o uso da cor em botões,
realces e artes continuam exatamente como estão.
