# ApitoFut

Plataforma de gestão de competições de futebol. Atende ligas, federações, escolas de
futebol e promotoras de eventos: cadastro de competições, categorias, equipes, atletas,
geração de tabela, súmula ao vivo, classificação, estatísticas e portal público.

## Estado do projeto

Existe um **protótipo funcional validado** em `prototipo/ApitoFut.html` — arquivo único,
sem servidor, dados em `localStorage`. Todas as telas e regras de negócio foram testadas
ali com o cliente.

**O protótipo já foi reimplementado por inteiro.** As 23 telas dele têm equivalente
na API, no painel e no portal, com 842 testes automatizados. O protótipo continua
sendo a **especificação executável**: antes de decidir o comportamento de uma tela,
consulte-o — várias regras deste sistema só existem porque foram lidas de lá, não da
documentação. Use as âncoras do *Mapa do protótipo*, abaixo.

Em vários pontos o sistema foi **deliberadamente além** do protótipo, sempre com
teste e comentário explicando o porquê. Os principais: premiação empatada volta como
empate em vez de escolher pela ordem do array; equipe que não jogou não concorre a
prêmio de equipe; a carteirinha pública não mostra documento; cidade sai do cadastro
do IBGE em vez de campo livre. `docs/SISTEMA.md` §11 registra cada uma.

Antes de trabalhar aqui, leia **`docs/SISTEMA.md` §8 — Trabalhando neste repositório**:
o shell volta ao Node antigo, o projeto não tem config de prettier, e falha de
instanciação do Nest deixa a suíte inteira muda. São tropeços já conhecidos.

## Documentação

- **`docs/SISTEMA.md` — mapa do sistema: o que existe, por quê, e o que falta.**
  Consulte ao voltar a um trecho depois de um tempo ou antes de refazer uma
  decisão já tomada; este CLAUDE.md continua sendo a referência das regras.
- `docs/roteiro-de-teste-apitofut.pdf` — percurso manual do sistema de ponta a
  ponta, em 19 etapas, com o resultado esperado de cada passo. **É gerado**:
  edite `docs/roteiro/conteudo.py` e rode `python3 docs/roteiro/gerar.py`.
  Mudou tela ou fluxo? O roteiro entra na mesma revisão que o manual
- `docs/especificacao-completa.docx` — requisitos funcionais RF001 a RF034
- `docs/modelo-dados-apitofut.docx` — dicionário de dados e decisões de modelagem
- `db/01-schema.sql` — DDL PostgreSQL, fonte da verdade do banco
- `db/03-hardening.sql` — migration de correções (locks, defaults de categoria,
  pênalti perdido, faixa etária por temporada, slug, checks de hex)
- `db/04-classificacao.sql` — v_classificacao alinhada ao protótipo
- `db/05-coluna-extra.sql` — ajuste manual do organizador por equipe
- `db/06-rls.sql` — Row Level Security multi-tenant, **ativo**
- `db/07-realtime.sql` — NOTIFY de lances/jogo para a súmula ao vivo (RF020)
- `db/08-auth.sql` — frestas SECURITY DEFINER para o login atravessar o RLS
- `db/09-categoria-defaults.sql` — categoria nova nasce com colunas, critérios e súmula default
- `db/10-senha-app.sh` — senha do papel da aplicação vinda do ambiente
- `db/11-dedup-atleta.sql` — identidade do atleta sem CPF (nome + nascimento)
- `db/12-soft-delete.sql` — exclusão lógica de organização e competição
- `db/13-avanco-mata-mata.sql` — vencedor sobe para a fase seguinte (RF017)
- `db/14-suspensoes.sql` — suspensão automática por cartões (RF032)
- `db/15-adm-sistema.sql` — auto-cadastro e as frestas da área do ADM (RF031)
- `db/16-area-da-equipe.sql` — convite por link e código de acesso da equipe (RF006)
- `db/17-carteirinha.sql` — credencial do atleta para a arbitragem (RF029)
- `db/18-municipios.sql` — UFs e municípios do IBGE; regerar com `db/ferramentas/`
- `db/19-comissao-por-categoria.sql` — comissão técnica é da categoria, não da equipe (RF007)
- `db/20-suspensao-no-proprio-jogo.sql` — a suspensão só vale a partir do jogo seguinte
- `db/21-perfis-equipe.sql` — perfis `gestor`, `secretaria` e `mesario` no enum
- `db/22-equipe-da-organizacao.sql` — o dono convida a própria equipe (RF031)
- `db/23-eventos-ingressos.sql` — eventos, venda de ingresso e baixa no portão (RF035)
- `db/24-taxa-e-venda-online.sql` — modelo de taxa, reserva com prazo e as
  frestas do checkout público e do webhook (RF035 fase 2)
- `db/25-checkout-pix.sql` — página do pedido, expiração que devolve as
  cobranças e pagamento fora de hora
- `db/26-ingresso-gratuito.sql` — entrada franca não passa por gateway
- `db/27-pedido-para-email.sql` — a fresta que o envio de e-mail lê
- `db/28-email-sabe-o-valor.sql` — entrada franca não anuncia "pagamento confirmado"
- `db/29-ficha-de-consumo.sql` — ficha é usada UMA vez, não uma por dia
- `db/30-produtos.sql` — catálogo de produtos da conta (cardápio)
- `db/31-lote-de-ficha.sql` — o lote de ficha aponta para um produto
- `db/32-inscricao-paga.sql` — inscrição cobrada da equipe; `pedidos` ganha a âncora de categoria (RF035)
- `db/33-rearranjo-de-confrontos.sql` — permissão, por categoria, de mexer em confronto sorteado (RF015)
- `db/34-cardapios.sql` — cardápio: recorte do catálogo com preço próprio (RF035)
- `db/35-cardapio-do-evento.sql` — o cardápio aplicado ao evento vira lote de ficha (RF035)
- `db/36-nao-apagar-vaga-disputada.sql` — o avanço do mata-mata não esvazia vaga de jogo já disputado

## Banco de dados

```bash
docker compose up -d          # sobe PostgreSQL 18 + Adminer
docker compose down -v        # zera tudo e reaplica schema + seed na próxima subida
psql postgresql://apitofut:apitofut_dev@localhost:5433/apitofut
```

Adminer em http://localhost:8080 · servidor `db` · usuário `apitofut` · senha `apitofut_dev`

O container publica a **5433** no host, não a 5432: a máquina de desenvolvimento tem um
Postgres.app nativo ocupando a 5432, e no macOS o bind específico (`127.0.0.1`) ganha do
curinga do Docker — conectar na 5432 cai no servidor errado e dá `P1010 denied access`.
Dentro da rede do compose o Adminer continua falando com `db:5432`.

Os arquivos de `db/` rodam em ordem alfabética **apenas na primeira subida** do volume.
Ao alterar o schema, use `docker compose down -v` ou crie uma migration.

## Perfis de acesso e área do ADM do sistema

O sistema tem **dois níveis de conta** e, dentro da conta do organizador, três
perfis de trabalho:

| perfil | alcance |
|---|---|
| `organizador` | dono da conta: administra as próprias competições e **é o único que convida e gerencia a equipe** |
| `superadmin` | ADM do sistema: enxerga todos os usuários e todas as competições |
| `gestor` | equiparado ao dono **dentro da competição**; não mexe em quem entra na conta |
| `secretaria` | equipes, atletas e comissão técnica; não opera jogo, não configura e **não libera inscrição** |
| `mesario` | opera a partida, imprime súmula, **lê o QR no portão e entrega ficha no balcão**; não cadastra nem configura |

**Leitura é livre dentro da organização; escrita é por recurso.** A matriz vive em
`apps/api/src/auth/permissoes.ts` e é aplicada pelo `PermissaoGuard`, pendurado no
controller: rota nova herda o recurso e **falha fechado** se o controller não
declarar `@Exige(...)`. GET passa sempre — um mesário precisa ver a tabela para
achar o jogo dele.

O que o banco guarda (migration 22) é só o que seria catastrófico: **ninguém se
promove**. Convidar, trocar perfil e bloquear passam por funções SECURITY DEFINER
que reconferem o ator, recusam perfil fora da lista, recusam alterar a si mesmo e
recusam tocar no dono. O convite nasce com senha gerada e `senha_provisoria`, e o
painel prende a pessoa na troca antes de qualquer tela — sem isso o dono
conheceria para sempre a credencial de quem lança na súmula.

**Área do ADM do sistema** — seção "Administração do sistema" visível somente ao
`superadmin` (menu lateral no protótipo, barra superior no painel). Três telas:

- `VIEWS.adminPlataforma` — indicadores consolidados e volume por organizador
- `VIEWS.adminUsuarios` — todas as contas, com bloco de solicitações pendentes no topo;
  liberar, bloquear, promover e rebaixar
- `VIEWS.adminCompeticoes` — todas as competições da base, com acesso a qualquer uma

**Fluxo de liberação de conta**: toda conta nova nasce com `situacao = 'pendente'` e não
autentica. O ADM libera em Usuários. O primeiro cadastro da base vira `superadmin` + `ativo`
automaticamente. Situações possíveis: `pendente`, `ativo`, `bloqueado`.

Quando um superadmin abre a competição de outro organizador, o sistema exibe uma tarja de
aviso no topo. Um organizador comum que tente acessar competição alheia ou rota `admin*`
é redirecionado.

**Implementado** (migration 15 · `apps/api/src/admin/` · `apps/painel/src/telas/Admin.tsx`).
Duas coisas a saber antes de mexer:

- O superadmin **não** tem passe-livre no RLS. As telas do ADM leem por funções
  `SECURITY DEFINER` de recorte fixo, que reconferem o perfil do ator no banco.
  Para abrir a competição de outro organizador, `POST /admin/competicoes/:id/assumir`
  devolve um token apontando para a organização dona — daí em diante são as rotas
  normais do painel, com as políticas valendo. Ele assume uma organização por vez.
- A tarja âmbar do painel não é enfeite: sem ela o ADM edita a conta alheia
  achando que é a dele, e a alteração é permanente.

## Mapa do protótipo

`prototipo/ApitoFut.html` tem 4.611 linhas — não tente ler o arquivo inteiro. Use estas
âncoras com `Read offset`, ou `Grep` pelo nome da função.

### Perfis, login e área do ADM
- `const PERFIS` — 700 · `const SITUACOES` — 705 · `isSuper()` — 710
- `migrarUsuarios()` — 712 · `doLogin()` — 722 · `doSignup()` — 734
- `const NAV_ADMIN` — 792 · `renderSidebar()` — 816
- `VIEWS.adminPlataforma` — 3717 · `VIEWS.adminUsuarios` — 3762 · `VIEWS.adminCompeticoes` — 3842
- `definirSituacao()` — 3812 · `alternarPerfil()` — 3821

### Navegação e competições
- `go()` — 855 · `const STATUS` — 884 · `VIEWS.dashboard` — 899
- `VIEWS.visaoGeral` — 1254 · `VIEWS.categorias` — 1355 · `VIEWS.configuracao` — 1399
- `novaCategoriaObj()` — 1102 · `defaultConfig()` — 662

### Equipes e atletas
- `VIEWS.times` — 1584 · `VIEWS.atletas` — 1723
- `modalInscrever()` — 1770 · `salvarInscricao()` — 1932 · `fichaAtleta()` — 1831
- `const ANO_SUB` — 1862 · `validaIdade()` — 1872 · `statsAtleta()` — 1992

### Tabela, fases e súmula
- `VIEWS.tabela` — 2307 · `gerarTabela()` — 2444 · `roundRobin()` — 2430
- `fasesPadrao()` — 2198 · `faseSeguinte()` — 2218 · `modalFases()` — 2556
- `modalProgramar()` — 2683 · `sumulaHTML()` — 3351

### Central ao vivo
- `VIEWS.operar` — 2790 · `iniciarJogo()` — 2940 · `periodo()` — 2945
- `segundosJogo()` — 2904 · `recalcularPlacar()` — 2881
- `salvarEvento()` — 3044 · `modalEditarEvento()` — 3012
- `const SEM_ATLETA` — 2878 · `const CONTA_GOL` — 2880

### Classificação, portal e rotas
- `calcClassificacao()` — 3075 · `VIEWS.classificacao` — 3116 · `VIEWS.estatisticas` — 3179
- `VIEWS.portal` — 3419 · `const PORTAL_ABAS` — 3465 · `visPortal()` — 3468
- `abrirPublico()` — 3928 · `abrirAreaEquipe()` — 4097 · `abrirValidacao()` — 4473
- `boot()` — 4561 (roteamento por hash)

### Rotas do protótipo
| hash | tela |
|---|---|
| (vazio) | painel do organizador / ADM |
| `#/p/{competicaoId}[/{aba}]` | portal público |
| `#/e/{competicaoId}` | área da equipe (auto-cadastro por link) |
| `#/c/{competicaoId}/{atletaId}` | validação da carteirinha (destino do QR) |

## Regras de negócio que não podem quebrar

Estas foram validadas no protótipo e várias estão garantidas por constraint/trigger:

- **Atleta pertence a uma equipe só** dentro de uma competição, mesmo disputando várias
  categorias (RF010) — trigger `fn_valida_equipe_unica`
- **Placar é derivado dos lances**, nunca editado direto — trigger `fn_recalcula_placar`.
  Gol e gol de pênalti contam; `gol_contra` inverte o lado
- **Escanteio é o único lance sem atleta**; todos os outros exigem atleta
- **Assistência nunca é do próprio autor do gol** e só é lançada junto com o gol
- **Minuto e período do lance são imutáveis** após o registro — a edição permite trocar
  atleta, equipe e assistência, mas não o tempo
- **Limite de atletas por equipe** vem de `categoria_inscricao_config.max_atletas`
- **Configurações são por categoria**, replicáveis mas editáveis individualmente
- **Faixa etária Sub-N é aviso, não bloqueio** — a API responde 409 e o cliente
  reenvia com `confirmarFaixaEtaria`; o ano esperado é `temporada - N`
- **Atleta sem CPF é identificado por nome + data de nascimento** (migration 11).
  Homônimos de mesma data coexistem via `atletas.desambiguacao`
- **Organização e competição não são apagadas fisicamente** — `excluida_em`
  (migration 12). O RLS já esconde o excluído; restaurar é `fn_restaurar_competicao`
- **O vencedor do mata-mata sobe sozinho** ao encerrar o jogo — trigger
  `trg_avanca_mata_mata`. Reabrir o jogo esvazia a vaga que ele preencheu
- **O confronto do mata-mata também se lança à mão**
  (`PATCH /painel/jogos/:id/confronto`). O automático não cobre todo
  chaveamento: grupos + FINAL direta nasce com a final presa em "Vencedor
  Semifinal 1", rótulo que nenhum jogo resolve, e sem esta porta a
  competição não termina. Vale **só** para fase `mata` — na de grupos o
  confronto vem do rodízio — e só com o jogo em `agendado`/`adiado`. A
  equipe tem de estar inscrita **na categoria**: o RLS não barra, duas
  categorias da mesma organização passam igual por ele. Os dois lados são
  gravados numa UPDATE só, senão inverter mandante e visitante violaria
  `ck_adversarios` no meio do caminho. Lançar à mão **não desliga o
  gatilho**: havendo fase de mata-mata anterior, o vencedor sobrescreve
- **A vaga do mata-mata se renomeia enquanto está aberta**
  (`PATCH /painel/jogos/:id/rotulos`). "1º Grupo A" e "Vencedor
  Semifinal 1" são o desenho padrão do chaveamento, e ficam na tabela,
  no portal, na súmula e no CSV até alguém definir a equipe. O avanço
  **não** depende do texto — `trg_avanca_mata_mata` acha o destino pela
  POSIÇÃO (`fases.ordem`, `jogos.ordem`). Quem lê o texto é
  `definirClassificados`, e só reconhece "Nº Grupo X" e "Nº colocado":
  fora disso a vaga sai do preenchimento automático. A resposta devolve
  `perdeuOAutomatico`, comparando **antes e depois** — avisar só pelo
  texto novo daria alarme falso em "Vencedor Semifinal 1", que nunca foi
  vaga de classificado, e aviso que dispara à toa é aviso que ninguém lê
- **Suspensão é persistida e se cumpre** (migration 14): o cartão gera, cada jogo
  que a equipe disputa sem o atleta desconta, e atleta suspenso não é escalado.
  Corrigir ou apagar o cartão desfaz a suspensão que ele originou
- **A suspensão não vale no jogo que a gerou** (migration 20) — nem para
  descontar, nem para bloquear. O expulso estava em campo: é por isso que
  levou o vermelho. Sem essa exceção, registrar o cartão pela súmula
  derrubava a própria requisição que o gravava
- **Classificação conta só fase de grupos e jogo encerrado** — inclusive os
  cartões. Toda equipe inscrita aparece na tabela, mesmo sem ter jogado
- **Só desempata por coluna visível**: esconder uma coluna da classificação
  também a remove dos critérios de desempate — garantido na gravação da
  configuração, não só na tela
- **Premiação empatada não escolhe sozinha** — a lista volta com todos os
  empatados e a tela avisa; e equipe que ainda não jogou não concorre a
  "melhor defesa" nem a "fair play"
- **O regulamento se altera depois da criação**, em Visão geral
  (`PUT /painel/competicoes/:id/regulamento`). O wizard pergunta e nunca
  mais perguntaria — e regulamento é o texto que mais muda depois de
  pronto. Texto em branco vira **`null`**, não string de espaços: o
  portal decide com `c.regulamento &&` se desenha a seção, e espaços
  deixariam um título "Regulamento" com nada embaixo
- **CSV do sistema abre no Excel em português**: BOM UTF-8, separador `;` e
  aspas simples em célula que começa com `=`, `+`, `-` ou `@` (fórmula)
- **A tabela é lida por data e hora em TODA ponta que a mostra** —
  painel, portal, arte da rodada, súmula impressa e CSV. São caminhos
  diferentes (`painel/tabela.service` e `competicoes/jogos.service`,
  entre outros) e a mesma rodada em ordens diferentes seria a mesma
  competição contando duas histórias. `paraOrdenacao` **envolve** o jogo
  do Prisma em vez de sobrescrever `data`/`hora`: espalhar o objeto
  trocando esses campos por texto compila e quebra depois, porque quem
  recebe o jogo adiante chama `toISOString()` neles
- **A tabela é lida por data e hora, não pela ordem do sorteio.**
  `rodada`/`ordem` viram critério de desempate: quem manda é quando o
  jogo acontece (`ordem-dos-jogos.ts`), **no painel e no portal**. A
  rodada **não se parte**
  — ela é ordenada pelo seu primeiro jogo, e os jogos dentro dela pelo
  horário de cada um. Ordenar a fase inteira por data ignorando a rodada
  é mais literal e lê pior: uma rodada esparramada em dois fins de
  semana apareceria em dois blocos com o mesmo título. Jogo sem data vai
  para o fim
- **Rearranjar confronto sorteado depende de permissão por categoria**
  (`categoria_regras.permite_rearranjar_confrontos`, migration 33), que
  **nasce desligada**, inclusive nas categorias que já existem. É a
  porta do "campeonato arranjado", e precisa ser decisão de quem
  responde pela competição — não um botão que estava lá. A permissão
  **não é replicada** pelo "replicar configuração", como
  `inscricoes_abertas`: autorização não viaja junto com regra de jogo
- **O rearranjo embaralha, não substitui.** `rearranjarConfrontos` exige
  o MESMO conjunto de equipes da rodada, cada uma uma vez — é isso que
  preserva o "ninguém joga duas vezes na mesma rodada" por construção, e
  é por isso que aqui a fase de grupos é aceita enquanto
  `definirConfronto` continua recusando-a. Rodada com jogo fora de
  `agendado`/`adiado`, ou com escalação/lance, é recusada
- **Rearranjar quebra o "cada dupla uma vez" do rodízio, e a tela diz
  isso.** O confronto que entra pode já existir em outra rodada e o que
  saiu pode não acontecer nunca. Não é motivo para impedir — às vezes é
  o que se quer —, mas é motivo para avisar
- **O confronto da fase de grupos tem dois modos** (RF015): `grupo`
  (todos contra todos dentro de cada grupo, o de sempre) e `cruzado`
  (grupo contra grupo). No cruzado o jogo **não pertence a grupo
  nenhum** — `jogos.grupo_id` fica nulo, porque eleger um dos dois poria
  "Grupo A" num jogo que metade das equipes disputa pelo B. A
  classificação não se abala: `v_classificacao` tira o grupo do
  **vínculo** da equipe (`categoria_times.grupo_id`), nunca do jogo
- **No cruzado, todo grupo precisa enfrentar algum outro.** Grupo fora
  dos cruzamentos é grupo cujas equipes não têm jogo — e isso não
  aparece ao gerar: a tabela sai, parece completa, e o buraco só é
  descoberto quando as equipes chegam ao campo. A recusa nomeia o grupo,
  e acontece **antes** de a tabela existente ser apagada
- **Cruzamento que compartilha grupo entra em fila, não em paralelo.**
  Com três grupos (A×B e C×A) o A jogaria duas vezes na mesma rodada; a
  montagem começa cada cruzamento na primeira rodada em que os dois
  grupos estão livres. Pares disjuntos continuam correndo juntos
- **A ordem das fases decide o chaveamento**: `trg_avanca_mata_mata` usa
  `fases.ordem` para saber onde o vencedor entra. E `uq_fase_ordem` não é
  DEFERRABLE — reordenar exige passar por uma faixa temporária antes de
  gravar a ordem final
- **Encolher um mata-mata corta só jogo não disputado**, do fim para o
  começo; remover fase com resultado exige `confirmarPerda`
- **Categoria com tabela gerada não muda de estrutura** (formato, grupos,
  nº de equipes) — a tabela ficaria incoerente e só se descobriria na fase
  seguinte. Excluir exige categoria vazia: a cascata apagaria jogos,
  inscrições e configuração sem aviso
- **Campo ou árbitro em uso não é excluído** — as FKs são `SET NULL` e o
  banco deixaria, esvaziando o local de jogos já programados sem aviso
- **Escalar campo/árbitro exige mesma competição**: duas competições da
  mesma organização passam igual pelo RLS, e sem a checagem o id de outra
  entraria pela porta lateral. São **duas** rotas que gravam `campo_id` —
  `PUT /jogos/:id/escalacao` e `PATCH /jogos/:id/programacao` —, e a
  checagem mora num lugar só (`painel/mesma-competicao.ts`)
- **Cidade sai do cadastro do IBGE, nunca de campo livre** — e a ordenação
  é pelo nome sem acento, senão "Mâncio Lima" cai depois de "Marechal
  Thaumaturgo" (o collation compara byte, não letra)
- **A carteirinha pública não mostra documento.** O protótipo exibe o CPF
  na validação por QR; aqui não. A arbitragem precisa saber quem é e se
  pode jogar, e a página é pública com dado de menor de idade
- **Conta nova nasce pendente** e não autentica até o ADM liberar. A primeira
  conta da base é promovida a `superadmin` + `ativo` por trigger (migration 15) —
  senão a plataforma nasceria sem ninguém para liberar ninguém
- **A plataforma nunca fica sem ADM ativo**, e ninguém altera o próprio perfil
  ou a própria situação — garantido em `fn_admin_alterna_perfil` /
  `fn_admin_define_situacao`, não só no botão da tela
- **Na área da equipe são duas credenciais**: o link (slug) só permite
  *criar* equipe; o código de 6 caracteres permite mexer *naquela* equipe.
  Toda escrita reconfere o código contra a equipe alvo — equipe nenhuma
  alcança o elenco de outra
- **Tudo na área da equipe é por categoria**: elenco, comissão técnica,
  limites e a ficha do atleta. A comissão tem `categoria_id` (migration
  19) e o limite é o `max_comissao` daquela categoria — antes era o maior
  da equipe, e a categoria mais restritiva estourava em silêncio
- **A ficha do atleta é a que a categoria configurou.** Campo não marcado
  em `categoria_campo_atleta.pedir` não é exibido **e não é gravado**,
  mesmo que o cliente mande: o organizador decidiu não coletar, e guardar
  documento de menor sem ninguém ter pedido não é detalhe de UI
- **Ano de nascimento é validado no servidor**: `<input type="date">`
  aceita `0218` e o `date` do Postgres também. `dataDeNascimento()` exige
  ano entre 1900 e o corrente, data que exista, e não no futuro
- **Cargo da comissão é lista fechada** (`CARGOS_COMISSAO`): Treinador,
  Comissão técnica, Diretoria, Médico(a)/Enfermeiro(a). Campo livre
  produzia quatro grafias do mesmo cargo na mesma súmula impressa
- **Rotas administrativas são exclusivas do superadmin** — 403 no `SuperadminGuard`
  e reconferência no banco; idem competição de outro dono

### Inscrição paga da equipe (RF035, migration 32)

Primeiro ponto em que o módulo de dinheiro encosta no que já existia:
categoria, equipe e tabela de jogos.

- **O pagamento da inscrição vai no mesmo `pedidos` dos ingressos.** Uma
  tabela de cobrança paralela significaria duas contas de taxa, dois
  relatórios de repasse e dois caminhos de webhook — e um dos dois
  sempre fica para trás. `ck_pedido_ancora` exige **exatamente uma**
  âncora: evento (ingresso/ficha) ou categoria + equipe (inscrição)
- **Equipe de categoria que cobra nasce `pendente`** —
  `trg_situacao_inicial_da_equipe`. No banco porque são três portas
  (painel, área da equipe, replicação de categoria) e esquecer numa
  delas seria inscrição de graça sem ninguém notar. O gatilho **ignora**
  o que o cliente mandar em `situacao`: dinheiro falha fechado
- **Pendente trava a geração da tabela, com os nomes na mensagem.**
  Sortear sem a equipe pareceria funcionar — o erro só apareceria com a
  equipe em campo sem jogo marcado
- **Quem confirma a inscrição é gatilho, não código.** O pagamento chega
  por webhook, por pedido gratuito e por lançamento do organizador;
  depender de cada caminho lembrar de confirmar é como se perde um deles
- **Liberação manual não cria pedido.** Dinheiro na mão, permuta ou
  patrocínio não passaram pela plataforma: inventar um pedido pago poria
  no relatório de repasse um valor que a plataforma nunca recebeu. Grava
  autor, data e **motivo obrigatório**
- **Estorno devolve a equipe para pendente, mas não derruba liberação
  manual** (`liberado_em IS NULL` na condição). A liberação foi decisão
  do organizador, não consequência de uma cobrança
- **Mudar o preço não revisita quem já está dentro.** Passar a cobrar
  numa categoria com dez equipes jogando viraria dez pendentes e uma
  tabela travada. A regra nova vale para quem chegar depois dela
- **A inscrição cobra a taxa do comprador, sempre** — não é
  configurável como no evento. Quem paga é a equipe, e a liga não tem
  por que absorver taxa de quem entra no campeonato dela. A fórmula é a
  mesma do ingresso: `fn_aplica_taxa`, extraída de
  `fn_precifica_pedido` para não existir em duas cópias
- **O pedido de inscrição não tem `expira_em`.** Reserva existe para
  devolver vaga ao estoque; inscrição não tem estoque, e a equipe
  continua devendo depois de meia hora. O Pix vence em 7 dias, não hoje
- **Falha no gateway apaga o pedido.** Diferente do ingresso, onde a
  reserva vencida se resolve sozinha, aqui o pedido órfão ocuparia
  `uq_pedido_da_inscricao` para sempre e a equipe nunca tentaria de novo
- **O "copia e cola" do Pix fica num campo visível, não atrás de
  "Copiar".** `navigator.clipboard` é negado em mais situações do que
  parece e a promessa rejeita calada: o organizador clicava, nada mudava
  na tela, e ele colava no WhatsApp o que já estava na área de
  transferência. Visto na primeira vez que a tela rodou
- **`inscricao` é recurso próprio na matriz de permissões**, não
  `elenco`: a secretaria cadastra equipe e atleta, e dispensar o
  pagamento de uma inscrição é decisão de dinheiro

### Eventos e ingressos (RF035, migration 23)

Primeiro módulo que movimenta dinheiro. As regras abaixo são do banco, não
do código — é o único lugar que resiste a duas requisições simultâneas:

- **Um ingresso entra uma vez por dia** — `uq_checkin_do_dia`. Dois portões
  lendo o mesmo QR no mesmo instante é o normal numa entrada com duas
  filas: um grava, o outro bate na unicidade e a API responde "já
  utilizado" com a hora da primeira leitura. Conferir antes de gravar não
  bastaria — entre a conferência e o INSERT cabe a outra leitura
- **Não se vende além do lote** — `fn_valida_estoque_do_lote` trava a linha
  do lote com `FOR UPDATE` antes de contar. Sem isso duas transações leem
  "9 de 10" ao mesmo tempo e as duas gravam
- **O preço sai do banco, nunca do corpo da requisição.** O cliente diz
  qual lote e quantos; quanto custa é lido do lote
- **Pedido cancelado cancela os ingressos** — `trg_cancela_ingressos`. No
  código seriam duas escritas que podem divergir, e um ingresso de pedido
  cancelado continuaria abrindo o portão
- **O ingresso é do evento do seu pedido** — `fn_valida_lote_do_pedido`. O
  RLS não barra: os dois eventos podem ser da mesma organização
- **Evento com ingresso emitido não é apagado** (`AF032`); use
  `excluido_em`, como organização e competição
- **`pedidos` e `ingressos` não têm ramo público no RLS.** Guardam nome,
  e-mail e documento de quem comprou. Quem tem o código lê por
  `fn_ingresso_publico`, que **nunca devolve e-mail, documento nem valor
  pago** — a página do ingresso é aberta a quem tem o link
- **O dia da baixa é decidido no servidor, no fuso do evento**
  (`eventos/dia-do-evento.ts`). O servidor roda em UTC: às 21h em Belo
  Horizonte já é o dia seguinte em UTC, e o portão passaria a recusar
  ingresso válido no meio do evento. Aceitar a data do aparelho seria
  pior — relógio mexido reabriria ingresso queimado ontem
- **Quem paga a taxa é decisão do organizador; quanto é, da
  plataforma.** `eventos.taxa_modelo` (`comprador` / `organizador` /
  `isento`) é do organizador, por evento. O percentual e o valor fixo
  saem de `configuracao_plataforma` (padrão 10%), com ajuste por evento
  que **só o superadmin** altera — `fn_admin_define_taxa` reconfere o
  perfil no banco
- **A conta da taxa mora no banco** (`fn_precifica_pedido`). O mesmo
  número aparece na tela do comprador, no pedido gravado e no relatório
  de repasse; com a fórmula no código, bastaria um deles calcular noutro
  ponto para divergirem. `eventos/taxa.ts` espelha para a tela mostrar
  antes de o pedido existir, e um teste e2e falha se os dois discordarem
- **Ingresso gratuito nunca paga taxa**, nem a parte fixa. E no modelo
  `organizador` a taxa é limitada ao subtotal: repasse negativo não é
  representável, e `ck_pedido_taxa` recusaria a linha
- **A reserva é o próprio ingresso.** O pedido online nasce
  `aguardando` com os ingressos emitidos — `trg_estoque_do_lote` conta
  ingresso, então isso já segura a vaga, e a portaria já recusa
  ingresso de pedido não pago. O que faltava era o reverso:
  `pedidos.expira_em`, e a contagem de estoque **ignora reserva
  vencida**. A vaga volta sozinha, sem depender de rotina agendada que
  pode não estar rodando
- **O checkout público e o webhook não ganham contexto de organização.**
  Os dois chegam sem sessão, e `pedidos` não tem ramo público no RLS. A
  saída não é a API assumir a organização do evento numa requisição
  anônima — são frestas estreitas (`fn_criar_pedido_online`,
  `fn_vincula_cobranca`, `fn_aplica_pagamento`), cada uma fazendo uma
  coisa só
- **Notificação de gateway é registrada antes de agir**
  (`fn_registra_notificacao`). O Asaas reenvia até receber 200; a chave
  primária é o id do evento no gateway, e o reenvio perde a corrida e
  recebe `false` em vez de refazer o pagamento
- **Número de cartão nunca passa pelo servidor nem pela nossa página.**
  Quem paga no cartão vai à página de cobrança do próprio Asaas
  (`invoiceUrl`). Receber PAN é entrar no escopo de PCI-DSS, com
  auditoria e responsabilidade por vazamento — não cabe aqui. O Pix é
  diferente: o "copia e cola" é texto público, e esse a gente mostra
- **CPF é conferido ANTES de reservar**, com dígito verificador
  (`documento.ts`). O Asaas recusa cobrança sem documento válido, e
  recusaria com o ingresso já fora do estoque — preso por 30 minutos
  por causa de um campo. Descoberto testando contra o gateway de verdade
- **O webhook responde 200 quase sempre.** O Asaas reenvia até receber
  200 e **segura os avisos seguintes** enquanto isso; responder erro
  para um aviso que não nos diz respeito travaria a fila inteira da
  conta. A única exceção é o segredo errado, que é 401
- **Reserva vencida tem a cobrança apagada no gateway.** O Pix continua
  pagável até o vencimento, muito depois dos 30 minutos da reserva — a
  faxina do checkout apaga a cobrança (`DELETE /v3/payments/{id}`). E se
  o dinheiro entrar assim mesmo, `fn_aplica_pagamento` **não finge que
  está tudo bem**: escreve no pedido que houve pagamento após a
  expiração e que precisa de estorno
- **Lote pago custa no mínimo R$ 5,00, ou é R$ 0,00.** O Asaas recusa
  cobrança menor que isso — descoberto na primeira compra em produção,
  não na documentação. A recusa acontece ao **criar o lote**: deixar
  para o checkout faz o comprador levar um erro de gateway com a vaga
  já reservada. O mínimo mora em `asaas.ts`, porque é regra do gateway
- **Entrada franca não aciona o gateway.** Total zero não é cobrança;
  o pedido nasce pago e o ingresso sai na hora. Quem garante que isso
  não vira ingresso pago de graça é o banco:
  `fn_confirma_pedido_gratuito` recusa total diferente de zero
- **O CPF é pedido mesmo na entrada franca** — decisão do organizador,
  não do gateway: a base de quem entrou no evento é dele. A tela troca
  a justificativa, porque "exigido pelo meio de pagamento" seria mentira
  num ingresso de graça
- **O e-mail do ingresso não leva o QR dentro.** Cliente de e-mail não
  renderiza SVG — o Gmail remove, o Outlook ignora, e o comprador
  receberia um retângulo vazio no lugar do que importa. Leva o código
  escrito e um botão para a página do ingresso
- **Entrada franca não fala em pagamento no e-mail.** O primeiro e-mail
  real anunciou "Seu pagamento foi confirmado" para uma cortesia — e
  dúvida sobre cobrança é a pior que existe. A frase sai do total do
  pedido (migration 28); compra paga mostra o valor, que serve de
  comprovante
- **Falha de e-mail não derruba venda.** O envio sai solto, depois de o
  ingresso existir, e o webhook não espera o provedor responder: o Asaas
  segura a fila da conta inteira enquanto não recebe 200
- **Não existe tabela de clientes.** Quem compra já é gravado no pedido;
  uma segunda cópia das mesmas pessoas daria duas verdades sobre quem é
  o cliente. O relatório é consulta, e conta só pedido **pago** — quem
  abandonou o carrinho não comprou
- **Ficha de consumo é usada uma vez, não uma por dia.** A trava do
  ingresso é `(ingresso_id, dia)`; numa ficha isso valeria uma cerveja
  por dia, para sempre. A baixa da ficha tem `dia` NULL e o índice é
  `NULLS NOT DISTINCT` (migration 29) — o banco aceita uma única linha
  nula por ingresso. Não é truque: check-in de ingresso consome um DIA
  do evento, ficha consome a si mesma
- **O mínimo de R$ 5,00 vale para ingresso, não para ficha.** Ingresso
  é comprado um a um, então um lote de R$ 1,00 seria invendável. Ficha
  é o contrário: ninguém compra uma cerveja só, e água de R$ 3,00 é
  item legítimo. O gateway cobra o PEDIDO, e o checkout já recusa
  carrinho abaixo do mínimo
- **O lote de ficha guarda nome e preço mesmo apontando para o
  produto.** Eles são a fotografia do produto no dia da venda: se a
  cerveja subir para R$ 10, quem comprou a R$ 8 comprou a R$ 8, e o
  relatório daquele evento precisa continuar dizendo R$ 8. Apagar o
  produto do cardápio não apaga a venda (`ON DELETE SET NULL`)
- **O portão recusa ficha, e o balcão recusa ingresso.** Quem está na
  entrada responde "pode entrar?"; quem está no bar, "o que eu
  entrego?". Deixar o portão queimar uma ficha é o cliente perder a
  cerveja para entrar num evento em que já estava
- **O cardápio é um MOLDE, não uma venda** (migration 34). Ele agrupa
  produtos do catálogo e pode redefinir o preço de cada um; quem vende
  continua sendo o LOTE. É por isso que nada do que vem depois da venda
  — estoque, balcão, relatório, e-mail — precisou mudar
- **Preço do item do cardápio nulo = siga o catálogo.** A mesma cerveja
  custa R$ 8 na cantina e R$ 12 na final; quem não quer dois preços não
  mantém dois números em sincronia. `fn_itens_do_cardapio` devolve o
  preço **já resolvido** — não há como alguém esquecer o COALESCE e
  cobrar errado
- **Evento sem cardápio não fica sem nada para vender.** A resolução é
  em cascata, dentro de `fn_itens_do_cardapio`: o cardápio escolhido →
  o `padrao` da organização → o catálogo ativo inteiro. O último degrau
  é o que mantém o comportamento de quem nunca abrir a tela de cardápios
- **Um cardápio padrão por organização** (`uq_cardapio_padrao`), e
  marcar um novo **desmarca** o anterior. O índice é a garantia; o
  desmarcar é a cortesia, senão o organizador leva erro de banco por ter
  marcado uma caixa
- **Item de cardápio só aceita produto da MESMA organização** —
  `fn_valida_item_do_cardapio`. O RLS não fecha essa porta: a conferência
  de chave estrangeira roda com os privilégios do dono da tabela e
  enxerga a base inteira. Mesma porta lateral que `fn_valida_lote_do_pedido`
- **Tirar o produto do catálogo tira do cardápio** (CASCADE), mas **não**
  apaga a venda: `lotes.produto_id` é SET NULL e o lote guarda nome e
  preço próprios. O cardápio é o presente; o lote vendido é o passado
- **O cardápio aplicado ao evento vira LOTE** (migration 35), porque o
  lote é quem vende desde a migration 23: ele tem estoque, o ingresso
  aponta para ele, o balcão lê e o relatório soma. `lotes.cardapio_id`
  marca quem nasceu da aplicação — ela mexe só nos dela e **nunca** toca
  em lote criado à mão
- **A aplicação não mexe em lote já vendido.** Quem comprou a R$ 12
  comprou a R$ 12. Item vendido que sai do cardápio é DESATIVADO, não
  apagado. A tela mostra quantos foram **preservados**: sem esse número,
  quem sobe o preço acha que subiu para todos
- **`eventos.vende_produtos` espelha no `ativo` dos lotes do cardápio.**
  É assim que a chave geral vale no checkout sem checagem nova:
  `fn_criar_pedido_online` já recusa lote inativo desde a migration 24
- **O catálogo de produtos é da ORGANIZAÇÃO, não do evento.** A mesma
  cerveja aparece no festival de julho e na final de novembro; amarrar
  ao evento obrigaria a redigitar o cardápio a cada edição. O grupo é
  texto livre com sugestão — ao contrário do cargo da comissão, aqui a
  taxonomia é de cada organizador e lista fechada seria camisa de força
- **Na venda de balcão a taxa é zero.** A plataforma recebe e repassa
  (decisão do cliente), mas isso vale para a venda online, que passa por
  gateway. No balcão o organizador recebeu em dinheiro e a plataforma não
  intermediou nada. O modelo de taxa nasce com o gateway, não antes

### Ergonomia no celular (fase 1 da auditoria de dezembro/2026)

O sistema é operado no telefone em dia de jogo. Estas regras valem para
toda tela nova:

- **44 px é o piso de todo alvo de toque.** É o mínimo das diretrizes da
  Apple, e fica abaixo dos 48 dp do Material. O piso mora em três
  lugares, e é de lá que ele se propaga: `Botao` (`min-h-11`),
  `classeEntrada` (campos e seletores) e `classeAcao`
- **`classeAcao` é o comando discreto** — o "programar", "súmula",
  "remover" que vivem dentro de uma linha. Eles eram texto puro de
  16 px: metade do que um dedo acerta. A aparência continua sendo
  texto sem moldura; o que muda é a área clicável, com `-mx-2`
  devolvendo o respiro ao layout para o comando não empurrar os vizinhos
- **Tabela rola dentro do próprio contêiner, nunca a página.** Toda
  `<table>` vai dentro de `<div className="overflow-x-auto">`. Sem isso
  o cabeçalho sai de vista e o texto some pela direita quando o dedo
  desliza
- **Grid de formulário sempre com variante responsiva.**
  `grid-cols-3` sem `sm:` dá campo de 90 px e rótulo em quatro linhas
- **Rádio e caixa de seleção medem 13 px e isso não é defeito**, desde
  que estejam dentro de um `<label>` — o alvo é o rótulo. Auditoria que
  mede só o `<input>` acusa falso positivo. Fora de um `<label>` é
  defeito, e o `<label>` precisa de nome: envolver a caixa num rótulo
  vazio dá 44 px ao dedo e nada a quem ouve a página — nesse caso o
  `aria-label` vai no `<input>`

### Alvo, cabeçalho e tira de abas (fase 4 da auditoria do painel)

- **O piso de 44 px vale nas DUAS medidas.** `classeAcao` tinha só
  `min-h-11`, e a altura é mesmo o que falta na maioria dos casos — um
  texto de uma linha tem largura de sobra. Rótulo curto não tem: "✕",
  "QR", "Sair", 🗑 ficavam entre 12 e 41 px. `min-w-11` e
  `justify-center` moram em `classeAcao`, e o `justify-center` só
  aparece quando a largura mínima é maior que o conteúdo
- **Toda tela tem exatamente uma `<h1>`, e ela é da TELA.** `Cartao
  titulo` emite `<h2>`: titular por ele deixa o documento começando no
  segundo nível. As seções dentro de `Competicao` são exceção — lá o
  `<h1>` é da competição e vem do contêiner. A Ajuda mora nos dois
  lugares, então o invólucro de página dela fica no `App`, não dentro
  dela
- **`<h1>` escondido não é `<h1>`.** O login titulava pelo painel
  lateral `hidden lg:flex` — no celular, onde ele mais é usado, não
  havia nível 1 nenhum. Quem titula é o que existe nas duas larguras
- **Tira de abas quebra linha.** Uma tira que não cabe não encolhe: ela
  empurra o DOCUMENTO, e a barra de navegação do rodapé, que é
  `inset-x-0`, vai junto — a tela passa a rolar de lado por causa de um
  componente que nem é o culpado aparente. `flex-wrap` nas três tiras
  do painel (ADM, Estatísticas, Configurações)
- **`ListaOuTabela` não serve toda tabela.** Serve tabela de NÚMEROS —
  classificação, suspensões, clientes. Não serve tabela com texto e um
  botão por linha (Base de atletas, Equipe da conta): o componente não
  tem lugar para ação dentro da linha. Essas continuam com rolagem
  dentro do cartão, de propósito. A fase 3 escreveu que a adoção "é
  mecânica a partir daqui" — não é
- **O marcador do celular vale para toda linha de jogo**, não só o
  `Confronto`: a linha da Central ao vivo e o cabeçalho da Súmula
  empilham abaixo de 640 px. No cabeçalho da Súmula o escudo do
  visitante volta a vir ANTES do nome (`order-first sm:order-none`) —
  o espelho do computador desalinha os escudos quando as equipes ficam
  uma sobre a outra

### O tablet (fase 5 da auditoria do painel)

- **Grade com `lg:` precisa de `md:`.** O painel tinha `sm:` 117 vezes,
  `lg:` 45 e **`md:` nenhuma**: entre 640 e 1023 px o tablet recebia o
  que foi desenhado para o telefone. O degrau existe porque a área de
  conteúdo do tablet em RETRATO é a mesma do computador a 1024 px —
  **720 px contra 753** —, já que a lateral de 240 px consome lá o que o
  tablet perde de janela. Não é analogia: reaplicar as regras `lg:` a
  partir de 768 px deu zero transbordo nas onze telas medidas
- **O degrau DESCE, não duplica.** `lg:grid-cols-4` vira
  `md:grid-cols-4`, não `md:grid-cols-4 lg:grid-cols-4` — `md:` é
  `min-width`, já vale no computador
- **Duas grades ficaram em `lg:` de propósito**, e o porquê está no
  código: a **lista de competições** (`Painel.tsx`), porque a célula é
  nome livre + cidade + selo e 331 px lê melhor que 220; e o **painel de
  marca do login**, que é identidade visual, não ergonomia
- **A lateral NÃO volta antes de 1024 px.** Em retrato ela custaria 240
  px da tabela de jogos e da classificação — que é o que o organizador
  lê no tablet — para comprar uma navegação que a barra já dá. Quem
  muda de tamanho é a **barra**: 4 slots no telefone, 8 no tablet
- **O limite da barra é estado, não CSS.** Dava para emitir oito slots e
  esconder quatro com `hidden md:flex`, mas `atualNaBarra` decide se o
  "Mais" acende e a resposta difere nas duas larguras — o tablet
  mostraria dois itens acesos. `useTablet()` em `MenuLateral.tsx`, no
  padrão de `matchMedia` que `lib/tela-acesa.ts` já usa; o painel é SPA,
  não há hidratação para desencontrar
- **Rótulo de barra se mede no `<span>` da barra, não por canvas.** Com
  o "Mais" são 9 slots, 84 px cada, **76 px de rótulo** depois do
  `px-1`. A estimativa por `measureText` errou 2 px e deixou passar
  "Equipe da conta" (78) — o corte só apareceu na captura de tela. Seis
  rótulos precisam de `curto` por esta medida
- **O portal não entra nesta fase.** `globals.css` tem um único
  breakpoint para cima (640 px) e `.miolo` com `max-width: 960px`: o
  portal é uma coluna de leitura, e a única troca de forma (lista ↔
  tabela) está no lugar certo. Diferente das fases 1 a 4, esta é só do
  painel

### O diálogo e o foco (fase 6 da auditoria — parte 1)

A especificação executável tem **uma** regra de teclado —
`if (e.key==='Escape') closeModal()`, `ApitoFut.html:4575` — e o painel
não a cumpria. As quatro regras abaixo são de todo diálogo novo, no
painel e no portal.

- **Diálogo não se escreve à mão.** No painel ele é o `Modal`
  (centrado) ou a `Folha` (sobe do rodapé); os dois chamam
  `lib/dialogo.ts`. Eram três cópias do mesmo `fixed inset-0
  bg-black/40` com véu que fecha e `stopPropagation` no miolo, e cada
  cópia esquecia uma coisa diferente. O portal tem o SEU
  `lib/dialogo.ts`, cópia de propósito — a régua viaja, o código não,
  como a fase 4 do portal registrou
- **São cinco coisas, não uma.** Esc fecha, a rolagem de trás trava, o
  foco ENTRA no primeiro controle, fica PRESO (Tab no último volta ao
  primeiro) e VOLTA a quem abriu. Medido antes: ao abrir "Configurar
  fases" o foco ficava no `<body>` e eram **20 Tabs** pelo menu, atrás
  do véu, escurecido e inalcançável pelo mouse, para chegar ao primeiro
  controle do modal — e mais 9 controles depois dele
- **`Botao` emite `type="button"` por padrão.** São 213 botões no
  painel e quinze declaravam `type`; dentro de um `<form>`, um
  `<button>` sem `type` É submit. Sem este padrão, envolver qualquer
  tela num `<form>` faria "Cancelar", "editar" e "✕" enviarem o
  formulário. É o pré-requisito do Enter enviar, e é seguro: os dois
  `type="submit"` que existem são explícitos
- **O link de pular é o primeiro focável da página**, visível só com
  foco, e o `<main>` leva `id="conteudo"` e `tabIndex={-1}` — sem o
  `tabIndex` o foco não pousa num elemento não focável e o link "pula"
  sem levar o foco junto. Eram 17 Tabs até o conteúdo; agora é 1 Tab e
  Enter. **O portal não ganha um**: são 7 focáveis na página inteira, e
  um atalho para pular seis abas seria ruído

E duas que só a medição acha:

- **Quem decide se um controle é alcançável é `checkVisibility`, não
  `getComputedStyle`.** O conteúdo de um `<details>` FECHADO tem
  `display` e `visibility` normais e `getBoundingClientRect` de
  491×44 — e `focus()` nele é um no-op silencioso. Era o primeiro
  "focável" da ficha do atleta do portal: o foco não entrava no diálogo
  e a prisão do Tab apontava para um elemento inalcançável, sem erro
  nenhum nos dois casos. `summary` entra na lista pelo mesmo motivo: é
  por ele que o teclado abre o `<details>`
- **O foco entra de forma SÍNCRONA, não em `requestAnimationFrame`.** O
  efeito do React já roda depois do commit, então o painel está no DOM
  ali. O quadro à frente só adiava — e numa aba em segundo plano o
  navegador engasga o rAF, então o foco entrava tarde ou não entrava.
  Aparecia como intermitência na primeira abertura depois de recarregar
- **O efeito do diálogo NÃO depende de `aoFechar`.** Quase todo chamador
  passa arrow inline, que é função nova a cada render do pai: na lista
  de dependências, o efeito se desmontava e remontava a cada render — e
  a limpeza devolve o foco a quem abriu, ou seja, ARRANCAVA o foco de
  dentro do diálogo. A ficha do atleta do portal busca na base ao abrir:
  a resposta chegava e quem estava digitando o nome voltava para o campo
  de busca. `aoFechar` vive numa ref

### O Enter envia (fase 6 da auditoria — parte 2)

O painel tinha 166 campos de digitação e o Enter enviava em **duas**
telas; o portal, 40 campos e **nenhuma**. A conversão é mecânica, e as
regras abaixo são o que a medição mostrou que não é.

- **A classe vai NO `<form>`, não num `<div>` dentro dele.** `<form>` é
  `display:block`: inserir um nível entre o pai `grid`/`flex` e os
  campos desmonta o layout. Troca-se o elemento, não se acrescenta um
- **Um `<form>` por BLOCO de ação, não por tela.** Configurações,
  Evento, Tabela e Campos e árbitros têm vários "Salvar"
  independentes; um form por tela faria o Enter num campo disparar o
  salvar errado
- **O botão que mora no rodapé do `Modal` entra por `form=`**, não por
  um `<form>` em volta: o rodapé é prop do componente, fora de
  `children`, e envolver os dois exigiria um `<form>` dentro do `Modal`
  que nem todo diálogo quer. Vale para "Configurar fases", para a
  decisão do empate e para a ficha do atleta do portal, onde `.corpo` e
  `<footer>` são irmãos que o `globals.css` estiliza
- **`<form>` aninhado é HTML inválido, então a busca continua no
  `onKeyDown`** — a base de atletas dentro da inscrição (`Atletas.tsx`,
  `FormularioDeAtleta.tsx`). O `e.preventDefault()` **antes** do
  `aoProcurar()` é o que impede que procurar na base inscreva o atleta
  pela metade
- **`<button>` cru sem `type` dentro de um `<form>` É submit, e o
  primeiro em ordem de documento vira o botão padrão do Enter.** Treze
  deles estavam nessa situação depois da conversão — e no "Configurar
  fases" o primeiro era o **🗑 de excluir fase**: o Enter apagaria a
  primeira fase em vez de salvar. `Botao` já emite `type="button"`
  desde a parte 1; `<button>` cru precisa declarar
- **Quem confere isso é o DOM, não o texto do arquivo.** A varredura
  por linha mente: a tag de abertura de um botão em JSX tem cinco
  linhas, o `type=` pode estar em qualquer uma, e um componente
  definido depois de um `<form>` no arquivo não está dentro dele.
  `[...form.elements].filter(e => e.type === 'submit')` na página
  aberta responde a pergunta certa — foi assim que os treze
  apareceram
- **Campo que é FILTRO não vira formulário** — Ajuda, Clientes, Admin,
  a base de atletas, o ajuste de coluna extra da classificação. Eles
  refazem a lista a cada tecla: não há o que enviar, e o Enter no meio
  de uma grade de células não tem destino óbvio
- **O leitor de código de barras USB do portão e do balcão digita e
  manda Enter.** Era `onKeyDown`, virou submit de verdade, e **não
  confere `ocupado`**: numa fila com duas catracas, engolir a leitura
  calado é pior que duas requisições

### Empate no mata-mata tem DUAS saídas

- **Encerrar um mata-mata empatado exige uma decisão explícita**:
  `penaltis` **ou** `empateAceito: true` no corpo de
  `POST /painel/jogos/:id/encerrar`. Corpo vazio continua respondendo
  400 de propósito — era ele que impedia encerrar um mata-mata empatado
  por esquecimento do cliente, e o defeito a consertar era a tela sem
  saída, não a proteção
- **Encerrado empatado, a vaga da fase seguinte fica vazia.**
  `trg_avanca_mata_mata` já previa isso (`ELSE NULL`, migration 13): sem
  vencedor não há quem promover. A tela diz isso **na opção**, não
  depois — o organizador descobriria na fase que não começa. Quem passa
  se define por `PATCH /painel/jogos/:id/confronto`
- **Nenhuma das duas é o padrão.** Pênalti é o caso do mata-mata de jogo
  único; empate encerrado é o do jogo de ida e o do chaveamento decidido
  fora do sistema. Marcar uma responderia pelo organizador
- **Quem sabe que o jogo é de mata-mata é o servidor**
  (`jogo.mataMata`, em `GET /painel/jogos/:id/lances`), não quem abriu a
  tela: a **Central ao vivo** monta o jogo com `fase: null`, e era por
  ali que a mesa abria o jogo — a pergunta feita no cliente aparecia
  vindo da tabela e sumia vindo da Central
- **O gatilho NÃO apaga a vaga de um jogo que já foi disputado**
  (migration 36). O `NULL` de `fn_avanca_mata_mata` é para reabrir — ali
  esvaziar é o certo, senão o vencedor antigo fica na fase seguinte. Com
  o empate encerrado ele passou a cair sobre finais já jogadas: numa
  competição em produção apagou a equipe de uma final 4×2. Destino fora
  de `agendado`/`adiado`, ou com escalação ou lance, fica como está.
  **Promover vencedor continua sobrescrevendo** — a guarda é contra
  apagar, não contra corrigir quem passou
- **PREENCHER vaga vazia não é TROCAR equipe.** `definirConfronto`
  tratava as duas como uma coisa só e recusava fora de
  `agendado`/`adiado` ou com qualquer lance. Trocar merece isso — tirar
  a equipe deixa os lances dela órfãos. Preencher não tira ninguém, não
  mexe em lance, e o placar é derivado dos lances: vale em qualquer
  status
- **Mas o jogo sabe quem jogou.** `jogo_escalacoes.time_id` e
  `jogo_eventos.time_id` guardam isso: havendo registro de uma equipe
  naquele lado, só ela entra na vaga. Sem pista nenhuma (todos os lances
  são do outro lado — gol contra faz isso), qualquer equipe inscrita
  entra
- **Jogo encerrado abre na súmula** ("corrigir súmula →") e tem **"↺
  Reabrir partida"**. A rota existia desde sempre sem nenhuma tela
  chamando, e a `Timeline` já aceitava correção depois do apito — o
  caminho é que não existia. Reabrir não toca nos lances; limpa os
  pênaltis, e o aviso só fala neles quando existem

### Modo de campo na Central ao vivo

- **Os botões de lance saem da categoria, não do código.** `LANCES_NUCLEO`
  (gol, pênalti, escanteio, substituição) sempre; o resto conforme
  `categoria_campo_sumula`, que o organizador liga em Configurações →
  "Campos da súmula". Eram seis fixos no código: 12 lances habilitados
  não tinham botão, e os dois cartões — que **não** são de núcleo —
  apareciam mesmo desligados, para a API recusar depois. O protótipo já
  filtrava assim (`VIEWS.operar`)
- **Falha fechada**: se a configuração não carregar, caem só os quatro de
  núcleo, com aviso. Botão que a API vai recusar é pior que botão a menos
- **O vocabulário de lances mora num lugar só** (`lib/dominio.ts`), e
  **nenhum ícone se repete**: no modo de campo o ícone é o que o polegar
  mira e o rótulo é pequeno — 🎯 em "pênalti" e em "finalização certa"
  punha dois botões idênticos a um palmo um do outro. `assistencia` não é
  botão: ela é lançada junto com o gol, nunca sozinha
- **`escanteio` e `substituicao` estão nas duas listas** — são núcleo e
  têm interruptor em "Campos da súmula" que não desliga nada, porque a
  API os aceita sem consultar a categoria. O protótipo faz igual.
  `sumula.spec.ts` **prende** essa lista: um terceiro tipo não entra
  nessa condição sem alguém decidir
- **O modo de campo é preferência do APARELHO** (`localStorage`), não da
  conta: o mesmo organizador usa o notebook na secretaria e o telefone na
  beira do campo. Sem nada gravado, nasce ligado abaixo de 640 px
- **No celular, o que aparece abaixo do que já está na tela não
  aparece.** O formulário do lance era renderizado DEPOIS da cronologia:
  tocar em "⚽ Gol" abria-o fora da vista e parecia que o toque não
  pegara. Por isso a `Folha` — que já existia dentro do `MenuLateral`,
  saiu para `componentes/Folha.tsx` e ganhou Esc e travamento da rolagem
  de trás
- **Equipe por botão, não por `<select>`.** São sempre duas; o `<select>`
  nativo abre a roda do sistema para escolher entre duas opções. O atleta
  vai por grade de camisas, com busca acima de 20
- **A tela não apaga enquanto o jogo corre** (`lib/tela-acesa.ts`,
  `navigator.wakeLock`), e o pedido é **repetido no
  `visibilitychange`**: o navegador solta o lock sozinho ao esconder a
  aba. Onde a API não existir, silêncio — não há aviso útil a dar sobre
  algo que o operador não pode resolver

### O portal é outra aplicação (fase 1 da auditoria do portal)

As três fases da auditoria foram do **painel**. `Confronto`,
`ListaOuTabela`, `Vazio`, `Esqueleto` e o anel de foco vivem em
`apps/painel/` e **o portal não herda nada disso** — ele é Next, com
`apps/portal/app/globals.css` próprio. Corrigir o painel não corrige o
portal; vale conferir as duas pontas.

- **O piso de 44 px do portal mora em `globals.css`**, nas regras
  `button`, `.aba`, `.cat`, `.subaba`, `.abas-equipe button` e
  `.voltar` — não há componente onde concentrá-lo como no painel. Alvo
  novo no portal entra por uma dessas, ou nasce pequeno
- **`--tinta2` é `#475569`, não `#64748b`.** O slate-500 passava sobre
  branco (4,76:1) e reprovava sobre os cinzas em que mais aparece: 4,34
  em `.rodada` e **3,86** na pílula do horário do jogo — que é o dado
  mais lido da tabela. Medir contraste só sobre branco engana
- **O anel de foco do portal tem duas cores**: a da competição em
  geral, e **branco dentro de `.faixa`** — lá o fundo É a cor da
  competição, e um anel da mesma cor sumiria
- **Navegação do portal é `<nav aria-label>` com `aria-current`**, nas
  três faixas: abas, categorias e subabas de estatística. As subabas já
  faziam certo e as duas maiores não — o padrão existia no arquivo sem
  ter sido aplicado

### A cor da competição carrega texto (fase 3 da auditoria do portal)

- **Três variáveis saem de `corPrimaria`, e cada regra escolhe pela
  exigência que tem** (`apps/portal/lib/cor.ts`): `--cor` é a escolha do
  organizador e só serve de enfeite — véu de fundo, borda, realce;
  `--cor-forte` é fundo que recebe texto branco (faixa, botão, categoria
  ativa) e traço de interface (anel de foco); `--cor-tinta` é a cor
  virando TEXTO, sobre o véu de 12% dela mesma da aba ativa
- **Escurece só na renderização, e só o necessário.** O valor gravado no
  banco não muda — é escolha do organizador (RF003). Cinco das dez cores
  da paleta saem de lá idênticas; o pior caso é a âmbar, 22% para servir
  de fundo. Trocar a paleta resolveria o futuro e não o passado
- **São duas derivadas porque são duas exigências.** Uma só, a mais
  exigente, escureceria a faixa do azul e do vermelho, que já passavam —
  e mudar a aparência de competição publicada é o custo desta fase;
  cobrá-lo de quem não devia nada seria gratuito
- **Dentro da faixa, texto branco é branco.** As legendas eram brancas a
  85% de opacidade, e hierarquia feita de contraste rebaixado é
  exatamente o defeito que esta fase conserta. A hierarquia vem do
  tamanho da letra — e o alvo de 4,5:1 é contra o branco cheio, então
  qualquer opacidade abaixo de 1 reprovaria de novo
- **Véu de pílula é preto, não branco.** `.pill` era `#fff3` sobre a cor,
  com texto branco: clarear o fundo de um texto branco é andar para o
  lado errado, e dava 3,2 a 4,0 mesmo com a cor já escurecida. Era o
  pior contraste do portal
- **O padrão de `:root` é o verde já ajustado** (`#12873d`), não o
  `#16a34a` do assistente: o verde é a cor padrão de quem não escolhe
  nada, e ele próprio reprovava (3,30). Página que esqueça de injetar as
  variáveis cai numa que passa

### Estrutura e estados vazios do portal (fase 4 da auditoria do portal)

- **O portal tem o seu `Vazio`** (`apps/portal/componentes/Vazio.tsx`),
  e não é o do painel: o painel é Tailwind, o portal é `globals.css`. A
  régua viaja, o código não. Diferença de propósito, e é por isso que
  quase nenhuma chamada passa `acao`: quem lê o portal é o público, e
  quase nada do que falta é ação dele — o "próximo passo" aqui é
  normalmente **quando aquilo muda**
- **"Escalação não divulgada" eram quatro respostas numa frase.** Não
  três, e não incluindo a privacidade: com a competição em `publicada`
  a API devolve `escalacoes: null`, o cartão nem é desenhado e o 🔒
  responde no lugar. As coladas eram jogo que não começou (vai encher),
  jogo encerrado sem lançamento (não vai), W.O. e cancelado (não houve
  escalação). `CronologiaVazia`/`EscalacaoVazia` decidem pelo
  `jogo.status` — e o W.O. é o que mais engana, porque tem placar sem
  nenhum lance
- **Nome de equipe não aceita artigo antes.** "do {equipe}" sai errado
  metade das vezes — "do União FC" e "do Associação Atlética" não levam
  o mesmo —, e o nome é texto livre do organizador. O nome entra em
  posição de sujeito
- **`ListaOuTabela` entrega o `vazio` como veio**, sem embrulhar em
  `<p>`: um `Vazio` dentro de um parágrafo é `<div>` dentro de `<p>`, e
  o navegador "conserta" fechando o parágrafo antes da hora
- **A linha do jogo mora num componente só**
  (`componentes/LinhaDoJogo.tsx`), usado pela página de abas e pela da
  categoria. Eram duas — o mesmo par de páginas das duas classificações
  —, e a segunda era uma cópia antiga, sem escudo e **sem a linha de
  data, hora e campo**
- **Abaixo de 360 px a linha do jogo e o confronto da faixa empilham.**
  Em 320 px o cartão oferece 286 px para uma linha que pede 300, e nome
  de equipe não trunca: transborda. Divergência consciente do
  `Confronto` do painel — lá os gols ficam na linha de cada equipe,
  porque são dois números no markup; aqui o placar é UMA pílula, e
  separá-la exigiria emitir a linha do jogo duas vezes no HTML. A
  pílula fica à direita, centrada; o mandante é a linha de cima, como é
  o lado esquerdo acima de 360 px
- **A media query do empilhamento vem DEPOIS das regras que ela
  sobrescreve.** `.jogo .lado` aparece duas vezes em `globals.css` (a
  segunda dá `display:flex`), e com a mesma especificidade quem vence é
  quem vem por último — a regra dentro do `@media` não ganha por estar
  num media query
- **O detalhe do jogo tem `<h1>` e trilha de dois degraus.** Era a
  única página do portal sem cabeçalho de nível 1, e o caminho de volta
  era um link só com o nome da competição ali como texto, sem ser
  clicável. Os **destinos não mudaram**: `/{slug}/{categoriaId}`
  continua tendo quem a alcance
- **`var(--cor)` nunca vira texto, nem em style inline.** A fase 3
  repontuou as regras do `globals.css` para `--cor-tinta`, mas quatro
  links das telas de dinheiro escreviam a cor no style do elemento —
  3,30:1 do verde padrão sobre branco. Link de ação em meio ao texto
  entra por `.link-cor`, que carrega a cor certa e o piso de 44 px

### A classificação do portal (fase 2 da auditoria do portal)

- **`ListaOuTabela` do portal é tabela no computador e LISTA no
  celular**, e a troca é CSS (`globals.css`, 640 px), não JavaScript:
  o portal é SSR, uma resposta só serve as duas larguras. As duas
  formas saem no HTML e uma fica `display: none` — que é também o que
  faz o leitor de tela anunciar apenas a visível
- **Rolar de lado não era o conserto.** No computador a tabela rola
  (`overflow-x: auto`), porque `.cartao` é `overflow: hidden` e uma
  classificação de treze colunas cortaria ali. No celular rolar não
  responde "quem está na frente": comparar o 2º com o 7º exige as duas
  pontas ao mesmo tempo
- **Na lista, a sigla precisa de legenda falada.** Quem explica "SG" é
  o `<th>`, que a lista não tem — e corte de CSS não esconde nada de
  quem ouve a página, então a tabela cortada era, para o leitor de
  tela, melhor que uma lista de siglas soltas. Cada número leva o nome
  por extenso em `.so-leitor` e a sigla visível sai com `aria-hidden`
- **A linha de apoio separa por espaço, não por ponto.** Com as treze
  colunas ligadas ela quebra em duas linhas, e o `·` de `span +
  span::before` ficava pendurado no fim da primeira — parecendo que o
  número seguinte sumiu, que é o medo que esta fase existe para
  desfazer. `display: flex` + `gap` quebra o item inteiro
- **A classificação do portal mora num componente só**
  (`componentes/Classificacao.tsx`), usado pela página de abas e pela
  página da categoria. Eram duas montagens da mesma tabela, e já
  haviam divergido: a das abas fixava dez colunas e **ignorava
  `colunasVisiveis`** — liga que escondia "gols contra" via a coluna no
  portal, e liga que ligava cartões, aproveitamento ou coluna extra não
  via nenhum deles. Pior com a regra de que só se desempata por coluna
  visível: o portal exibia como critério de ordenação uma coluna que a
  categoria tinha tirado da conta
- **`criteriosDesempate` vira a linha "Ordem da tabela"**, uma vez por
  categoria e fora do cartão — os critérios são da categoria, não do
  grupo. A API já os mandava, **já filtrados pelas colunas visíveis**, e
  o portal descartava. `ASC` vira "(menor)", senão a lista diria que
  quem tem mais cartão fica na frente

### Estrutura e teclado (fase 3 da auditoria)

- **`ListaOuTabela` vira lista abaixo de 640 px.** Cada coluna declara o
  PAPEL que tem na lista: `inicio` (a ponta esquerda), `principal` (o
  nome, que corta com reticências), `fim` (o número que decide) e
  `apoio` (o resto, numa linha menor). Quem monta a tela decide o que é
  essencial — em classificação são pontos, em artilharia são gols.
  Rolar de lado não resolvia: a pergunta "quem está na frente" exige ver
  as duas pontas ao mesmo tempo
- **Foco visível é regra global** em `index.css`, com `:focus-visible` e
  não `:focus` — o anel aparece para quem navega por teclado e não a
  cada clique. A auditoria encontrou **10 de 10 controles sem nenhum
  indicador**: o Tailwind remove o contorno do navegador e nada o
  substituía fora dos campos
- **`prefers-reduced-motion` é respeitado globalmente**, na mesma folha
- **`LARGURA_DO_CAMPO` substitui `!w-NN`.** A exclamação aparecia porque
  `classeEntrada` começa com `w-full` e, no Tailwind, a ordem das
  classes não decide quem vence. Classe montada por interpolação
  (`sm:w-${n}`) **não funciona**: o Tailwind lê o código-fonte para
  saber que CSS gerar, e não enxerga a string montada
- **`Esqueleto` no lugar de "Carregando…".** O problema do texto não é
  feiura, é o SALTO: uma linha vira dez quando os dados chegam, às vezes
  debaixo do dedo que já descia para tocar

### Navegação e confronto no celular (fase 2 da auditoria)

- **`MenuLateral` tem duas formas.** No computador, a lateral de sempre.
  No celular, **barra inferior fixa** com até quatro destinos + "Mais",
  que abre o menu inteiro numa folha. A grade que quebrava linha resolvia
  o problema de esconder item e criava o de enterrar a tela: eram 420 px
  de parede antes do conteúdo, em toda navegação
- **Quem monta o menu declara os `destaques`** — é decisão de produto,
  não palpite do componente. Sem eles, a barra cai nos quatro primeiros
  da lista. `ItemDoMenu.curto` existe porque o slot tem ~75 px: "Meus
  campeonatos" vira "Campeonatos", não "Meus camp…"
- **Toda tela com barra inferior precisa de `pb-20`/`pb-24`**, senão o
  último cartão fica embaixo dela
- **`Confronto` é o componente do jogo**, e tem duas formas pelo mesmo
  motivo. Em linha acima de 640 px; abaixo, um MARCADOR — equipes
  empilhadas, gols numa coluna à direita, vencedor em negrito. A linha
  com `min-w-52` dos dois lados não cabia em 375 px e quebrava com o
  placar colado no mandante
- **`Vazio` diz três coisas**: o que não há, por quê, e o próximo passo.
  O modelo é a Central ao vivo ("Nenhuma partida agendada. Gere a tabela
  de jogos primeiro"). `acao` é opcional: há vazio sem próximo passo
  nesta tela
- **`BarraDeAcao` só aparece quando há o que salvar**, e só no celular.
  Barra sempre presente vira paisagem e deixa de ser vista. Fica em
  `bottom-14`, encaixada acima da barra de navegação
- **Cabeçalho com título e ações empilha abaixo de 640 px** — no `Cartao`
  e nos cabeçalhos de rodada. Dividindo a linha com dois botões, o título
  cai numa coluna de 60 px e "Tabela de jogos" vira três linhas

E as que vieram das telas:

- **A tela do portão é um semáforo, não um formulário.** Três respostas —
  entra, não entra, já entrou —, faixa colorida ocupando a tela e frase
  pronta para ler em voz alta. Nenhum caminho responde 404 ou 409: quem
  está no portão não lê código HTTP. O resultado rola para a tela
  sozinho, senão quem digita o código (campo no fim do cartão) não vê a
  resposta no celular
- **A digitação manual não é plano B escondido.** Câmera exige https,
  permissão e lente limpa. O campo fica sempre visível e aceita o link
  inteiro colado — quem lê o QR com a câmera nativa recebe uma URL
- **O leitor ignora o mesmo código por 15 s.** São oito quadros por
  segundo: segurar o celular sobre o ingresso daria a primeira leitura
  "liberado" e a segunda "já entrou" — e o operador leria a segunda
- **A câmera usa o detector nativo quando existe** (`BarcodeDetector`) e
  o `jsQR` quando não. O Safari do iPhone não tem o nativo, e iPhone no
  portão não é hipótese remota. O `jsQR` entra por `import()` dinâmico:
  são 45 kB que o painel inteiro baixaria por causa de uma tela
- **A página do evento não tem botão "Comprar".** A compra on-line
  depende do gateway, que é a etapa seguinte; a página diz isso com
  todas as letras em vez de oferecer um botão que abre tela inexistente

## Visibilidade do portal público

O `status` da competição governa o que aparece:

| status | portal |
|---|---|
| `em_criacao` | invisível ao público |
| `publicada` | tabela de jogos e classificação; **nenhum nome de atleta** |
| `em_andamento` / `encerrada` | tudo, inclusive escalações e tempo real |

Essa regra é sensível — nomes de menores de idade não podem vazar antes da hora.
Ao mexer no portal, verifique as três camadas de proteção que existem no protótipo.

## Convenções

- Nomes de tabelas e colunas em **português, snake_case, plural nas tabelas**
- PKs `uuid` com `gen_random_uuid()`
- Timestamps `timestamptz`, colunas `criado_em` / `atualizado_em`
- Imagens vão para storage de objetos; o banco guarda só o **caminho**
  (`/uploads/…`), nunca a URL absoluta — trocar o domínio da API não pode
  invalidar escudo já enviado. `apps/api/src/arquivos/` faz a ida e a volta,
  e decide o tipo pelos **bytes**, nunca pelo nome ou Content-Type declarado
- Senhas com **scrypt** do `node:crypto` (`apps/api/src/auth/senha.ts`) — cumpre o
  papel de bcrypt/argon2 (KDF memory-hard, baseline OWASP) sem dependência nativa;
  o formato `scrypt$N$r$p$salt$hash` carrega os parâmetros junto. O seed traz o hash
  real da senha `demo`
- Token de sessão: HMAC-SHA256 via `node:crypto` (`auth/token.ts`), segredo em
  `AUTH_SEGREDO` — trocar por valor forte fora de desenvolvimento

## Stack definida (30/07/2026)

| Camada | Escolha |
|---|---|
| Runtime | **Node 24 LTS** (suporte até abr/2028) |
| Backend | **NestJS 11** + TypeScript, **Prisma 7** sobre **PostgreSQL 18** |
| Painel administrativo | **React 19 + Vite 8 + Tailwind 4** (SPA — fica atrás de login, SEO irrelevante) |
| Portal público | **Next.js 16 (App Router)** — SSR, para SEO por competição e domínio próprio |

O portal resolve a competição por **host** (`competicoes.dominio_personalizado`) ou por
**slug** (`apitofut.com/{slug}`); esse mapeamento vive no middleware do Next. É o motivo
da escolha do Next para essa camada — o painel não precisa disso.

Versões travadas no estável atual: o projeto é greenfield, então começar majors atrás
seria débito técnico de partida. Decisões que foram descartadas e por quê:

- **Node 20** — fora de suporte desde 30/04/2026, sem patches de segurança.
- **Prisma 5** — anterior ao PostgreSQL 17/18; não suporta o banco escolhido.
- **SPA puro para tudo** — conflita com o requisito de SEO do portal público.

### Regra crítica: o SQL é a fonte da verdade, o Prisma apenas lê

O schema é *database-first*: triggers, views, checks, `citext` e RLS. O Prisma **não
expressa nada disso** no `schema.prisma`. Portanto:

- Mudança de schema = nova migration SQL em `db/`; **nunca** `prisma migrate dev`.
- Depois de alterar o SQL, rode `prisma db pull` para regenerar os tipos do client.
- O `schema.prisma` é artefato **gerado** — não editar à mão.

### Armadilhas do Prisma neste modelo (já conhecidas)

- **Placar volta desatualizado após gravar um lance.** Quem recalcula é o trigger
  `fn_recalcula_placar`, que roda depois; o objeto devolvido pelo Prisma traz o valor
  antigo. Sempre reler o jogo após inserir/editar/remover um evento.
- **Tempo real (RF020) não passa pelo Prisma.** `LISTEN/NOTIFY` exige uma conexão `pg`
  dedicada, separada do pool — implementado em `src/realtime/realtime.service.ts`,
  que escuta o canal `apitofut_jogo` e repassa por SSE. O payload do NOTIFY não
  carrega dado de atleta por desenho (ver `db/07-realtime.sql`).
- **O RLS está ativo** (migration 06). A aplicação conecta como `apitofut_app`, que
  não é superuser — `apitofut` é o dono e ignora RLS, use só em migrations. Sem
  `app.current_org` definido o banco entrega apenas competições públicas; para o
  painel, use `PrismaService.comOrganizacao(orgId, fn)` — ele aplica o
  `SET LOCAL` na transação e **todas as consultas devem usar o `tx` recebido**;
  qualquer consulta fora dele sai por outra conexão, sem contexto. Um `SET`
  solto vazaria para o próximo request do pool.
- **Login atravessa o RLS por fresta controlada**: `fn_busca_usuario_login` é
  SECURITY DEFINER (migration 08) porque o login acontece antes de existir
  contexto. Nunca abra a tabela `usuarios` ao papel da aplicação.
- **Views precisam de `security_invoker`.** Sem isso rodam com os privilégios do
  dono e devolvem linhas que o RLS deveria esconder. As três já estão marcadas.
- Views (`v_classificacao`, `v_estatisticas_atleta`, `v_atletas_fora_faixa`) são
  somente leitura no Prisma.

## Estrutura do código

Monorepo com npm workspaces (`apps/*`), sem ferramenta extra:

```
apps/api/          NestJS — a única app existente hoje
  prisma.config.ts   URL de conexão do CLI (o Prisma 7 tirou `url` do schema)
  prisma/schema.prisma  GERADO por `prisma db pull` — não editar
  src/prisma/        PrismaService com driver adapter (obrigatório no Prisma 7)
  src/ordem-dos-jogos.ts  em que ordem a tabela é lida — painel E portal; puro
  src/competicoes/   visibilidade.ts concentra a regra de status
  src/admin/         área do ADM: só frestas SECURITY DEFINER, nunca comOrganizacao
  src/arquivos/      upload e entrega de imagens; tipo detectado pelos bytes
                     corpo-cru.ts é compartilhado com o upload da equipe
  src/convite/       área da equipe: rotas abertas, código no cabeçalho
  src/painel/ficha-atleta.ts  campos que a categoria pede; puro, sem Prisma
  src/carteirinha/   credencial da arbitragem por QR; nunca devolve documento
  src/painel/sumula-impressa.ts  HTML da súmula em branco; não conhece Prisma

  src/painel/inscricao-paga.ts(.service/.controller)  inscrição cobrada da
                     equipe (RF035). Mesmo `pedidos` dos ingressos
  src/painel/premiacoes.ts       RF024, puro; empate volta como empate
  src/painel/csv.ts              exportações; BOM e `;` por causa do Excel pt-BR
  src/painel/arte.ts             artes de divulgação (RF033); puro, devolve SVG
                                 — quem rasteriza para PNG é o painel
  src/eventos/       eventos e ingressos (RF035): venda, QR e portão
    codigo.ts        o código do ingresso; alfabeto sem caractere ambíguo
    taxa.ts          espelho de fn_precifica_pedido, só para a tela; puro
    documento.ts     CPF/CNPJ com dígito verificador; o gateway exige
    asaas.ts         cliente do gateway. CARTÃO NUNCA PASSA POR AQUI:
                     quem paga no cartão vai à página do próprio Asaas
    checkout.ts(.service/.controller)  compra on-line e webhook
    email.ts         envio do ingresso; NÃO leva o QR dentro (e-mail não
                     renderiza SVG) — leva o código e o link
    clientes.service.ts  a base de clientes; CONSULTA sobre pedidos,
                     não uma tabela nova
    produtos.service.ts  o CATÁLOGO da conta (ficha de consumo)
    cardapios.service.ts o cardápio: recorte do catálogo com preço próprio;
                     a cascata cardápio → padrão → catálogo mora no banco
    dia-do-evento.ts que dia é hoje NO FUSO DO EVENTO — o servidor é UTC
    portaria.service.ts  a leitura do portão; responde sempre o mesmo formato
    balcao.service.ts    a leitura do balcão; responde O QUE entregar
apps/painel/       React 19 + Vite 8 + Tailwind 4 — SPA do organizador
  src/lib/api.ts     cliente autenticado; token em sessionStorage
  src/lib/dominio.ts vocabulário do protótipo (STATUS, CORES, FASES…) e o
                     dos LANCES: ícone, rótulo, rótulo curto e cor, num lugar só
  src/lib/tela-acesa.ts  wake lock do modo de campo + a preferência do aparelho
  src/componentes/ui.tsx  Botao, Alerta, Cartao, Campo + `classeEntrada` e
                     `classeAcao`: é daqui que sai o piso de 44 px
  src/lib/arte.ts    SVG da API → PNG pelo canvas do navegador (RF033)
  src/lib/leitor-qr.ts  câmera → código: BarcodeDetector quando existe, jsQR
                     quando não (o Safari do iPhone não tem o nativo)
  src/componentes/Confronto.tsx    o jogo: linha no computador, marcador no celular
  src/componentes/ListaOuTabela.tsx  tabela no computador, lista no celular
  src/componentes/Esqueleto.tsx    carregamento com a forma do que vai chegar
  src/componentes/Vazio.tsx        o estado vazio: o que falta e o próximo passo
  src/componentes/BarraDeAcao.tsx  confirmação fixa no celular, só quando há o que salvar
  src/componentes/Folha.tsx        a folha que sobe do rodapé: menu "Mais" e lance
  src/componentes/Escudo.tsx       escudo + nome; sem imagem, iniciais coloridas
  src/componentes/Timeline.tsx     cronologia da súmula, com correção de lance;
                     recolhe aos 3 últimos no modo de campo
  src/componentes/MenuLateral.tsx  navegação por seções, como o protótipo
                     (duas: a global da conta e a da competição aberta).
                     Em tela estreita QUEBRA LINHA — rolar na horizontal
                     escondia item, e Eventos/Portão repetem no menu da
                     competição porque a global some lá dentro
  src/telas/         Login · Painel · Wizard · Competicao (menu lateral) · Admin
                     Equipes · Atletas · Tabela · Sumula · Classificacao ·
                     Estatisticas · Suspensoes · Estrutura · Configuracao ·
                     Categorias · AoVivo · BaseDeAtletas · RankingGeral ·
                     ConfigurarFases (modal da tabela de jogos) ·
                     Inscricoes (RF035 — cobrança da equipe, por categoria) ·
                     Eventos/Evento, Portao, Clientes, Produtos e Cardapios
                     (RF035) —
                     telas da CONTA, fora do menu da competição
apps/portal/       Next.js 16 (App Router) — portal público SSR
  lib/api.ts         cliente dos endpoints públicos (o portal nunca autentica)
  lib/cor.ts         a cor da competição virando fundo e tinta que passam
  componentes/Classificacao.tsx  a classificação: a das abas E a da categoria
  componentes/ListaOuTabela.tsx  tabela no computador, lista no celular
  componentes/LinhaDoJogo.tsx    a linha do jogo: marcador empilhado < 360 px
  componentes/Vazio.tsx          o vazio do portal: o que falta e o que muda
  proxy.ts           domínio próprio: host → slug por rewrite (Next 16 renomeou
                     middleware.ts para proxy.ts). `/api`, `/ajuda`, `/c`,
                     `/e` e `/i` não levam prefixo: não são da competição
  app/[slug]/        competição em abas (?aba=&cat=) · [categoriaId]/[jogoId] detalhe
  app/[slug]/inscricao/  área da equipe (client component, noindex) — abas
                     por categoria; FormularioDeAtleta desenha a ficha que
                     a categoria configurou, com busca na base única
  app/c/[comp]/[atleta]/ validação da carteirinha (destino do QR, noindex)
  app/e/[slug]/      página pública do evento (RF035); indexável
  app/i/[codigo]/    o ingresso do comprador: QR grande, noindex. Sem e-mail,
                     documento ou valor — quem tem o link abre
  app/e/[slug]/Comprar.tsx  a compra (RF035 fase 2). NÃO SOMA NADA: pergunta
                     o total ao /preview, porque a taxa fixa é por pedido
  app/p/[pedidoId]/  acompanhamento da compra; pergunta de 4 em 4 s se o
                     pagamento caiu e para assim que o pedido se resolve
  AoVivo.tsx         client component: EventSource no feed SSE + router.refresh()
```

```bash
npm run api:dev     # sobe a API em http://localhost:3000
npm run portal:dev  # sobe o portal em http://localhost:3001 (exige a API de pé)
npm run painel:dev  # sobe o painel em http://localhost:5173 (proxy /api → 3000)
npm run db:pull     # reintrospecta o banco após mudar o SQL
npm run db:reset    # down -v + up, reaplica todas as migrations
npm test            # suíte completa (exige docker compose up -d)
```

Dependências do Next com CVE herdada (`postcss`, `sharp`) são fixadas por
`overrides` no package.json da raiz — se o `npm ls` marcar "invalid", é só o
aviso de que a versão instalada difere da faixa pedida pelo Next, de propósito.

Endpoints públicos devem montar a resposta com lista explícita de campos, nunca
devolver a entidade do Prisma direto — `organizacao_id` e `criado_por` são internos.

## Antes de qualquer deploy

- **Segredos**: `POSTGRES_PASSWORD`, `APITOFUT_APP_PASSWORD` e `AUTH_SEGREDO` têm
  padrões de desenvolvimento no repositório. Defina os três por ambiente — a API
  recusa subir em produção com o `AUTH_SEGREDO` de exemplo ou com menos de 32
  caracteres, e o `db/10-senha-app.sh` avisa no log quando a senha do papel da
  aplicação segue a padrão.
- Medir o RLS com `EXPLAIN` em competição grande: as políticas em cascata são
  legíveis, mas podem pedir `organizacao_id` materializado nas tabelas netas.

## Ao trabalhar neste projeto

- **Toda mudança visível ao usuário atualiza o MANUAL no mesmo commit.**
  O acervo vive em `apps/api/src/manual/topicos.ts` e é servido a painel e
  portal por `GET /manual`. Funcionalidade nova pede tópico novo; regra
  alterada, tela renomeada ou fluxo mudado pedem revisão do tópico
  existente — inclusive o campo `palavras`, que é como o usuário encontra.
  Manual desatualizado é pior que manual ausente: ensina errado com ar de
  autoridade. `apps/api/src/manual.spec.ts` confere que todo destino
  aponta para tela que existe, mas não consegue conferir se o texto ainda
  é verdade — isso é responsabilidade de quem mexe.
- **Toda mudança relevante atualiza `docs/SISTEMA.md` no mesmo commit** — nova
  migration, endpoint, tela, decisão de arquitetura ou item que sai da lista de
  pendências. O documento serve para retomar o projeto sem reconstruir o
  contexto; desatualizado, ele passa a atrapalhar em vez de ajudar.
- Rode o protótipo no navegador antes de reimplementar uma tela
- Mudança de schema = nova migration, nunca editar `01-schema.sql` retroativamente
- Regra nova de negócio: avalie se cabe no banco (constraint/trigger) antes de pôr só no código
