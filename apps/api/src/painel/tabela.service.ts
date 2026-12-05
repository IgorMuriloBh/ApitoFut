import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { urlPublica } from '../arquivos/armazenamento';
import { ClassificacaoService } from '../competicoes/classificacao.service';
import { exigirCampoDaCompeticao } from './mesma-competicao';
import { ordenarJogos } from '../ordem-dos-jogos';
import { PrismaService } from '../prisma/prisma.service';
import {
  Cruzamento,
  FaseMata,
  NOME_DA_FASE,
  ORDEM_FASES,
  cruzamentosPadrao,
  distribuirEmGrupos,
  interpretarRotulo,
  montarConfrontoCruzado,
  montarFaseDeGrupos,
  montarMataMata,
} from './chaveamento';
import {
  GrupoClassificado,
  Resolucao,
  VagaPendente,
  VagaResolvida,
  ehPendente,
  resolverVaga,
} from './classificados';

/**
 * Geração automática da tabela (RF015/RF017), espelhando `gerarTabela`.
 *
 * Duas formas, como no protótipo:
 *  - simples: só os confrontos; data, hora e campo ficam em branco para o
 *    organizador programar rodada a rodada;
 *  - completa: distribui datas por intervalo de dias, horários por
 *    espaçamento e revezа os campos disponíveis.
 *
 * Gerar de novo SUBSTITUI a tabela da categoria — o protótipo avisa disso
 * no modal, e aqui exigimos confirmação explícita quando já há jogos.
 */

export interface OpcoesDeGeracao {
  /** true = só confrontos, sem programação */
  simples?: boolean;
  dataInicio?: string;
  /** dias entre uma rodada e a seguinte */
  intervaloDias?: number;
  primeiroHorario?: string;
  /** minutos entre jogos da mesma rodada */
  intervaloMinutos?: number;
  campoIds?: string[];
  /** obrigatório quando a categoria já tem jogos */
  substituir?: boolean;

  /**
   * Como os confrontos da fase de grupos são montados.
   *
   * `grupo` (padrão) é o que sempre existiu: todos contra todos DENTRO
   * de cada grupo. `cruzado` é grupo contra grupo — em muita competição
   * de base os grupos são divisão logística (manhã e tarde, ginásio A e
   * B) e o que se joga é A contra B.
   *
   * Só faz sentido com dois grupos ou mais; com um, é ignorado.
   */
  confronto?: 'grupo' | 'cruzado';

  /**
   * Quais grupos se enfrentam, por índice (0 = A, 1 = B…). Só é lido
   * quando `confronto` é `cruzado`. Com dois grupos é sempre [[0, 1]] e
   * a tela nem pergunta; com três ou mais, quem decide é o organizador.
   */
  cruzamentos?: Cruzamento[];
}

function exigir(cond: unknown, mensagem: string): asserts cond {
  if (!cond) throw new BadRequestException(mensagem);
}

const letraDoGrupo = (i: number) => String.fromCharCode(65 + i);

/**
 * Os cruzamentos pedidos, conferidos.
 *
 * A regra que esta função existe para garantir é a última: **todo grupo
 * precisa entrar em pelo menos um cruzamento**. Um grupo de fora é um
 * grupo cujas equipes não têm jogo nenhum — e isso não aparece na hora
 * de gerar: a tabela sai, parece completa, e o buraco só é descoberto
 * quando quatro equipes chegam ao campo sem partida marcada.
 *
 * Com dois grupos a resposta é única e a tela não chega a perguntar;
 * por isso a lista vazia cai no emparelhamento padrão em vez de ser
 * recusada.
 */
function normalizarCruzamentos(
  pedidos: Cruzamento[] | undefined,
  numGrupos: number,
): Cruzamento[] {
  const bruto =
    pedidos && pedidos.length ? pedidos : cruzamentosPadrao(numGrupos);

  const vistos = new Set<string>();
  const pares: Cruzamento[] = [];

  for (const par of bruto) {
    const a = Number(par?.[0]);
    const b = Number(par?.[1]);

    exigir(
      Number.isInteger(a) && Number.isInteger(b) &&
        a >= 0 && b >= 0 && a < numGrupos && b < numGrupos,
      `Cruzamento inválido: esta categoria tem ${numGrupos} grupo(s).`,
    );
    exigir(
      a !== b,
      `O grupo ${letraDoGrupo(a)} não enfrenta a si mesmo — ` +
        `para isso, escolha "dentro do grupo".`,
    );

    // A×B e B×A são o mesmo cruzamento; gerar os dois duplicaria a
    // tabela inteira sem ninguém pedir
    const chave = [a, b].sort((x, y) => x - y).join('-');
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    pares.push([a, b]);
  }

  exigir(pares.length, 'Escolha ao menos um cruzamento entre grupos.');

  const dentro = new Set(pares.flat());
  const fora = Array.from({ length: numGrupos }, (_, i) => i).filter(
    (g) => !dentro.has(g),
  );
  exigir(
    !fora.length,
    `O grupo ${fora.map(letraDoGrupo).join(', ')} ficaria sem jogo nenhum. ` +
      `Todo grupo precisa enfrentar algum outro.`,
  );

  return pares;
}

@Injectable()
export class TabelaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly classificacao: ClassificacaoService,
  ) {}

  async gerar(organizacaoId: string, categoriaId: string, opcoes: OpcoesDeGeracao) {
    const simples = opcoes?.simples ?? true;

    if (!simples) {
      exigir(
        !opcoes.dataInicio || /^\d{4}-\d{2}-\d{2}$/.test(opcoes.dataInicio),
        'Data de início deve ser AAAA-MM-DD.',
      );
      exigir(
        !opcoes.primeiroHorario || /^\d{2}:\d{2}$/.test(opcoes.primeiroHorario),
        'Horário deve ser HH:MM.',
      );
    }

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const categoria = await tx.categorias.findUnique({
        where: { id: categoriaId },
        include: {
          competicoes: { select: { data_inicio: true, status: true } },
          categoria_times: {
            include: { times: { select: { id: true, nome: true } } },
          },
        },
      });
      if (!categoria) throw new NotFoundException('Categoria não encontrada.');

      exigir(
        categoria.categoria_times.length >= 2,
        'Vincule ao menos 2 equipes à categoria antes de gerar a tabela.',
      );

      /*
       * Inscrição pendente TRAVA a tabela, e não é silenciosamente
       * excluída dela (RF035).
       *
       * Sortear sem a equipe pendente pareceria funcionar: a tabela
       * sai, os jogos existem, e o organizador só descobre o problema
       * quando a equipe aparece no campo sem jogo marcado. Travar com
       * os nomes na tela custa um clique — liberar ou receber — e
       * nunca produz uma tabela errada.
       */
      const pendentes = categoria.categoria_times
        .filter((v) => v.situacao === 'pendente')
        .map((v) => v.times.nome)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));

      if (pendentes.length > 0) {
        throw new ConflictException(
          `Inscrição pendente: ${pendentes.join(', ')}. ` +
            `Confirme o pagamento ou libere a equipe antes de gerar a tabela.`,
        );
      }

      /*
       * Dentro do grupo ou grupo contra grupo (RF015).
       *
       * Conferido AQUI, antes de apagar o que existe. A transação já
       * desfaria a exclusão se a recusa viesse depois — mas contar com
       * o rollback para validar entrada é apostar que ninguém vai mexer
       * na ordem das operações depois. Pedido inválido não chega perto
       * da parte destrutiva.
       */
      const numGrupos =
        categoria.formato === 'pontos_mata' ? 1 : Math.max(1, categoria.num_grupos);
      const cruzado = opcoes.confronto === 'cruzado' && numGrupos > 1;
      const cruzamentos = cruzado
        ? normalizarCruzamentos(opcoes.cruzamentos, numGrupos)
        : [];

      // Refazer a tabela apaga os jogos — e com eles os lances já lançados.
      const existentes = await tx.jogos.count({ where: { categoria_id: categoriaId } });
      if (existentes > 0) {
        if (!opcoes.substituir) {
          throw new ConflictException(
            `Já existem ${existentes} jogo(s) nesta categoria. Gerar novamente substituirá toda a tabela — reenvie com substituir: true para confirmar.`,
          );
        }
        const encerrados = await tx.jogos.count({
          where: { categoria_id: categoriaId, status: { in: ['encerrado', 'ao_vivo'] } },
        });
        if (encerrados > 0) {
          throw new ConflictException(
            `Há ${encerrados} jogo(s) em andamento ou encerrado(s). Refazer a tabela apagaria os lances já registrados.`,
          );
        }
        await tx.jogos.deleteMany({ where: { categoria_id: categoriaId } });
      }

      // --- grupos: recria conforme o formato ---------------------------
      const equipes = categoria.categoria_times
        .map((v) => v.times)
        .sort((a, b) => a.nome.localeCompare(b.nome));

      await tx.categoria_times.updateMany({
        where: { categoria_id: categoriaId },
        data: { grupo_id: null },
      });
      await tx.grupos.deleteMany({ where: { categoria_id: categoriaId } });

      const gruposCriados = [];
      for (let i = 0; i < numGrupos; i++) {
        gruposCriados.push(
          await tx.grupos.create({
            data: {
              categoria_id: categoriaId,
              nome: String.fromCharCode(65 + i),
              ordem: i + 1,
            },
          }),
        );
      }

      const distribuidos = distribuirEmGrupos(
        equipes.map((e) => e.id),
        numGrupos,
      );
      for (const [gi, ids] of distribuidos.entries()) {
        for (const timeId of ids) {
          await tx.categoria_times.update({
            where: {
              categoria_id_time_id: { categoria_id: categoriaId, time_id: timeId },
            },
            data: { grupo_id: gruposCriados[gi].id },
          });
        }
      }

      // --- fases: a geração automática redefine pelo formato ------------
      await tx.fases.deleteMany({ where: { categoria_id: categoriaId } });

      const faseInicial = (
        ORDEM_FASES.includes(categoria.fase_mata_mata as FaseMata)
          ? categoria.fase_mata_mata
          : 'semi'
      ) as FaseMata;

      const faseGrupos = await tx.fases.create({
        data: {
          categoria_id: categoriaId,
          chave: 'grupos',
          nome: 'Fase de Grupos',
          tipo: 'grupos',
          ordem: 1,
        },
      });

      const jogosDeGrupo = cruzado
        ? montarConfrontoCruzado(distribuidos, cruzamentos, categoria.turno_returno)
        : montarFaseDeGrupos(distribuidos, categoria.turno_returno);
      const jogosDeMata = montarMataMata(faseInicial, numGrupos);

      const fasesMata = new Map<string, string>();
      let ordem = 2;
      for (const chave of ORDEM_FASES.slice(ORDEM_FASES.indexOf(faseInicial))) {
        const quantos = jogosDeMata.filter((j) => j.fase === chave).length;
        const f = await tx.fases.create({
          data: {
            categoria_id: categoriaId,
            chave,
            nome: NOME_DA_FASE[chave],
            tipo: 'mata',
            num_jogos: quantos,
            ordem: ordem++,
          },
        });
        fasesMata.set(chave, f.id);
      }

      // --- programação (só no modo completo) ----------------------------
      const base =
        opcoes.dataInicio ??
        categoria.competicoes.data_inicio.toISOString().slice(0, 10);
      const intervalo = opcoes.intervaloDias ?? 7;
      const gap = opcoes.intervaloMinutos ?? 0;
      const [hh, mm] = (opcoes.primeiroHorario ?? '09:00').split(':').map(Number);
      const campos = opcoes.campoIds ?? [];

      const dataDe = (dias: number): Date | null => {
        if (simples) return null;
        const d = new Date(`${base}T12:00:00Z`);
        d.setUTCDate(d.getUTCDate() + dias);
        return new Date(`${d.toISOString().slice(0, 10)}T00:00:00Z`);
      };
      const horaDe = (indice: number): Date | null => {
        if (simples) return null;
        const total = hh * 60 + mm + indice * gap;
        const h = String(Math.floor(total / 60) % 24).padStart(2, '0');
        const m = String(total % 60).padStart(2, '0');
        return new Date(`1970-01-01T${h}:${m}:00Z`);
      };

      let campoIdx = 0;
      const proximoCampo = () =>
        campos.length ? campos[campoIdx++ % campos.length] : null;

      const grupoIdPorIndice = gruposCriados.map((g) => g.id);

      await tx.jogos.createMany({
        data: jogosDeGrupo.map((j) => ({
          categoria_id: categoriaId,
          fase_id: faseGrupos.id,
          // nulo no cruzado: o jogo é de dois grupos ao mesmo tempo
          grupo_id:
            j.grupoIndice === null ? null : grupoIdPorIndice[j.grupoIndice],
          rodada: j.rodada,
          ordem: j.ordem,
          mandante_id: j.mandante,
          visitante_id: j.visitante,
          data: dataDe((j.rodada - 1) * intervalo),
          hora: horaDe(j.ordem),
          campo_id: proximoCampo(),
        })),
      });

      const maxRodada = jogosDeGrupo.reduce((m, j) => Math.max(m, j.rodada), 0);
      const fasesOrdenadas = ORDEM_FASES.slice(ORDEM_FASES.indexOf(faseInicial));

      await tx.jogos.createMany({
        data: jogosDeMata.map((j) => ({
          categoria_id: categoriaId,
          fase_id: fasesMata.get(j.fase)!,
          ordem: j.ordem,
          mandante_rotulo: j.mandanteRotulo,
          visitante_rotulo: j.visitanteRotulo,
          data: dataDe(
            (maxRodada + 1 + fasesOrdenadas.indexOf(j.fase)) * intervalo,
          ),
          hora: horaDe(j.ordem),
          campo_id: proximoCampo(),
        })),
      });

      const total = jogosDeGrupo.length + jogosDeMata.length;
      return {
        categoria: { id: categoria.id, nome: categoria.nome },
        grupos: gruposCriados.map((g, i) => ({
          id: g.id,
          nome: g.nome.trim(),
          equipes: distribuidos[i].map(
            (id) => equipes.find((e) => e.id === id)?.nome ?? id,
          ),
        })),
        jogos: {
          total,
          faseDeGrupos: jogosDeGrupo.length,
          mataMata: jogosDeMata.length,
          semProgramacao: simples ? total : 0,
        },
      };
    });
  }

  /** Tabela da categoria pelo painel — inclui competição não publicada. */
  listar(organizacaoId: string, categoriaId: string) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const categoria = await tx.categorias.findUnique({
        where: { id: categoriaId },
      });
      if (!categoria) throw new NotFoundException('Categoria não encontrada.');

      const jogos = await tx.jogos.findMany({
        where: { categoria_id: categoriaId },
        include: {
          fases: true,
          grupos: true,
          campos: { select: { id: true, nome: true } },
          times_jogos_mandante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
          times_jogos_visitante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
        },
        // a ordem do sorteio é o CRITÉRIO DE DESEMPATE, não a ordem de
        // leitura: quem manda é data e hora (ver `ordem-dos-jogos.ts`)
        orderBy: [{ rodada: 'asc' }, { ordem: 'asc' }],
      });

      return ordenarJogos(
        jogos.map((j) => ({
          ...j,
          faseOrdem: j.fases?.ordem ?? null,
          data: j.data ? j.data.toISOString().slice(0, 10) : null,
          hora: j.hora ? j.hora.toISOString().slice(11, 16) : null,
        })),
      ).map((j) => ({
        id: j.id,
        // `ordem` vai junto porque a tela precisa saber se o jogo é
        // alimentado por uma fase anterior de mata-mata — é o caso em que
        // o gatilho sobrescreve o confronto lançado à mão
        fase: j.fases
          ? {
              id: j.fases.id,
              chave: j.fases.chave,
              nome: j.fases.nome,
              tipo: j.fases.tipo,
              ordem: j.fases.ordem,
            }
          : null,
        grupo: j.grupos?.nome.trim() ?? null,
        rodada: j.rodada,
        ordem: j.ordem,
        data: j.data,
        hora: j.hora,
        campo: j.campos,
        status: j.status,
        // o escudo acompanha o nome em toda tela que mostra equipe; a vaga
        // do mata-mata ainda sem dono não tem escudo nenhum
        mandante: ladoDoJogo(
          j.times_jogos_mandante_idTotimes,
          j.mandante_rotulo,
        ),
        visitante: ladoDoJogo(
          j.times_jogos_visitante_idTotimes,
          j.visitante_rotulo,
        ),
        placar:
          j.status === 'encerrado' || j.status === 'ao_vivo' || j.status === 'wo'
            ? { mandante: j.placar_mandante, visitante: j.placar_visitante }
            : null,
      }));
    });
  }

  /**
   * Leva os classificados da fase de grupos para a primeira fase
   * eliminatória (RF017).
   *
   * O gatilho `trg_avanca_mata_mata` cobre mata-mata → mata-mata; esta é a
   * ponte que faltava, de grupos → mata-mata. Ação explícita e não
   * automática: o organizador confere a classificação antes, e pode
   * reexecutar depois de corrigir um placar.
   *
   * O que ele recusa a fazer, de propósito:
   *  - com jogo de grupo em aberto, não define nada. Classificação parcial
   *    daria vaga a quem ainda pode perder o lugar na última rodada;
   *  - vaga empatada em todos os critérios ativos volta como pendência,
   *    com os nomes. Escolher sozinho seria decidir uma semifinal pela
   *    ordem alfabética — mesma postura da premiação (RF024);
   *  - jogo eliminatório que já começou não é mexido. Trocar a equipe de um
   *    jogo com lance registrado deixaria a súmula falando de quem não
   *    entrou em campo.
   */
  async definirClassificados(organizacaoId: string, categoriaId: string) {
    // fora da transação de propósito: `paraOrganizador` abre a sua própria,
    // e é dela que sai a MESMA ordenação que a tela mostra
    const tabela = await this.classificacao.paraOrganizador(
      organizacaoId,
      categoriaId,
    );

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const jogos = await tx.jogos.findMany({
        where: { categoria_id: categoriaId },
        include: { fases: true },
        orderBy: [{ ordem: 'asc' }],
      });

      const emAberto = jogos.filter(
        (j) =>
          j.fases?.tipo === 'grupos' &&
          j.status !== 'encerrado' &&
          j.status !== 'wo' &&
          j.status !== 'cancelado',
      );
      if (emAberto.length > 0) {
        throw new ConflictException(
          `A fase de grupos ainda tem ${emAberto.length} jogo(s) sem resultado. ` +
            'Encerre todos antes de definir os classificados.',
        );
      }

      const grupos = tabela.grupos as GrupoClassificado[];
      const criterios = tabela.criteriosDesempate;

      const definidos: (VagaResolvida & { jogoId: string; lado: string })[] = [];
      const pendencias: (VagaPendente & { jogoId: string; lado: string })[] = [];
      const bloqueados: { jogoId: string; motivo: string }[] = [];

      for (const jogo of jogos) {
        const mandante = resolverVaga(jogo.mandante_rotulo, grupos, criterios);
        const visitante = resolverVaga(jogo.visitante_rotulo, grupos, criterios);
        if (!mandante && !visitante) continue; // vaga do gatilho, ou já é jogo de grupo

        // As duas vagas de um jogo são gravadas JUNTAS. `ck_adversarios`
        // proíbe mandante = visitante, e gravar um lado de cada vez passa
        // por um estado intermediário que pode violar o check ao reexecutar
        // sobre um chaveamento já preenchido.
        if (jogo.status !== 'agendado' && jogo.status !== 'adiado') {
          bloqueados.push({
            jogoId: jogo.id,
            motivo: 'O jogo já saiu do agendado; as equipes não foram trocadas.',
          });
          continue;
        }

        const dados: { mandante_id?: string; visitante_id?: string } = {};

        // mesma equipe dos dois lados só aparece com chaveamento
        // inconsistente — melhor mostrar do que estourar o check no banco
        const conflito =
          mandante &&
          visitante &&
          !ehPendente(mandante) &&
          !ehPendente(visitante) &&
          mandante.timeId === visitante.timeId;

        for (const [lado, resolucao] of [
          ['mandante', mandante],
          ['visitante', visitante],
        ] as const) {
          if (!resolucao) continue;

          if (ehPendente(resolucao)) {
            pendencias.push({ ...resolucao, jogoId: jogo.id, lado });
            continue;
          }
          if (conflito) {
            pendencias.push({
              rotulo: resolucao.rotulo,
              motivo: 'posicao_inexistente',
              jogoId: jogo.id,
              lado,
            });
            continue;
          }

          if (lado === 'mandante') dados.mandante_id = resolucao.timeId;
          else dados.visitante_id = resolucao.timeId;
          definidos.push({ ...resolucao, jogoId: jogo.id, lado });
        }

        if (Object.keys(dados).length > 0) {
          await tx.jogos.update({ where: { id: jogo.id }, data: dados });
        }
      }

      return { definidos, pendencias, bloqueados };
    });
  }

  /**
   * Lança à mão as equipes de um jogo de mata-mata (RF017).
   *
   * O automático cobre dois caminhos: `definirClassificados` leva os
   * classificados dos grupos para a primeira eliminatória, e
   * `trg_avanca_mata_mata` sobe o vencedor de uma fase para a seguinte.
   * Ambos dependem do rótulo da vaga casar com o chaveamento, e há
   * chaveamento legítimo em que isso não acontece — uma categoria com
   * fase de grupos e FINAL, sem semifinal, nasce com a final esperando
   * "Vencedor Semifinal 1" para sempre. Sem esta porta a competição não
   * termina, e foi assim que o caso apareceu.
   *
   * Serve também para corrigir: vaga que voltou empatada como pendência,
   * ou confronto que o organizador resolveu montar de outro jeito.
   *
   * O que ele recusa, de propósito:
   *  - fase de grupos. Lá o confronto vem do rodízio, e mover uma equipe
   *    quebra o "ninguém joga duas vezes na mesma rodada" sem avisar.
   *    Para reorganizar uma rodada de grupos existe `rearranjarConfrontos`,
   *    que embaralha as equipes que já estão nela e preserva a invariante
   *    por construção;
   *  - jogo fora de `agendado`/`adiado` — mesma postura de
   *    `definirClassificados`;
   *  - jogo que já tem escalação ou lance, ainda que agendado: os dois
   *    guardam `time_id` e ficariam apontando para quem saiu do jogo.
   *    Pela API esse estado não se alcança hoje — nenhuma rota devolve um
   *    jogo a `agendado`/`adiado` depois de ele ter começado. A checagem
   *    fica porque `adiado` existe no enum sem dono, e porque correção
   *    por SQL é caminho previsto neste projeto (ver migration 13); o que
   *    ela evita é escalação órfã, que só apareceria na súmula impressa;
   *  - equipe não inscrita NA CATEGORIA. O RLS não barra — duas
   *    categorias da mesma organização passam igual por ele, como já
   *    acontecia com campo e árbitro.
   *
   * O gatilho continua valendo: se este jogo é alimentado por uma fase
   * anterior de mata-mata, encerrar aquele jogo sobrescreve a vaga com o
   * vencedor. O que aconteceu em campo vale mais que a escolha feita
   * antes — a tela avisa quando é o caso.
   */
  definirConfronto(
    organizacaoId: string,
    jogoId: string,
    dados: { mandanteId?: string | null; visitanteId?: string | null },
  ) {
    exigir(
      dados.mandanteId !== undefined || dados.visitanteId !== undefined,
      'Informe ao menos uma das equipes.',
    );

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const jogo = await tx.jogos.findUnique({
        where: { id: jogoId },
        include: { fases: true },
      });
      if (!jogo) throw new NotFoundException('Jogo não encontrado.');

      exigir(
        jogo.fases?.tipo === 'mata',
        'Só jogo de mata-mata tem as equipes lançadas à mão: na fase de ' +
          'grupos o confronto vem do rodízio da geração da tabela.',
      );

      // o lado que não veio no corpo fica como está; `null` desmarca e a
      // vaga volta a mostrar o rótulo do chaveamento
      const mandanteId =
        dados.mandanteId !== undefined ? dados.mandanteId : jogo.mandante_id;
      const visitanteId =
        dados.visitanteId !== undefined ? dados.visitanteId : jogo.visitante_id;

      /**
       * TROCAR é diferente de PREENCHER, e só a troca precisa do jogo
       * parado.
       *
       * A regra antiga tratava as duas como uma coisa só: fora de
       * `agendado`/`adiado`, ou com qualquer lance no jogo, recusava.
       * O que ela protege é real — tirar uma equipe deixa os lances dela
       * órfãos, falando de quem não entrou em campo.
       *
       * Mas PREENCHER uma vaga vazia não tira ninguém: nenhum lance é
       * removido ou reatribuído, e o placar é derivado dos lances, então
       * resultado e autor de gol não mudam. E é exatamente o que faltava
       * quando um empate de mata-mata encerrado esvaziou a vaga de uma
       * final JÁ DISPUTADA: a tela recusava, a API recusava, e só restava
       * SQL no banco de produção.
       */
      const trocando =
        (dados.mandanteId !== undefined &&
          jogo.mandante_id !== null &&
          dados.mandanteId !== jogo.mandante_id) ||
        (dados.visitanteId !== undefined &&
          jogo.visitante_id !== null &&
          dados.visitanteId !== jogo.visitante_id);

      const [escalados, lances] = await Promise.all([
        tx.jogo_escalacoes.count({ where: { jogo_id: jogoId } }),
        tx.jogo_eventos.count({ where: { jogo_id: jogoId } }),
      ]);

      if (trocando) {
        if (jogo.status !== 'agendado' && jogo.status !== 'adiado') {
          throw new ConflictException(
            'O jogo já saiu do agendado. Reabra-o antes de trocar as equipes.',
          );
        }
        if (escalados > 0 || lances > 0) {
          throw new ConflictException(
            'Este jogo já tem escalação ou lance registrado. Apague-os antes ' +
              'de trocar as equipes — eles ficariam vinculados a quem saiu.',
          );
        }
      } else if (escalados > 0 || lances > 0) {
        /**
         * Preenchendo vaga vazia num jogo que já tem registro: o próprio
         * jogo sabe quem jogou. Escalação e lance guardam `time_id`, e
         * uma equipe que apareça neles e não seja o outro lado só pode
         * ser a que falta — recolocar outra reescreveria a história da
         * partida em silêncio.
         *
         * Quando não há essa pista (o caso real: os dois gols do
         * visitante eram contra, então todos os lances são do mandante),
         * não há o que conferir e qualquer equipe inscrita entra.
         */
        const outro = { mandante: visitanteId, visitante: mandanteId };
        for (const lado of ['mandante', 'visitante'] as const) {
          const entrando = lado === 'mandante' ? mandanteId : visitanteId;
          const jaEstava =
            lado === 'mandante' ? jogo.mandante_id : jogo.visitante_id;
          if (!entrando || jaEstava) continue;

          const vistos = new Set<string>();
          for (const e of await tx.jogo_escalacoes.findMany({
            where: { jogo_id: jogoId },
            select: { time_id: true },
            distinct: ['time_id'],
          })) {
            vistos.add(e.time_id);
          }
          for (const l of await tx.jogo_eventos.findMany({
            where: { jogo_id: jogoId },
            select: { time_id: true },
            distinct: ['time_id'],
          })) {
            if (l.time_id) vistos.add(l.time_id);
          }
          vistos.delete(outro[lado] ?? '');

          if (vistos.size > 0 && !vistos.has(entrando)) {
            throw new ConflictException(
              'Este jogo já tem escalação ou lance de outra equipe neste ' +
                'lado. Preencher a vaga com uma equipe diferente mudaria ' +
                'de quem são os lances já registrados.',
            );
          }
        }
      }

      for (const timeId of [mandanteId, visitanteId]) {
        if (!timeId) continue;
        const inscrita = await tx.categoria_times.findFirst({
          where: { categoria_id: jogo.categoria_id, time_id: timeId },
        });
        if (!inscrita) {
          throw new BadRequestException(
            'Equipe não está inscrita nesta categoria.',
          );
        }
      }

      exigir(
        !mandanteId || !visitanteId || mandanteId !== visitanteId,
        'Uma equipe não joga contra ela mesma.',
      );

      // os dois lados numa UPDATE só: inverter mandante e visitante
      // passaria por um estado intermediário que viola `ck_adversarios`
      await tx.jogos.update({
        where: { id: jogoId },
        data: { mandante_id: mandanteId, visitante_id: visitanteId },
      });

      const atualizado = await tx.jogos.findUniqueOrThrow({
        where: { id: jogoId },
        include: {
          times_jogos_mandante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
          times_jogos_visitante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
        },
      });

      return {
        id: atualizado.id,
        mandante: ladoDoJogo(
          atualizado.times_jogos_mandante_idTotimes,
          atualizado.mandante_rotulo,
        ),
        visitante: ladoDoJogo(
          atualizado.times_jogos_visitante_idTotimes,
          atualizado.visitante_rotulo,
        ),
      };
    });
  }

  /**
   * Renomeia a VAGA de um jogo de mata-mata (RF017).
   *
   * ── POR QUE ISTO EXISTE ──────────────────────────────────────────
   * A geração escreve os rótulos pelo desenho padrão do chaveamento:
   * "1º Grupo A", "Vencedor Semifinal 1". Eles são o que o organizador
   * e o público leem na tabela enquanto a vaga está aberta — e nem
   * sempre descrevem o que a competição combinou. Chave de repescagem,
   * grupo com nome próprio, final que recebe o vencedor de um
   * quadrangular: o rótulo errado fica na tela, na súmula impressa e no
   * CSV até alguém definir a equipe à mão.
   *
   * ── O QUE NÃO MUDA ───────────────────────────────────────────────
   * O rótulo **não** governa o avanço do mata-mata. `trg_avanca_mata_mata`
   * (migration 13) acha o destino do vencedor pela POSIÇÃO — ordem da
   * fase e ordem do jogo —, nunca pelo texto. Renomear a vaga não
   * desarruma o chaveamento, e é por isso que esta porta pode existir
   * sem um só `if` no gatilho.
   *
   * ── O QUE MUDA, E A TELA PRECISA DIZER ───────────────────────────
   * `definirClassificados` é o outro caminho, e esse LÊ o texto:
   * `interpretarRotulo` só reconhece "Nº Grupo X" e "Nº colocado". Um
   * rótulo fora desse formato deixa de ser preenchido sozinho pelos
   * classificados dos grupos — a vaga passa a ser lançada à mão. Não é
   * motivo para recusar, é motivo para avisar, e por isso a resposta
   * devolve `vagaAutomatica` de cada lado.
   *
   * Recusa jogo fora de `agendado`/`adiado`, como `definirConfronto`:
   * jogo que já começou tem equipe em campo, e o rótulo que ninguém vê
   * mais não é o que o organizador está tentando corrigir.
   */
  definirRotulos(
    organizacaoId: string,
    jogoId: string,
    dados: { mandanteRotulo?: string | null; visitanteRotulo?: string | null },
  ) {
    exigir(
      dados.mandanteRotulo !== undefined || dados.visitanteRotulo !== undefined,
      'Informe ao menos um dos rótulos.',
    );

    const limpar = (bruto: string | null | undefined) => {
      if (bruto === undefined) return undefined;
      if (bruto === null) return null;
      if (typeof bruto !== 'string') {
        throw new BadRequestException('O rótulo da vaga deve ser um texto.');
      }
      // uma linha só: o rótulo entra numa linha de confronto, na arte e
      // na súmula impressa, e quebra de linha ali desmonta o layout
      const texto = bruto.replace(/\s+/g, ' ').trim();
      if (texto.length > 60) {
        throw new BadRequestException(
          'O rótulo da vaga passou de 60 caracteres. Ele é lido numa linha ' +
            'de confronto, ao lado do escudo.',
        );
      }
      return texto || null;
    };

    const mandanteRotulo = limpar(dados.mandanteRotulo);
    const visitanteRotulo = limpar(dados.visitanteRotulo);

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const jogo = await tx.jogos.findUnique({
        where: { id: jogoId },
        include: { fases: true },
      });
      if (!jogo) throw new NotFoundException('Jogo não encontrado.');

      exigir(
        jogo.fases?.tipo === 'mata',
        'Só jogo de mata-mata tem rótulo de vaga: na fase de grupos o ' +
          'confronto vem do rodízio e as duas equipes já são conhecidas.',
      );

      if (jogo.status !== 'agendado' && jogo.status !== 'adiado') {
        throw new ConflictException(
          'O jogo já saiu do agendado. O rótulo da vaga não vale mais — ' +
            'as equipes estão definidas.',
        );
      }

      const atualizado = await tx.jogos.update({
        where: { id: jogoId },
        data: {
          ...(mandanteRotulo !== undefined && {
            mandante_rotulo: mandanteRotulo,
          }),
          ...(visitanteRotulo !== undefined && {
            visitante_rotulo: visitanteRotulo,
          }),
        },
        include: {
          times_jogos_mandante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
          times_jogos_visitante_idTotimes: {
            select: { id: true, nome: true, escudo_url: true },
          },
        },
      });

      return {
        id: atualizado.id,
        mandante: ladoDoJogo(
          atualizado.times_jogos_mandante_idTotimes,
          atualizado.mandante_rotulo,
        ),
        visitante: ladoDoJogo(
          atualizado.times_jogos_visitante_idTotimes,
          atualizado.visitante_rotulo,
        ),
        /**
         * Lado que ACABOU de sair do preenchimento automático — era uma
         * vaga que "Levar classificados" resolvia, e com o texto novo
         * não é mais.
         *
         * É a pergunta exata que a tela precisa fazer, e por isso vem
         * respondida daqui: o formato aceito mora em `interpretarRotulo`,
         * e repetir a regra no painel criaria duas verdades sobre o que
         * o sistema reconhece.
         *
         * O "antes" é o que impede o alarme falso. "Vencedor Semifinal 1"
         * nunca foi vaga de classificado — é do gatilho —, então
         * renomeá-lo não tira nada de ninguém. Avisar ali ensinaria o
         * organizador a ignorar o aviso que importa.
         */
        perdeuOAutomatico: {
          mandante:
            interpretarRotulo(jogo.mandante_rotulo) !== null &&
            interpretarRotulo(atualizado.mandante_rotulo) === null,
          visitante:
            interpretarRotulo(jogo.visitante_rotulo) !== null &&
            interpretarRotulo(atualizado.visitante_rotulo) === null,
        },
      };
    });
  }

  /**
   * Rearranja os confrontos de UMA rodada (RF015).
   *
   * ── POR QUE NÃO É O `definirConfronto` ───────────────────────────
   * Aquele troca uma equipe por outra qualquer, e por isso recusa a
   * fase de grupos: mover uma equipe sozinha quebra o "ninguém joga
   * duas vezes na mesma rodada" sem avisar. Este faz outra coisa —
   * EMBARALHA as equipes que já estão na rodada entre os jogos dela.
   * Nenhuma entra, nenhuma sai. A invariante do rodízio sobrevive por
   * construção, e é por isso que aqui a fase de grupos é bem-vinda.
   *
   * Pedido real: o sorteio pôs Alemanha × Brasil na estreia, e o
   * organizador queria guardar esse jogo. Antes, a única saída era
   * regerar a tabela inteira — que apaga tudo e sorteia de novo, sem
   * garantia de melhorar.
   *
   * ── O QUE RECUSA ─────────────────────────────────────────────────
   *  - categoria sem o parâmetro ligado. Nasce desligado (migration
   *    33): mexer em confronto sorteado é a porta do "campeonato
   *    arranjado", e precisa ser decisão consciente de quem responde
   *    pela competição;
   *  - jogos de rodadas diferentes, ou de grupos diferentes. Cada
   *    bloco da tela é uma rodada de um grupo, e é esse o escopo;
   *  - conjunto de equipes diferente do atual. É a conferência que
   *    sustenta tudo: mesmas equipes, cada uma uma vez;
   *  - jogo fora de `agendado`/`adiado`, ou com escalação/lance —
   *    mesma postura de `definirConfronto`, e pelo mesmo motivo: a
   *    escalação guarda `time_id` e ficaria apontando para quem saiu.
   *
   * No mata-mata o gatilho continua mandando: encerrar o jogo da fase
   * anterior sobrescreve a vaga com o vencedor, rearranjo ou não.
   */
  rearranjarConfrontos(
    organizacaoId: string,
    categoriaId: string,
    jogos: { id: string; mandanteId: string | null; visitanteId: string | null }[],
  ) {
    exigir(Array.isArray(jogos) && jogos.length > 0, 'Informe os jogos da rodada.');
    exigir(
      new Set(jogos.map((j) => j.id)).size === jogos.length,
      'O mesmo jogo veio duas vezes.',
    );

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const categoria = await tx.categorias.findUnique({
        where: { id: categoriaId },
        include: { categoria_regras: true },
      });
      if (!categoria) throw new NotFoundException('Categoria não encontrada.');

      if (!categoria.categoria_regras?.permite_rearranjar_confrontos) {
        throw new ConflictException(
          'Esta categoria não permite alterar confrontos gerados. ' +
            'Ligue a opção na configuração da categoria.',
        );
      }

      const atuais = await tx.jogos.findMany({
        where: { id: { in: jogos.map((j) => j.id) }, categoria_id: categoriaId },
      });
      exigir(
        atuais.length === jogos.length,
        'Jogo não encontrado nesta categoria.',
      );

      // todos do mesmo bloco: uma rodada de um grupo de uma fase. Dois
      // blocos juntos passariam na conferência de conjunto e moveriam
      // equipe de uma rodada para outra
      const bloco = (j: (typeof atuais)[number]) =>
        `${j.fase_id ?? ''}|${j.grupo_id ?? ''}|${j.rodada ?? ''}`;
      exigir(
        new Set(atuais.map(bloco)).size === 1,
        'Os jogos precisam ser todos da mesma rodada.',
      );

      for (const j of atuais) {
        if (j.status !== 'agendado' && j.status !== 'adiado') {
          throw new ConflictException(
            'Há jogo nesta rodada que já saiu do agendado. ' +
              'Rearranjar reescreveria o que já aconteceu em campo.',
          );
        }
      }

      const [escalados, lances] = await Promise.all([
        tx.jogo_escalacoes.count({ where: { jogo_id: { in: atuais.map((j) => j.id) } } }),
        tx.jogo_eventos.count({ where: { jogo_id: { in: atuais.map((j) => j.id) } } }),
      ]);
      if (escalados > 0 || lances > 0) {
        throw new ConflictException(
          'Há jogo nesta rodada com escalação ou lance registrado. ' +
            'Apague-os antes — eles ficariam vinculados a quem saiu do jogo.',
        );
      }

      /*
       * A conferência que sustenta tudo: as equipes DEPOIS são as mesmas
       * de ANTES, cada uma uma vez.
       *
       * `sort().join()` compara o conjunto sem depender da ordem — e é
       * uma comparação de multiconjunto, então uma equipe duplicada no
       * pedido também não passa: ela sobraria de um lado e faltaria do
       * outro.
       */
      const antes = atuais
        .flatMap((j) => [j.mandante_id, j.visitante_id])
        .filter((t): t is string => Boolean(t))
        .sort();
      const depois = jogos
        .flatMap((j) => [j.mandanteId, j.visitanteId])
        .filter((t): t is string => Boolean(t))
        .sort();

      exigir(
        antes.length === depois.length && antes.every((t, i) => t === depois[i]),
        'O rearranjo precisa usar as mesmas equipes da rodada — nenhuma ' +
          'entra, nenhuma sai. Para trocar de equipe, use o confronto do ' +
          'mata-mata ou gere a tabela de novo.',
      );

      for (const j of jogos) {
        exigir(
          !j.mandanteId || !j.visitanteId || j.mandanteId !== j.visitanteId,
          'Uma equipe não joga contra ela mesma.',
        );
      }

      /*
       * Uma UPDATE por jogo, com os dois lados juntos.
       *
       * Não há constraint que impeça uma equipe de aparecer em dois
       * jogos da mesma rodada, então o estado intermediário entre as
       * UPDATEs não é recusado pelo banco — e nem precisa ser: tudo
       * roda na mesma transação, e ou as três gravam ou nenhuma grava.
       * Os dois lados numa UPDATE só porque inverter mandante e
       * visitante passaria por um estado que viola `ck_adversarios`.
       */
      for (const j of jogos) {
        await tx.jogos.update({
          where: { id: j.id },
          data: { mandante_id: j.mandanteId, visitante_id: j.visitanteId },
        });
      }

      return { rearranjados: jogos.length };
    });
  }

  /** Programa data, hora e campo de um jogo — o "lançamento posterior". */
  programar(
    organizacaoId: string,
    jogoId: string,
    dados: { data?: string | null; hora?: string | null; campoId?: string | null },
  ) {
    if (dados.data) {
      exigir(/^\d{4}-\d{2}-\d{2}$/.test(dados.data), 'Data deve ser AAAA-MM-DD.');
    }
    if (dados.hora) {
      exigir(/^\d{2}:\d{2}$/.test(dados.hora), 'Horário deve ser HH:MM.');
    }

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const jogo = await tx.jogos.findUnique({
        where: { id: jogoId },
        include: { categorias: true },
      });
      if (!jogo) throw new NotFoundException('Jogo não encontrado.');

      // a tela de programar passou a oferecer o campo, e esta rota grava
      // `campo_id` — sem a checagem, o id de outra competição da mesma
      // organização entraria por aqui (o RLS não barra)
      await exigirCampoDaCompeticao(
        tx,
        dados.campoId,
        jogo.categorias.competicao_id,
      );

      const atualizado = await tx.jogos.update({
        where: { id: jogoId },
        data: {
          ...(dados.data !== undefined && {
            data: dados.data ? new Date(`${dados.data}T00:00:00Z`) : null,
          }),
          ...(dados.hora !== undefined && {
            hora: dados.hora ? new Date(`1970-01-01T${dados.hora}:00Z`) : null,
          }),
          ...(dados.campoId !== undefined && { campo_id: dados.campoId }),
        },
      });

      return {
        id: atualizado.id,
        data: atualizado.data?.toISOString().slice(0, 10) ?? null,
        hora: atualizado.hora?.toISOString().slice(11, 16) ?? null,
        campoId: atualizado.campo_id,
      };
    });
  }
}

/** Equipe definida, ou o rótulo da vaga quando o chaveamento ainda não subiu. */
function ladoDoJogo(
  time: { id: string; nome: string; escudo_url: string | null } | null,
  rotulo: string | null,
) {
  if (!time) {
    // `rotulo` vai junto do `nome` de propósito: a tela que RENOMEIA a
    // vaga precisa do texto cru para preencher o campo, e "A definir" é
    // legenda nossa para a vaga sem rótulo — preenchê-la no formulário
    // faria o organizador salvar a legenda como se fosse o nome dela
    return { id: null, nome: rotulo ?? 'A definir', rotulo, escudoUrl: null };
  }
  return {
    id: time.id,
    nome: time.nome,
    rotulo: null,
    escudoUrl: urlPublica(time.escudo_url),
  };
}
