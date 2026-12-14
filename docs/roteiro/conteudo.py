# -*- coding: utf-8 -*-
"""Conteúdo do roteiro de teste do ApitoFut."""

INTRO = [
    ("O que é este documento",
     "Um roteiro para percorrer o ApitoFut de ponta a ponta, do cadastro da conta "
     "ao encerramento da competição. Cada passo diz <b>o que fazer</b> e <b>o que "
     "esperar</b>. Onde o resultado for diferente do descrito, anote — é justamente "
     "isso que o teste procura."),
    ("Como usar",
     "Siga na ordem. As etapas dependem umas das outras: não dá para lançar um gol "
     "sem antes ter jogo, equipe e atleta. Marque o quadradinho de cada passo que "
     "se comportou como esperado."),
    ("Quanto tempo leva",
     "Cerca de 2 horas fazendo com calma. Dá para parar e retomar: nada se perde "
     "entre sessões."),
    ("O que anotar quando algo der errado",
     "Três coisas, nesta ordem: (1) em que passo você estava; (2) o que você fez, "
     "exatamente; (3) o que apareceu na tela, de preferência com print. "
     "\"Não funcionou\" não é reportável; \"no passo 8.3, cliquei em Gerar tabela e "
     "apareceu erro 500\" é."),
]

ENDERECOS = [
    ("Painel do organizador", "apitofutpainel-production.up.railway.app",
     "Onde você administra tudo. Exige login."),
    ("Portal público", "apitofutportal-production.up.railway.app",
     "O que a torcida e as equipes veem. Não exige login."),
]

AVISOS = [
    "Este é um ambiente de <b>testes</b>. Pode errar à vontade — nada aqui é oficial.",
    "Os dados que você criar ficam salvos. Use nomes que deixem claro que são teste "
    "(ex.: “Copa Teste João”), para não confundir com competição de verdade.",
    "Em qualquer tela do painel há o menu <b>Ajuda</b>. Se travar, escreva a dúvida "
    "lá antes de me perguntar — parte do teste é justamente descobrir se a ajuda "
    "responde.",
]

ETAPAS = [
    {
        "n": 1,
        "titulo": "Criar sua conta",
        "objetivo": "Verificar que conta nova nasce bloqueada e depende de liberação.",
        "passos": [
            ("Abra o painel e clique em <b>“Primeiro campeonato? Criar conta”</b>.",
             "Aparece um formulário pedindo nome, e-mail, organização e senha."),
            ("Preencha com dados de teste. Use uma senha de pelo menos 8 caracteres.",
             "Senha com menos de 8 caracteres deve ser recusada, com mensagem clara."),
            ("Envie o cadastro.",
             "Mensagem dizendo que o cadastro foi enviado e aguarda liberação do "
             "administrador. <b>Você NÃO entra no sistema.</b> Isso é o correto."),
            ("Tente entrar com esse e-mail e senha.",
             "O acesso é recusado. A conta ainda está pendente."),
            ("Peça ao administrador para liberar sua conta.",
             "Ele entra em Administração do sistema › Usuários, encontra você no "
             "topo da lista e clica em “Liberar acesso”."),
            ("Entre novamente.",
             "Agora entra e cai no Painel do Organizador, com os contadores zerados."),
        ],
        "observar": "Repare que a mensagem de senha errada é igual à de e-mail "
                    "inexistente. É proposital: evita que alguém descubra quais "
                    "contas existem testando e-mails.",
    },
    {
        "n": 2,
        "titulo": "Criar o campeonato",
        "objetivo": "Criar a competição e suas categorias pelo assistente.",
        "passos": [
            ("No Painel do Organizador, clique em <b>“+ Criar novo campeonato”</b>.",
             "Abre o assistente, pedindo os dados da competição."),
            ("Preencha nome, temporada, cidade/estado e datas de início e fim.",
             "A cidade vem de uma lista (não é campo livre). Digitar parte do nome "
             "filtra os municípios."),
            ("Escolha uma cor para a competição — de preferência uma clara, "
             "como a âmbar ou o laranja.",
             "Ela é a cor do portal público depois. No portal, a faixa do topo "
             "aparece com ela <b>escurecida o quanto for preciso</b> para o texto "
             "branco ser legível; a cor que você escolheu continua gravada e é a "
             "que aparece nos detalhes. Metade da paleta é clara demais para "
             "receber texto branco crua."),
            ("Crie <b>duas categorias</b>. Sugestão: uma “Sub-13” com formato de "
             "grupos + mata-mata e 8 equipes; outra “Sub-15” com 4 equipes.",
             "Cada categoria pede tipo, gênero, modalidade, formato e número de "
             "equipes."),
            ("Conclua.",
             "Volta ao painel com o campeonato listado, marcado como "
             "<b>“Em criação”</b>."),
        ],
        "observar": "Use “Sub-13” e “Sub-15” com esse formato de nome. O sistema "
                    "reconhece o padrão “Sub-N” e passa a conferir a idade dos "
                    "atletas mais adiante no roteiro.",
    },
    {
        "n": 3,
        "titulo": "Conferir que o campeonato ainda é invisível",
        "objetivo": "Validar a regra de visibilidade antes de publicar.",
        "passos": [
            ("Abra o campeonato e vá em <b>Visão geral</b>. Anote o endereço público "
             "que aparece ali (algo como <i>/copa-teste-joao</i>).",
             "A tela avisa que “o portal só abre depois de publicar”."),
            ("Abra esse endereço no portal, numa aba anônima.",
             "<b>Página não encontrada.</b> Isso é o correto: enquanto está “Em "
             "criação”, o sistema não confirma nem que a competição existe."),
        ],
        "observar": "Essa regra existe porque a maioria das categorias tem menores "
                    "de idade. Nome de atleta não pode aparecer antes da hora.",
    },
    {
        "n": 4,
        "titulo": "Configurar uma categoria",
        "objetivo": "Ver como a configuração muda o que o sistema pede adiante.",
        "passos": [
            ("Dentro do campeonato, vá em <b>Configurações</b> e escolha a Sub-13.",
             "Quatro abas: Regras, Classificação e súmula, Inscrições e Ficha do atleta."),
            ("Na aba <b>Regras</b>, ligue a suspensão automática. Deixe 3 amarelos = "
             "1 jogo de suspensão.",
             "Os campos aceitam a alteração."),
            ("Na aba <b>Ficha do atleta</b>, marque <b>Pedir</b> para Foto, Número da "
             "camisa e Data de nascimento. Marque <b>Obrigatório</b> só para a data.",
             "O “obrigatório” só fica disponível se “pedir” estiver marcado."),
            ("Na aba <b>Inscrições</b>, coloque limite de 12 atletas e 3 membros de "
             "comissão. Deixe ligado “permite inscrever”.",
             "Aceita os valores."),
            ("Clique em <b>Salvar configuração</b>.",
             "Confirmação de que salvou. <b>Antes de salvar</b>, um selo âmbar "
             "“alterações não salvas” fica visível ao lado do botão."),
            ("Agora teste a proteção: mude alguma coisa e, <b>sem salvar</b>, troque "
             "de categoria no seletor do topo.",
             "O sistema pergunta se você quer descartar as alterações. Cancele."),
            ("Salve e clique em <b>“Replicar para as outras”</b>.",
             "A configuração é copiada para a Sub-15. Se houver alteração não salva, "
             "o sistema recusa e pede para salvar antes."),
        ],
        "observar": "O que você marcou na Ficha do atleta define exatamente quais "
                    "campos vão aparecer no cadastro de atleta. Guarde isso — vamos "
                    "conferir na etapa 6.",
    },
    {
        "n": 5,
        "titulo": "Cadastrar equipes",
        "objetivo": "Os dois caminhos: pelo painel e pelo link de convite.",
        "passos": [
            ("Vá em <b>Equipes</b> e cadastre uma equipe manualmente. Dê um escudo "
             "(qualquer imagem PNG ou JPG até 2 MB) e escolha as duas categorias.",
             "A equipe aparece na lista com o escudo. Sem escudo, ela apareceria com "
             "as iniciais sobre uma cor."),
            ("Tente enviar um arquivo que não seja imagem, renomeado para .png.",
             "É recusado. O sistema confere os bytes do arquivo, não a extensão."),
            ("Na mesma tela, copie o <b>link de convite</b> da competição.",
             "É um endereço terminado em <i>/inscricao</i>."),
            ("Abra o link numa aba anônima (simulando o responsável pela equipe).",
             "Abre a área de inscrição, mesmo com a competição “Em criação” — este "
             "fluxo funciona antes de publicar, de propósito."),
            ("Cadastre uma segunda equipe por ali: nome, responsável, telefone, "
             "escudo, cor do uniforme e as categorias.",
             "A <b>cor do uniforme principal é obrigatória</b>; a secundária só se "
             "houver. Ao concluir, aparece um <b>código de 6 caracteres</b>."),
            ("<b>Anote esse código.</b> Feche a aba e abra o link de novo.",
             "Com o código, você volta para a área daquela equipe. Sem ele, não."),
            ("Tente entrar com um código inventado.",
             "Recusado."),
        ],
        "observar": "São duas credenciais diferentes: o <b>link</b> só permite criar "
                    "equipe (é o que se distribui); o <b>código</b> permite mexer "
                    "naquela equipe específica. Nenhuma equipe alcança o elenco de outra.",
    },
    {
        "n": 6,
        "titulo": "Cadastrar atletas",
        "objetivo": "Ficha configurável, limite de elenco e aviso de idade.",
        "passos": [
            ("Na área da equipe (aba da Sub-13), clique em <b>Inscrever atleta</b>.",
             "O formulário mostra <b>exatamente os campos que você marcou na etapa "
             "4</b>: nome, foto, data de nascimento e nº da camisa. Não mostra CPF, "
             "RG nem os outros."),
            ("Tente salvar sem a data de nascimento.",
             "Recusado, dizendo qual campo falta — era o que você marcou como "
             "obrigatório."),
            ("Preencha com uma data de nascimento <b>de 2012</b> (fora da faixa da "
             "Sub-13) e salve.",
             "Aparece um <b>aviso</b> dizendo o ano esperado. O botão muda para "
             "“Inscrever mesmo assim”. Confirmando, a inscrição passa. É aviso, "
             "não bloqueio."),
            ("Tente uma data com ano inválido, como <b>0218</b>.",
             "<b>Recusado.</b> Ano fora da faixa 1900–ano atual não passa."),
            ("Cadastre mais 5 ou 6 atletas com datas corretas para a categoria.",
             "Aparecem na lista com número e nome. Quem está fora da faixa fica marcado."),
            ("Na aba <b>Comissão técnica</b> da mesma categoria, adicione um Treinador.",
             "O cargo é uma <b>lista fechada</b>: Treinador, Comissão técnica, "
             "Diretoria, Médico(a)/Enfermeiro(a). Não é campo livre."),
            ("Troque para a aba da <b>Sub-15</b>.",
             "Elenco e comissão são <b>outros</b>, independentes. Cada categoria tem "
             "os seus e o seu limite."),
            ("Volte ao painel, vá em <b>Atletas</b> e escolha a Sub-13.",
             "Os atletas cadastrados pela equipe aparecem aqui."),
            ("Cadastre um atleta pelo painel usando a <b>busca na base</b>: digite "
             "parte do nome de um atleta já cadastrado.",
             "Ele é encontrado e reaproveitado — o sistema não cria um segundo cadastro."),
        ],
        "observar": "Se você tentar inscrever o mesmo atleta em duas equipes "
                    "diferentes da mesma competição, o sistema recusa e diz por qual "
                    "equipe ele já está inscrito.",
    },
    {
        "n": 7,
        "titulo": "Cobrar a inscrição das equipes",
        "objetivo": "A equipe só entra depois de acertar — e você pode liberar na mão.",
        "passos": [
            ("Vá em <b>Inscrições</b>, escolha a <b>Sub-13</b> e repare na lista.",
             "Todas as equipes aparecem como <b>confirmadas</b>: a categoria ainda "
             "não cobra nada, que é como o sistema sempre funcionou."),
            ("Em <b>Valor da inscrição</b>, digite <b>3,00</b> e salve.",
             "<b>Recusado</b>, dizendo que o meio de pagamento não cobra menos de "
             "R$ 5,00. A recusa acontece aqui e não na hora de cobrar — descobrir "
             "depois deixaria a equipe com um erro de gateway na tela."),
            ("Agora digite <b>150,00</b>, deixe <i>Cobrar por: equipe</i> e salve.",
             "Salvo, com um aviso de que <b>quem já está confirmado continua "
             "confirmado</b>. Mudar o preço não revisita quem já entrou."),
            ("Cadastre uma equipe nova nesta categoria (pelo painel ou pelo link "
             "de convite).",
             "Ela entra em <b>Inscrição pendente</b>, não em confirmadas."),
            ("Vá em <b>Tabela de jogos</b> e tente gerar a tabela da Sub-13.",
             "<b>Recusado</b>, e a mensagem <b>diz o nome</b> da equipe pendente. "
             "Gerar sem ela pareceria funcionar — o erro só apareceria com a equipe "
             "no campo, sem jogo marcado."),
            ("Volte a Inscrições e clique em <b>Cobrar</b> na equipe pendente. "
             "Confira a conta antes de preencher.",
             "Mostra <b>R$ 150,00 + R$ 15,00 de taxa = R$ 165,00</b>. A taxa é da "
             "plataforma e vai por cima: a liga recebe o valor cheio."),
            ("Preencha nome, e-mail e um <b>CPF inválido</b> (ex.: 111.111.111-11) "
             "e gere a cobrança.",
             "<b>Recusado</b> antes de criar qualquer coisa. O documento é "
             "conferido com dígito verificador."),
            ("Corrija para um CPF válido e gere a cobrança Pix.",
             "A linha passa a mostrar <b>aguardando R$ 165,00</b>, o código "
             "<b>copia e cola</b> num campo que dá para selecionar, e um link para "
             "a página de pagamento. É isso que você manda para o responsável."),
            ("Clique em <b>Cancelar cobrança</b>.",
             "A cobrança some e a equipe volta a oferecer <b>Cobrar</b> e "
             "<b>Liberar</b>. O Pix é apagado também no banco — ninguém paga uma "
             "cobrança cancelada."),
            ("Clique em <b>Liberar</b>, escolha <i>Pagou em dinheiro</i> e confirme.",
             "A equipe passa para <b>confirmadas</b> com a etiqueta do motivo. "
             "O motivo é obrigatório: é ele que explica, meses depois, por que "
             "aquela equipe entrou sem pagar pelo sistema."),
            ("Tente a mesma liberação entrando como <b>secretaria</b>.",
             "Ela <b>não vê</b> a tela de Inscrições. Cadastrar equipe é uma coisa; "
             "dispensar pagamento é decisão de dinheiro."),
            ("Volte à <b>Tabela de jogos</b> e gere a tabela.",
             "Agora passa: não há mais ninguém pendente."),
        ],
        "observar": "Liberar na mão <b>não</b> gera pedido nenhum — o dinheiro não "
                    "passou pela plataforma, então não aparece no relatório de "
                    "repasse. Já a cobrança por Pix confirma a inscrição sozinha "
                    "assim que o pagamento cai, sem você precisar voltar aqui.",
    },
    {
        "n": 8,
        "titulo": "Gerar a tabela de jogos",
        "objetivo": "Montar os confrontos e programar as partidas.",
        "passos": [
            ("Antes, complete as equipes: a Sub-13 precisa das 8 que você definiu no "
             "assistente (ou reduza o número de equipes da categoria enquanto ainda "
             "não há tabela).",
             "Enquanto faltar equipe, o sistema avisa."),
            ("Vá em <b>Tabela de jogos</b>, escolha a Sub-13 e clique em "
             "<b>Gerar tabela</b>.",
             "Abre um diálogo com duas opções: <b>Com programação</b> (o sistema "
             "distribui datas e horários sozinho, a partir da data que você informar) "
             "e <b>Somente confrontos</b> (você programa depois, jogo a jogo)."),
            ("Antes de confirmar, repare em <b>Confrontos da fase de grupos</b>: "
             "como a Sub-13 tem dois grupos, o sistema pergunta se o jogo é "
             "<b>dentro do grupo</b> ou <b>grupo contra grupo</b>.",
             "Com dois grupos ele não pergunta <i>quem</i> enfrenta <i>quem</i> — "
             "A × B é a única resposta possível. A explicação embaixo dos botões "
             "muda conforme a escolha."),
            ("Deixe em <b>Dentro do grupo</b>, escolha um dos dois modos de "
             "programação e confirme.",
             "Os confrontos da fase de grupos aparecem organizados por rodada — e os "
             "jogos do mata-mata aparecem com o <b>rótulo da vaga</b> (“1º Grupo A”, "
             "“Vencedor Semifinal 1”), ainda sem equipe."),
            ("Gere a tabela de novo, agora marcando <b>Grupo contra grupo</b> "
             "(confirme a substituição).",
             "Toda equipe do grupo A enfrenta todas as do B, e <b>nenhuma</b> joga "
             "contra alguém do próprio grupo. Nenhuma equipe aparece duas vezes na "
             "mesma rodada. O jogo cruzado não mostra “Grupo A” nem “Grupo B” no "
             "cabeçalho — ele é dos dois."),
            ("Abra a <b>Classificação</b> da Sub-13.",
             "Continua <b>separada por grupo</b>, com as equipes de cada um na sua "
             "tabela. O que define o grupo da equipe é a inscrição dela, não o jogo."),
            ("Em <b>Categorias</b>, crie uma categoria de teste com <b>3 grupos</b>, "
             "vincule 6 equipes a ela e abra <b>Gerar tabela → Grupo contra "
             "grupo</b>.",
             "Com três grupos aparece o quadro <b>Quem enfrenta quem</b>, já "
             "preenchido com A × B e C × A — porque todo grupo precisa enfrentar "
             "algum outro."),
            ("Clique em <b>remover</b> no cruzamento C × A.",
             "Aparece em vermelho <b>“O grupo C ficaria sem jogo nenhum”</b> e o "
             "botão <b>Gerar tabela</b> fica desabilitado. Grupo de fora é grupo "
             "cujas equipes chegariam ao campo sem partida marcada."),
            ("Tente <b>mudar o formato ou o número de equipes</b> da categoria agora, "
             "em Categorias.",
             "<b>Recusado</b>, porque a tabela já existe. Mudar deixaria a tabela "
             "incoerente."),
            ("Vá em <b>Campos e árbitros</b> e cadastre um campo e um árbitro.",
             "Ficam disponíveis para escalar."),
            ("Volte à tabela e clique em <b>programar</b> num jogo: informe data, "
             "horário e o <b>local</b>. Se você gerou <i>com programação</i>, os jogos "
             "já vêm com data e hora — aproveite para <b>trocar</b> a de um deles.",
             "O local é a lista dos campos que você cadastrou. O jogo passa a "
             "mostrar 📍 com o campo embaixo da data. \"Local a definir\" é uma "
             "escolha válida — e é também como se desmarca um campo já escolhido."),
            ("Tente excluir o campo que acabou de escalar.",
             "<b>Recusado</b>: campo em uso não é excluído, para não esvaziar o local "
             "de jogos já programados."),
            ("Imprima a súmula de um jogo.",
             "Sai o elenco inscrito das duas equipes e a comissão técnica, em branco, "
             "para a arbitragem preencher em campo."),
            ("Clique em <b>arte</b>, ao lado de \"súmula\", num jogo já programado.",
             "Baixa um PNG 1080×1350 com logo e nome da competição, as duas equipes, "
             "categoria, data, horário e local — pronto para postar. Equipe sem "
             "escudo aparece com o círculo de iniciais."),
            ("No cabeçalho cinza da rodada, clique em <b>arte da rodada</b>.",
             "Uma imagem só com todos os jogos daquela rodada."),
            ("Programe <b>três jogos da mesma rodada</b> para o mesmo dia, "
             "mas fora de ordem: o último da lista às 9h, o primeiro às 11h "
             "e o do meio às 13h.",
             "A lista <b>se reordena sozinha</b>: o das 9h passa para a "
             "frente. A tabela é lida na ordem em que vai ser jogada, não na "
             "ordem do sorteio."),
            ("Abra o <b>portal público</b> da competição, aba Tabela, e "
             "compare com o painel.",
             "A <b>mesma ordem</b>: o jogo das 9h na frente. Painel, portal, "
             "arte da rodada, súmula impressa e CSV mostram os jogos na "
             "ordem em que acontecem."),
            ("Programe a <b>3ª rodada</b> para uma data anterior à da 2ª (que "
             "você deixa sem data).",
             "A 3ª rodada passa a aparecer antes da 2ª, e a 2ª — sem data — "
             "vai para o fim. A rodada nunca se parte em dois blocos."),
            ("Procure o botão <b>reorganizar</b> no cabeçalho de uma rodada.",
             "<b>Não existe ainda.</b> Mexer em confronto sorteado nasce "
             "desligado."),
            ("Vá em <b>Configurações → Regras</b> e ligue "
             "<b>“Permitir alterar confrontos gerados automaticamente”</b>. "
             "Volte à Tabela de jogos.",
             "Agora cada rodada tem <b>🔀 reorganizar</b>. A opção é por "
             "categoria: a outra categoria continua sem ela."),
            ("Clique em <b>reorganizar</b> na 1ª rodada e, no primeiro jogo, "
             "troque o visitante por uma equipe que está em outro jogo da "
             "mesma rodada.",
             "As duas <b>trocam de lugar</b>. Nenhuma equipe entra, nenhuma "
             "sai, e ninguém fica jogando duas vezes no mesmo dia."),
            ("Repare no aviso em amarelo antes de salvar.",
             "Se o novo confronto já acontece em outra rodada, a tela diz "
             "qual. O rodízio marca cada dupla uma vez só — rearranjando, "
             "alguma se enfrenta duas vezes e outra nenhuma."),
            ("Salve e confira a tabela.",
             "Os confrontos da rodada mudaram; as datas e os horários que "
             "você já tinha programado continuam onde estavam."),
            ("Encerre um jogo de uma rodada (operando a súmula) e tente "
             "<b>reorganizar</b> aquela rodada.",
             "O botão <b>some</b> naquela rodada: rearranjar reescreveria o "
             "que já aconteceu em campo."),
        ],
    },
    {
        "n": 9,
        "titulo": "Publicar e conferir o portal",
        "objetivo": "Ver a diferença entre “publicada” e “em andamento”.",
        "passos": [
            ("Em <b>Visão geral</b>, mude o status para <b>Publicada</b>.",
             "Confirmação da mudança."),
            ("Abra o endereço público numa aba anônima.",
             "Agora a competição aparece: tabela de jogos e classificação. "
             "<b>Nenhum nome de atleta em lugar nenhum.</b>"),
            ("Procure as escalações e a lista de atletas no portal.",
             "Não estão disponíveis. É o correto neste status."),
            ("Volte ao painel e mude o status para <b>Em andamento</b>.",
             "Confirmação."),
            ("Recarregue o portal.",
             "Agora aparecem as escalações e os elencos."),
            ("De volta à <b>Visão geral</b>, role até o fim e escreva alguns "
             "artigos no campo <b>Regulamento</b>, um por linha. Salve.",
             "Aviso de que o regulamento já vale no portal."),
            ("Recarregue o portal, na aba <b>Tabela de jogos</b>.",
             "O regulamento aparece abaixo dos confrontos, com as quebras de "
             "linha preservadas — um artigo por linha."),
            ("Volte, apague tudo do campo e salve de novo.",
             "A seção <b>some</b> do portal; não fica um título “Regulamento” "
             "com nada embaixo."),
        ],
        "observar": "Essa é a regra mais sensível do sistema. Se você conseguir ver "
                    "nome de atleta com a competição apenas “Publicada”, isso é um "
                    "defeito grave — reporte imediatamente.",
    },
    {
        "n": 10,
        "titulo": "Operar um jogo ao vivo",
        "objetivo": "Lançar os acontecimentos e ver o placar se formar.",
        "passos": [
            ("Antes de ir ao jogo, ponha a janela na largura de um "
             "<b>tablet</b> (cerca de 800 px) — ou abra o painel no iPad, em "
             "pé.",
             "A barra de navegação do rodapé passa a mostrar <b>oito "
             "destinos</b>, não quatro, e os cartões de número ficam "
             "<b>quatro por linha</b>. O tablet em pé tem a mesma largura "
             "útil que o computador: não é para receber a tela do telefone."),
            ("Estreite a janela do navegador até a largura de um celular — ou "
             "abra o painel no telefone — e vá em <b>Central ao vivo</b>.",
             "Na lista de partidas as duas equipes ficam <b>uma sobre a outra</b>, "
             "com o placar numa pílula à direita, e o botão de operar ocupa a linha "
             "inteira. Nada fica fora da tela: esta é a tela usada em pé, na beira "
             "do campo."),
            ("Escolha um jogo da Sub-13.",
             "Abre a tela de operação, com as duas equipes e seus elencos. No "
             "celular o cabeçalho também é um <b>marcador</b>: equipes empilhadas à "
             "esquerda, placar à direita, escudos alinhados. E o <b>modo de "
             "campo</b>, no alto da tela, já vem <b>ligado</b>: os lances são "
             "blocos grandes, não pílulas."),
            ("Inicie o jogo.",
             "O cronômetro começa a correr e o jogo passa a “ao vivo”. Deixe o "
             "telefone parado um minuto: a tela <b>não apaga</b> enquanto o jogo "
             "está correndo e o modo de campo está ligado."),
            ("Lance um <b>gol</b> para a equipe mandante, escolhendo o autor.",
             "O formulário <b>sobe do rodapé</b>, sob o seu dedo — não lá embaixo, "
             "depois da cronologia. A equipe se escolhe por escudo e o atleta pelo "
             "número da camisa. O placar muda para 1 a 0 <b>sozinho</b>: você não "
             "digita o placar em lugar nenhum, ele é calculado a partir dos "
             "lances."),
            ("Lance um gol com <b>assistência</b>.",
             "A assistência é escolhida junto com o gol, e o sistema não deixa "
             "escolher o próprio autor do gol como assistente."),
            ("Lance um <b>gol contra</b>.",
             "O ponto vai para o lado <b>adversário</b>."),
            ("Lance um <b>escanteio</b>.",
             "É o único lance que não pede atleta."),
            ("Lance um <b>cartão amarelo</b> para um atleta.",
             "Aparece na cronologia."),
            ("Lance um <b>cartão vermelho</b> para outro atleta.",
             "Aparece na cronologia, e o expulso <b>continua</b> na súmula desta "
             "partida — ele estava em campo, foi por isso que foi expulso. A punição "
             "vale a partir do próximo jogo."),
            ("Abra o portal público numa outra aba, no jogo em questão.",
             "O placar aparece atualizado, <b>sem precisar recarregar a página</b>."),
            ("Desligue o <b>modo de campo</b> no alto da tela.",
             "Volta a tela de computador: lances em pílulas, formulário no corpo "
             "da página e a cronologia inteira. A escolha fica gravada <b>neste "
             "aparelho</b> — o telefone da beira do campo e o computador da "
             "secretaria não precisam concordar."),
            ("Vá em <b>Configurações › Classificação e súmula</b>, desligue "
             "“cartão amarelo”, ligue “desarme” e salve. Volte à operação.",
             "O botão de amarelo <b>some</b> e o de desarme <b>aparece</b>. Os "
             "botões de lance são os que a categoria pede — gol, pênalti, "
             "escanteio e substituição estão sempre lá, porque sem gol e pênalti "
             "não haveria placar. Religue o amarelo antes de seguir."),
            ("Encerre o jogo.",
             "O placar final é registrado e o jogo sai de “ao vivo”."),
        ],
    },
    {
        "n": 11,
        "titulo": "Corrigir um erro de lançamento",
        "objetivo": "Ver o que pode e o que não pode ser corrigido.",
        "passos": [
            ("Na cronologia do jogo, edite um gol e troque o autor.",
             "Aceita a troca."),
            ("Tente alterar o <b>minuto</b> do lance.",
             "<b>Não é permitido.</b> Minuto e período são imutáveis depois do "
             "registro — se o momento está errado, apague o lance e lance de novo."),
            ("Apague um gol.",
             "O placar <b>volta</b> ao valor anterior, sozinho."),
            ("Apague o cartão amarelo que você lançou.",
             "Se ele tivesse gerado suspensão, ela é desfeita junto."),
        ],
    },
    {
        "n": 12,
        "titulo": "Classificação e suspensões",
        "objetivo": "Conferir os cálculos e as travas de configuração.",
        "passos": [
            ("Encerre mais 2 ou 3 jogos com placares diferentes.",
             "Cada um vai alimentando a classificação."),
            ("Abra <b>Classificação</b> na Sub-13.",
             "As equipes aparecem ordenadas. <b>Todas as inscritas aparecem</b>, "
             "inclusive as que ainda não jogaram, zeradas."),
            ("Vá em Configurações › Classificação e súmula e <b>esconda a coluna "
             "“saldo de gols”</b>. Salve e volte à classificação.",
             "A coluna some — <b>e também sai dos critérios de desempate</b>. Não dá "
             "para desempatar por algo que a tabela não mostra."),
            ("Abra a classificação <b>no portal</b>, na mesma categoria.",
             "A coluna sumiu lá também: o portal mostra as colunas que a categoria "
             "configurou, não um conjunto fixo. E a linha <b>“Ordem da tabela”</b>, "
             "abaixo dos grupos, já não cita o saldo de gols."),
            ("Ainda no portal, estreite a janela do navegador até a largura de um "
             "celular — ou abra o endereço no telefone.",
             "A tabela vira <b>lista</b>: posição, equipe e os pontos em destaque à "
             "direita, com os demais números numa linha embaixo. "
             "<b>Nenhuma coluna fica de fora</b> — confira que gols contra e saldo "
             "de gols continuam legíveis."),
            ("Ainda na janela estreita, vá à aba <b>Tabela de jogos</b> e estreite "
             "mais um pouco, abaixo de 360 px de largura.",
             "A linha do jogo vira <b>marcador</b>: as duas equipes empilhadas, "
             "mandante em cima, e o placar numa pílula à direita. Nome de equipe "
             "comprido deixa de ser cortado pela borda do cartão."),
            ("Toque num jogo para abrir a página dele.",
             "No alto, a trilha <b>“competição › categoria”</b> — os dois degraus "
             "são clicáveis. Se o jogo ainda não começou, a cronologia e as "
             "escalações <b>explicam por que estão vazias</b>, em vez de dizer "
             "apenas “nenhum lance registrado”."),
            ("Vá em Configurações › Regras e marque <b>Habilitar suspensões "
             "automáticas</b>. Confira o número de amarelos que suspende (o padrão "
             "é 3). Salve.",
             "A regra nasce <b>desligada</b>: sem este passo, os cartões são apenas "
             "registrados e ninguém é suspenso."),
            ("Lance cartões, em jogos diferentes, até um atleta atingir o limite "
             "configurado.",
             "A suspensão é gerada automaticamente <b>no momento do cartão</b>."),
            ("Abra <b>Suspensões</b>.",
             "O atleta aparece cumprindo, com o número de jogos restantes."),
            ("Tente lançar um gol para esse atleta no próximo jogo.",
             "<b>Recusado</b>, com a mensagem dizendo quantos jogos faltam. Atleta "
             "suspenso não entra em campo."),
        ],
        "observar": "Ligar a regra <b>depois</b> dos cartões não é retroativo: o "
                    "sistema só recalcula no cartão seguinte. Se precisar punir um "
                    "caso antigo, use a suspensão manual na tela de Suspensões.",
    },
    {
        "n": 13,
        "titulo": "Fases finais",
        "objetivo": "Levar os classificados ao mata-mata e ver o vencedor avançar "
                    "sozinho.",
        "passos": [
            ("Com <b>algum jogo de grupo ainda em aberto</b>, vá à Tabela de jogos e "
             "clique em <b>Definir classificados</b>.",
             "<b>Recusado</b>, dizendo quantos jogos faltam. Classificação parcial "
             "daria vaga a quem ainda pode perder o lugar na última rodada."),
            ("Agora encerre todos os jogos da fase de grupos da Sub-13.",
             "A classificação fica completa."),
            ("Abra a configuração de fases na Tabela de jogos.",
             "Aparecem as fases do mata-mata (semifinal, final, conforme o que você "
             "definiu), com quantos jogos cada uma tem."),
            ("Confira os jogos da fase seguinte.",
             "Estão com o rótulo da vaga (“1º Grupo A”, “Vencedor Semifinal 1”), "
             "ainda sem equipe."),
            ("Clique em <b>Definir classificados</b>.",
             "As vagas da <b>primeira</b> fase eliminatória recebem as equipes que "
             "estão naquelas posições da classificação, e o sistema lista quem foi "
             "para onde. As vagas de “Vencedor…” continuam vazias: elas são "
             "preenchidas sozinhas quando o jogo anterior terminar."),
            ("Opere e encerre uma semifinal.",
             "O <b>vencedor sobe sozinho</b> para a final. Você não precisa "
             "arrastá-lo até lá."),
            ("Reabra esse jogo de semifinal.",
             "A vaga que o vencedor tinha preenchido <b>é esvaziada</b>."),
            ("Encerre novamente e dispute a final.",
             "O campeão fica definido."),
            ("Num jogo de mata-mata ainda <b>agendado</b>, clique em "
             "<b>definir equipes</b> (ou <b>trocar equipes</b>) e escolha mandante "
             "e visitante.",
             "As equipes entram no jogo. É a saída para o chaveamento que o "
             "automático não alcança — uma categoria com grupos e <b>final "
             "direta</b>, sem semifinal, nasce com a final presa em “Vencedor "
             "Semifinal 1” e não terminaria nunca."),
            ("Nesse mesmo editor, escolha a <b>mesma equipe</b> dos dois lados.",
             "<b>Recusado</b>, com mensagem — não é erro de sistema."),
            ("Deixe um dos lados em branco e salve.",
             "A vaga <b>volta a mostrar o rótulo</b> do chaveamento."),
            ("Tente <b>definir equipes</b> num jogo da fase de grupos.",
             "A opção <b>não aparece</b>. Lá o confronto vem do rodízio, e mover "
             "uma equipe quebraria a rodada."),
            ("Tente <b>trocar equipes</b> num jogo já encerrado.",
             "A opção <b>não aparece</b>: a súmula passaria a falar de quem não "
             "entrou em campo. Reabra o jogo antes, se for mesmo o caso."),
            ("Num jogo de mata-mata com vaga ainda aberta, clique em "
             "<b>renomear vaga</b> e troque “1º Grupo A” por <b>Líder da "
             "Chave A</b>. Salve.",
             "O texto muda na linha do confronto e também no portal. Um aviso "
             "âmbar diz que, fora do formato “1º Grupo A”, <b>Levar "
             "classificados</b> não preenche mais essa vaga sozinho."),
            ("Renomeie agora a vaga da <b>final</b> (“Vencedor Semifinal 1”).",
             "O texto muda e <b>nenhum aviso aparece</b>: essa vaga nunca foi "
             "do preenchimento automático, é do avanço do mata-mata. Encerre a "
             "semifinal e confira — o vencedor sobe para a final do mesmo "
             "jeito, porque o avanço vai pela posição do jogo, não pelo texto."),
            ("Apague o texto de uma vaga e salve.",
             "Ela volta a mostrar <b>A definir</b>."),
            ("Procure <b>renomear vaga</b> num jogo da fase de grupos, e num "
             "jogo de mata-mata que já tem as duas equipes.",
             "A opção <b>não aparece</b> em nenhum dos dois: só há rótulo para "
             "corrigir enquanto a vaga está aberta."),
            ("Opere uma semifinal, deixe o jogo <b>empatado</b> e clique em "
             "<b>Encerrar</b>.",
             "O sistema <b>pergunta</b> como encerrar: “Encerrar empatado” ou "
             "“Decidir nos pênaltis”. Nenhuma das duas vem marcada — a escolha "
             "é sua."),
            ("Escolha <b>Decidir nos pênaltis</b> e informe o placar.",
             "Só aceita com um vencedor: dois números diferentes. Encerrada a "
             "partida, quem venceu nos pênaltis <b>sobe sozinho</b> para a "
             "fase seguinte."),
            ("Numa outra semifinal empatada, escolha <b>Encerrar empatado</b>.",
             "A partida encerra com o placar que está no jogo, e a vaga da fase "
             "seguinte <b>continua vazia</b> — não houve vencedor a promover. "
             "Quem passa você define pelo confronto da fase seguinte."),
            ("Nesse jogo da fase seguinte, com a vaga em aberto, clique em "
             "<b>⚔ definir equipes</b> e escolha quem passou.",
             "A vaga é preenchida. Isso vale <b>mesmo com o jogo já encerrado</b>: "
             "preencher não tira ninguém nem mexe em lance, então placar e autor "
             "de gol ficam como estão. Trocar uma equipe que já está lá, essa sim, "
             "continua exigindo o jogo parado e sem lançamento."),
            ("Encerre um jogo por engano e procure <b>corrigir súmula</b> na "
             "tabela; lá dentro, <b>↺ Reabrir partida</b>.",
             "O jogo volta a “ao vivo” com o relógio parado. Confira: os lances e "
             "o placar <b>não mudaram</b>."),
        ],
        "observar": "Se duas equipes empatarem em todos os critérios na posição que "
                    "decide a vaga, o sistema <b>não escolhe</b>: mostra as duas e "
                    "espera. O desempate é seu, em Classificação → “Ajustar Coluna "
                    "Extra” (é onde entra o confronto direto). Para a coluna valer, "
                    "ela precisa estar visível e entre os critérios, em Configurações. "
                    "Depois é só clicar em Definir classificados de novo. "
                    "Quando o jogo recebe o vencedor de uma fase anterior, lançar "
                    "as equipes à mão é <b>provisório</b>: encerrada aquela fase, o "
                    "vencedor substitui a escolha — e a tela avisa antes.",
    },
    {
        "n": 14,
        "titulo": "Estatísticas, premiações e exportação",
        "objetivo": "Conferir os números e levar os dados para planilha.",
        "passos": [
            ("Abra <b>Estatísticas</b> na Sub-13.",
             "Artilharia e assistências, montadas a partir dos lances que você "
             "registrou. Confira se batem com o que você lançou."),
            ("Procure as premiações.",
             "Se houver empate em algum prêmio, o sistema mostra <b>todos os "
             "empatados</b> e avisa, em vez de escolher um sozinho."),
            ("Confira “melhor defesa” e “fair play”.",
             "Equipe que ainda não jogou <b>não concorre</b> — zero jogos não é o "
             "mesmo que zero gols sofridos."),
            ("Exporte a classificação para CSV e abra no Excel.",
             "As colunas ficam separadas corretamente e a acentuação aparece certa "
             "(o arquivo é preparado para o Excel em português)."),
            ("Volte à Tabela de jogos e gere a <b>arte</b> de um jogo já encerrado.",
             "A mesma arte, agora com o <b>placar</b> no lugar do horário e o vencedor "
             "em destaque. Não há botão separado: o sistema usa o estado do jogo. "
             "Com a rodada inteira encerrada, o botão da rodada vira "
             "\"arte de resultados\"."),
            ("No arquivo, confira a coluna <b>Pos.</b> e a ordem das equipes.",
             "A numeração <b>recomeça em cada grupo</b> e a ordem é a mesma da tela, "
             "com os critérios de desempate que você configurou. Se o líder do "
             "Grupo B aparecer como “5º”, é defeito."),
        ],
    },
    {
        "n": 15,
        "titulo": "Carteirinha do atleta",
        "objetivo": "Ver a credencial que a arbitragem usa.",
        "passos": [
            ("Em <b>Atletas</b>, abra a carteirinha de um atleta inscrito.",
             "Aparece a credencial com QR Code."),
            ("Aponte a câmera do celular para o QR (ou abra o endereço).",
             "Abre uma página pública com nome, foto, equipe, categoria e se o atleta "
             "está apto a jogar."),
            ("Procure o CPF ou documento nessa página.",
             "<b>Não aparece.</b> É proposital: a página é pública e traz dado de "
             "menor de idade. A arbitragem precisa saber quem é e se pode jogar — "
             "não o documento."),
            ("Se o atleta estiver suspenso, confira a carteirinha dele.",
             "A situação de suspensão aparece."),
        ],
    },
    {
        "n": 16,
        "titulo": "Encerrar a competição",
        "objetivo": "Fechar o ciclo.",
        "passos": [
            ("Com todos os jogos encerrados, mude o status para <b>Encerrada</b> na "
             "Visão geral.",
             "Confirmação."),
            ("Abra o portal público.",
             "Tudo continua visível: tabela final, classificação, estatísticas e "
             "elencos."),
            ("Tente cadastrar uma equipe nova pelo link de convite.",
             "<b>Recusado</b>: competição encerrada não recebe inscrição."),
        ],
    },
    {
        "n": 17,
        "titulo": "Evento, venda de ingresso e pagamento",
        "objetivo": "Vender ingresso pelos dois caminhos (balcão e internet), "
                    "receber por Pix e queimar o QR no portão — provando que o "
                    "mesmo ingresso não entra duas vezes no mesmo dia.",
        "passos": [
            ("No menu da conta, abra <b>Eventos</b> e clique em “Novo evento”. "
             "Crie um evento de <b>dois dias</b>, começando hoje. Preencha o "
             "<b>estado</b>.",
             "O evento é criado e abre direto na tela dele, em <b>Rascunho</b>. "
             "O estado não é detalhe de endereço: é ele que diz ao portão em que "
             "fuso horário o dia vira."),
            ("Tente publicar sem criar lote.",
             "<b>Recusado</b>, com explicação: a página pública ficaria sem nada "
             "à venda."),
            ("Tente criar um lote de <b>R$ 1,00</b>.",
             "<b>Recusado</b>: lote pago custa no mínimo R$ 5,00, que é o "
             "menor valor que o meio de pagamento aceita cobrar. Melhor "
             "descobrir agora que no fim da compra de alguém."),
            ("Crie um lote de <b>R$ 0,00</b>.",
             "<b>Aceito.</b> Entrada franca é a exceção: não passa por "
             "pagamento nenhum, e o ingresso sai assim que o visitante "
             "confirma — mas o CPF continua sendo pedido, porque a base de "
             "quem entrou é sua."),
            ("Crie um lote “Inteira” com preço e quantidade 2, e um lote "
             "“Passe dos 2 dias” sem quantidade.",
             "Os dois aparecem na lista, com preço e quanto resta."),
            ("Publique o evento e abra a página pública pelo link da tela.",
             "O evento aparece com data, local e os dois lotes com preço."),
            ("Volte ao painel e emita <b>2 ingressos</b> da Inteira para um "
             "comprador de teste.",
             "Aparecem dois códigos, cada um com link para o ingresso. O lote "
             "passa a mostrar “2 emitido(s) de 2 · 0 restante(s)”."),
            ("Tente emitir mais um ingresso desse mesmo lote.",
             "<b>Recusado</b>: lote esgotado. Isso é garantido pelo banco, não "
             "pela tela."),
            ("Abra o link de um dos ingressos no celular.",
             "Página com o QR grande, o código escrito embaixo e os dados do "
             "evento. Nenhum dado de quem comprou além do nome no ingresso — "
             "sem e-mail, sem documento, sem valor pago."),
            ("No menu, abra <b>Portão</b> e clique em “Ligar a câmera”. Aponte "
             "para o QR do ingresso aberto no celular.",
             "Faixa verde: <b>PODE ENTRAR</b>, com o nome e o lote. O contador "
             "de presentes sobe."),
            ("Toque em <b>Limpar e ler o próximo</b>, dentro da faixa.",
             "A faixa some e a tela fica pronta para o ingresso seguinte. É o "
             "botão mais tocado numa noite de evento — um por pessoa na fila "
             "—, e por isso ocupa a largura inteira da faixa."),
            ("Leia <b>o mesmo</b> QR de novo.",
             "Faixa âmbar: <b>JÁ ENTROU HOJE</b>, com a hora da primeira leitura. "
             "O contador <b>não</b> sobe."),
            ("Se a câmera não funcionar, digite o código do ingresso no campo "
             "abaixo dela — ou cole o link inteiro do ingresso.",
             "Mesmo resultado. A digitação não é plano B escondido: é o caminho "
             "que funciona sem câmera, sem permissão e sem https."),
            ("Desmarque “dar baixa na leitura” e leia um ingresso ainda não "
             "usado.",
             "Diz que pode entrar e avisa, em negrito, que <b>não</b> deu baixa. "
             "O contador não sobe."),
            ("Digite um código inventado.",
             "Faixa vermelha: ingresso não encontrado. Nunca uma tela de erro — "
             "quem está no portão não lê código de erro."),
            ("Volte ao evento, cancele o pedido daquele comprador e leia o QR "
             "do outro ingresso dele.",
             "<b>Recusado</b>: cancelar o pedido invalida os ingressos na hora."),
            ("Em <b>Taxa da venda on-line</b>, escolha quem paga a taxa.",
             "Três opções, com a frase do que cada uma faz. A taxa em vigor "
             "aparece embaixo — 10% é o padrão da plataforma. Se você é ADM "
             "do sistema, há um bloco a mais para ajustar o percentual só "
             "deste evento."),
            ("Abra a página pública do evento e compre <b>2 ingressos</b> "
             "com Pix, usando um CPF de verdade (o seu).",
             "O total soma a taxa à vista: “2 ingressos R$ X · Taxa de "
             "serviço R$ Y · <b>Total</b>”. Quem calcula é o servidor, não a "
             "tela."),
            ("Tente comprar sem informar o CPF.",
             "<b>Recusado</b> antes de qualquer coisa acontecer, e sem "
             "prender ingresso: o meio de pagamento exige documento, e "
             "descobrir isso no meio do caminho tiraria o ingresso do "
             "estoque à toa."),
            ("Na tela do pedido, leia o QR do Pix com o aplicativo do seu "
             "banco e pague.",
             "Aparece a contagem regressiva da reserva (30 minutos). Depois "
             "de pagar, <b>não recarregue</b>: a página vira sozinha para "
             "“Pagamento confirmado” e mostra <b>o QR de cada ingresso ali "
             "mesmo</b> — um por pessoa, sem precisar clicar em nada."),
            ("Abra o ingresso e leia o QR dele no <b>Portão</b>.",
             "Entrada liberada, igual ao ingresso de balcão. Para o portão "
             "não existe diferença entre o que foi vendido na internet e o "
             "que foi vendido na mão."),
            ("No painel, veja o pedido na lista.",
             "Mostra o total, a taxa e o <b>repasse</b> — quanto é seu. "
             "Pedido de balcão não tem taxa; o da internet tem."),
            ("Confira a caixa de entrada do e-mail que você usou na compra.",
             "Chega uma mensagem com o código de cada ingresso e um botão "
             "para abrir o QR. O QR não vem dentro do e-mail de propósito: "
             "programa de e-mail não exibe esse tipo de imagem de forma "
             "confiável, e o comprador receberia um quadrado vazio."),
            ("No menu, abra <b>Clientes</b> e filtre pelo seu evento.",
             "Aparece quem comprou, com e-mail, telefone, quantos ingressos "
             "levou e quanto pagou. Quem começou a compra e não pagou "
             "<b>não</b> aparece — não levou ingresso nenhum."),
            ("Clique em <b>Exportar CSV</b> e abra no Excel.",
             "Abre com acento certo e uma coluna por campo."),
            ("Em <b>Ficha e consumo › Produtos</b>, cadastre uma cerveja "
             "com preço e foto. Depois, no evento, crie um lote marcando "
             "<b>Ficha de consumo</b> e escolha esse produto.",
             "O nome e o preço vêm do cardápio e podem ser ajustados ali. "
             "O campo de dia some: ficha vale o evento inteiro."),
            ("Abra a página pública do evento.",
             "A ficha aparece em <b>Consumo no local</b>, separada da "
             "entrada — com a foto do produto."),
            ("Emita uma ficha pelo balcão e abra a tela <b>Balcão</b>. Leia "
             "o QR dela.",
             "A tela mostra em letra grande <b>o que entregar</b>, com a "
             "foto. Não diz \"pode entrar\" — a pergunta do bar é outra."),
            ("Leia a mesma ficha de novo.",
             "<b>JÁ FOI ENTREGUE</b>, com a hora. Cada ficha vale uma "
             "entrega e acabou — diferente do ingresso, que entra uma vez "
             "por dia."),
            ("Vá em <b>Ficha e consumo → Cardápios</b> e crie um cardápio "
             "chamado “Bar da final”, marcando-o como <b>padrão da conta</b>.",
             "Ele abre já com o catálogo todo listado por grupo, cada item "
             "com o preço do catálogo à direita."),
            ("Marque dois ou três produtos e, num deles, digite um preço "
             "diferente (ex.: a cerveja por 12,00). Salve.",
             "Os marcados entram no cardápio. Quem ficou em branco <b>segue o "
             "catálogo</b> — o preço não é copiado, é seguido: mudar no "
             "catálogo muda no cardápio."),
            ("Crie um segundo cardápio e marque <b>ele</b> como padrão.",
             "O primeiro deixa de ser padrão sozinho. Só existe um padrão por "
             "conta."),
            ("Volte ao <b>evento</b> e, no cartão <b>Venda de produtos</b>, "
             "ligue a chave e escolha o cardápio “Bar da final”.",
             "A tela responde quantos itens foram <b>criados</b>, e eles "
             "aparecem como fichas à venda — sem você criar lote por lote."),
            ("Mude o preço de um item <b>no cardápio</b> e volte ao evento. "
             "Clique em <b>Aplicar o cardápio de novo</b>.",
             "A tela diz quantos itens tiveram o preço <b>atualizado</b>."),
            ("Agora venda uma ficha daquele item (emita um pedido no balcão), "
             "mude o preço dele no cardápio outra vez e aplique de novo.",
             "Aparece um aviso em amarelo: <b>o item com venda manteve o preço "
             "antigo</b>. Quem comprou a R$ 8 comprou a R$ 8 — o preço novo "
             "vale só daqui para a frente."),
            ("Tire esse item do cardápio e aplique mais uma vez.",
             "Ele é <b>desativado</b>, não apagado: a venda já feita depende "
             "dele. Item que sai sem ter vendido é removido de vez."),
            ("Desligue a chave <b>Venda de produtos</b> e abra a página "
             "pública do evento.",
             "As fichas somem da página. Religue: elas voltam. Desligar não "
             "apaga nada."),
            ("Tente ler a ficha no <b>Portão</b>, e o ingresso no "
             "<b>Balcão</b>.",
             "Cada tela recusa o código da outra e diz para onde ir. É o "
             "que impede alguém perder a entrada por engano de fila."),
            ("Entre com um usuário <b>mesário</b> (etapa 1 da sua equipe) e "
             "olhe o menu.",
             "Ele vê <b>Portão</b> e não vê <b>Eventos</b>: opera a entrada sem "
             "enxergar preço nem emitir ingresso."),
        ],
    },
    {
        "n": 18,
        "titulo": "A ajuda do sistema",
        "objetivo": "Testar se o manual responde de verdade.",
        "passos": [
            ("No menu, abra <b>Ajuda</b> e escreva uma dúvida com suas palavras — por "
             "exemplo “como mando o link para as equipes”.",
             "Aparece o tópico certo, com a explicação e um botão que leva à tela."),
            ("Clique no botão.",
             "Você é levado direto para a tela correspondente."),
            ("Faça o mesmo estando <b>dentro</b> de uma competição.",
             "O botão salta direto para a seção, sem sair da competição."),
            ("Pergunte “como vendo ingresso” e “como leio o qr na entrada”.",
             "Vêm os dois tópicos do módulo de eventos, cada um com botão para a "
             "sua tela — são turnos diferentes do mesmo trabalho."),
            ("Teste com dúvidas suas, escritas do seu jeito.",
             "<b>Anote as perguntas que o manual NÃO respondeu bem.</b> Isso é o "
             "resultado mais valioso deste passo."),
            ("Abra a ajuda do portal público (endereço /ajuda).",
             "Mostra os tópicos que interessam a quem se inscreve, não os de operação."),
        ],
    },
    {
        "n": 19,
        "titulo": "Operar sem o mouse",
        "objetivo": "Percorrer uma tela só com Tab, Enter e Esc, como quem "
                    "lança dezenas de cadastros seguidos.",
        "passos": [
            ("Abra qualquer tela do painel, clique uma vez na área vazia "
             "do topo e aperte <b>Tab</b> uma vez.",
             "Aparece um botão verde no canto superior esquerdo: "
             "<b>“Pular para o conteúdo”</b>. Ele só existe enquanto está "
             "selecionado."),
            ("Aperte <b>Enter</b> nele.",
             "O menu inteiro é saltado e o próximo Tab já cai no miolo da "
             "tela. Sem ele seriam 17 Tabs até o primeiro dado."),
            ("Continue apertando Tab e observe <b>onde você está</b>.",
             "Cada controle selecionado fica com um anel colorido em volta. "
             "Se em algum ponto você não souber dizer onde está, <b>anote o "
             "passo</b> — é defeito."),
            ("Vá em <b>Tabela de jogos</b> e abra <b>“Configurar fases”</b>. "
             "Sem tocar no mouse, aperte Tab várias vezes.",
             "O cursor já começa <b>dentro</b> da janela, e nunca sai dela: "
             "chegando ao último controle, o Tab seguinte volta ao primeiro. "
             "O que está atrás do véu escuro não é alcançado."),
            ("Aperte <b>Esc</b>.",
             "A janela fecha e o cursor volta <b>para o botão “Configurar "
             "fases”</b> — não para o topo da página. Você continua de onde "
             "parou."),
            ("Repita em <b>Base de atletas › Histórico</b> e, no celular, no "
             "menu <b>“Mais”</b> da barra de baixo.",
             "Mesmo comportamento nos três: Esc fecha, o cursor entra e "
             "volta."),
            ("Na área da equipe (portal), abra <b>“Inscrever atleta”</b> e "
             "aperte Esc.",
             "Fecha igual. O portal é outra aplicação, mas a regra é a "
             "mesma."),
            ("Vá em <b>Equipes › “+ Nova equipe”</b>, digite o nome e "
             "aperte <b>Enter</b> sem procurar o botão.",
             "A equipe é salva. O Enter envia o formulário em que você "
             "está — vale em todo cadastro do sistema."),
            ("Em <b>Campos e árbitros</b>, digite um nome no bloco de "
             "<b>árbitros</b> e aperte Enter.",
             "O árbitro entra, e o bloco de <b>campos</b>, ao lado, "
             "continua vazio. Cada bloco de salvar é independente: o "
             "Enter nunca dispara o do vizinho."),
            ("Em <b>Portão</b>, deixe o cursor no campo de código, digite "
             "um código qualquer e aperte Enter.",
             "Vem o semáforo de sempre. É por aqui que o <b>leitor de "
             "código de barras USB</b> trabalha: ele digita o código e "
             "manda Enter sozinho, um ingresso atrás do outro."),
            ("Abra <b>Ajuda</b> e digite no campo de busca.",
             "A lista se refaz enquanto você digita, e o Enter não faz "
             "nada — não há o que enviar. Campo de filtro é assim de "
             "propósito."),
        ],
        "observar": "Esta etapa é curta de fazer e a mais fácil de pular. "
                    "Ela existe porque a secretaria lança atletas em série, "
                    "e tirar a mão do teclado a cada campo é o que faz esse "
                    "trabalho demorar o dobro.",
    },
]

FINAL = [
    ("O que reportar ao final",
     "Mesmo que tudo funcione, escreva o que <b>incomodou</b>: tela confusa, "
     "palavra que você não entendeu, caminho que precisou de tentativa e erro, "
     "campo que você não sabia como preencher. Defeito é fácil de encontrar; "
     "atrito é o que costuma passar batido e é o que faz a pessoa desistir de usar."),
    ("Perguntas que ajudam mais que “funcionou?”",
     "Em que momento você ficou em dúvida do que fazer? O que você esperava que "
     "acontecesse e aconteceu diferente? Que informação você procurou na tela e "
     "não achou? Que passo você teria feito em outra ordem?"),
]
