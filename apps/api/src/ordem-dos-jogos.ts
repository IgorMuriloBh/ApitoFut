/**
 * Em que ordem a tabela de jogos é lida (RF015).
 *
 * ── O PROBLEMA ───────────────────────────────────────────────────────
 * A geração numera os jogos pela posição no rodízio (`rodada`, `ordem`),
 * que é a ordem em que eles foram SORTEADOS. Depois o organizador
 * programa: o terceiro jogo da rodada fica para as 9h e o primeiro para
 * as 11h. A tela continuava mostrando a ordem do sorteio, e quem lê a
 * tabela para saber o que vem primeiro lia errado.
 *
 * ── A RODADA NÃO SE PARTE ────────────────────────────────────────────
 * A ordenação é por data e hora, mas DENTRO da rodada — e as rodadas
 * entre si são ordenadas pelo primeiro jogo de cada uma. Ordenar os
 * jogos da fase inteira por data, ignorando a rodada, parece mais
 * literal e lê pior: uma rodada esparramada em dois fins de semana
 * apareceria partida em dois blocos, cada um com o mesmo título
 * "1ª rodada". Na prática as duas ordens coincidem — rodada costuma ser
 * um dia só —, e quando divergem esta é a que se consegue ler.
 *
 * ── JOGO SEM DATA VAI PARA O FIM ─────────────────────────────────────
 * Dentro da rodada e entre rodadas. Jogo sem data não tem quando: pôr
 * um "a definir" no meio de datas conhecidas atrapalharia a leitura do
 * que vem primeiro, que é a única coisa que esta ordem existe para
 * responder. Entre eles, vale a ordem do sorteio.
 *
 * Vive na raiz de `src/` porque não é do painel nem do portal: as duas
 * pontas mostram a mesma tabela, e uma ordem diferente em cada uma seria
 * a mesma competição contando duas histórias.
 *
 * Módulo puro: a ordem é regra, e regra se testa sem banco.
 */

export interface JogoOrdenavel {
  /** Ordem da fase no chaveamento; nulo quando o jogo não tem fase. */
  faseOrdem: number | null;
  rodada: number | null;
  ordem: number;
  /** AAAA-MM-DD, ou nulo quando ainda não foi programado. */
  data: string | null;
  /** HH:MM, ou nulo. */
  hora: string | null;
}

/** O que vai para o fim de qualquer comparação. */
const NO_FIM = Number.MAX_SAFE_INTEGER;

/** Instante do jogo como número comparável; `NO_FIM` quando sem data. */
function quando(j: JogoOrdenavel): number {
  if (!j.data) return NO_FIM;
  // a hora entra como minutos do dia; sem hora, o jogo é o primeiro do
  // seu dia — é como o organizador lê "sábado, horário a definir"
  const [h, m] = (j.hora ?? '00:00').split(':').map(Number);
  const dia = Date.parse(`${j.data}T00:00:00Z`);
  if (Number.isNaN(dia)) return NO_FIM;
  return dia + ((h || 0) * 60 + (m || 0)) * 60_000;
}

/** Chave da rodada dentro da fase — nulo vira um balde próprio. */
const chaveDaRodada = (j: JogoOrdenavel) =>
  `${j.faseOrdem ?? NO_FIM}|${j.rodada ?? NO_FIM}`;

/**
 * Ordena a tabela como ela é lida: fase, depois rodada (pela primeira
 * partida de cada uma), depois o jogo pelo seu horário.
 *
 * Não altera o array recebido.
 */
export function ordenarJogos<T extends JogoOrdenavel>(jogos: T[]): T[] {
  // o instante mais cedo de cada rodada decide a posição da rodada
  const inicioDaRodada = new Map<string, number>();
  for (const j of jogos) {
    const chave = chaveDaRodada(j);
    const atual = inicioDaRodada.get(chave);
    const q = quando(j);
    if (atual === undefined || q < atual) inicioDaRodada.set(chave, q);
  }

  return [...jogos].sort((a, b) => {
    const faseA = a.faseOrdem ?? NO_FIM;
    const faseB = b.faseOrdem ?? NO_FIM;
    if (faseA !== faseB) return faseA - faseB;

    const inicioA = inicioDaRodada.get(chaveDaRodada(a)) ?? NO_FIM;
    const inicioB = inicioDaRodada.get(chaveDaRodada(b)) ?? NO_FIM;
    if (inicioA !== inicioB) return inicioA - inicioB;

    // rodadas sem data nenhuma empatam no início: desempata o número
    const rodadaA = a.rodada ?? NO_FIM;
    const rodadaB = b.rodada ?? NO_FIM;
    if (rodadaA !== rodadaB) return rodadaA - rodadaB;

    const quandoA = quando(a);
    const quandoB = quando(b);
    if (quandoA !== quandoB) return quandoA - quandoB;

    // mesmo horário, ou os dois sem data: a ordem do sorteio
    return a.ordem - b.ordem;
  });
}

/**
 * Embrulha um jogo vindo do Prisma para `ordenarJogos`.
 *
 * ENVOLVE em vez de sobrescrever: `data` e `hora` saem daqui como texto
 * e o jogo original — com os `Date` intactos — viaja junto em `jogo`.
 * Espalhar o objeto trocando esses dois campos compila e quebra depois,
 * porque quem recebe o jogo adiante chama `toISOString()` neles.
 *
 * Mora aqui, e não em cada serviço, porque são cinco lugares que listam
 * jogos — tela, portal, arte, súmula impressa e CSV — e a mesma rodada
 * em cinco ordens diferentes seria pior do que nenhuma ordem.
 */
export function paraOrdenacao<
  T extends {
    fases?: { ordem: number } | null;
    rodada: number | null;
    ordem: number;
    data: Date | null;
    hora: Date | null;
  },
>(jogo: T) {
  return {
    jogo,
    faseOrdem: jogo.fases?.ordem ?? null,
    rodada: jogo.rodada,
    ordem: jogo.ordem,
    data: jogo.data ? jogo.data.toISOString().slice(0, 10) : null,
    hora: jogo.hora ? jogo.hora.toISOString().slice(11, 16) : null,
  };
}
