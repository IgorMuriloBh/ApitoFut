/**
 * Algoritmos de geração de tabela (RF015/RF017), portados do protótipo:
 * `roundRobin`, a distribuição em serpentina e `paresPrimeiraFase`.
 *
 * Módulo puro de propósito — o sorteio é a parte com mais chance de erro
 * silencioso (equipe jogando duas vezes na mesma rodada, confronto
 * faltando), e aqui dá para testar sem banco.
 */

export const ORDEM_FASES = ['oitavas', 'quartas', 'semi', 'final'] as const;
export type FaseMata = (typeof ORDEM_FASES)[number];

export const TIMES_POR_FASE: Record<FaseMata, number> = {
  oitavas: 16,
  quartas: 8,
  semi: 4,
  final: 2,
};

export const NOME_DA_FASE: Record<FaseMata, string> = {
  oitavas: 'Oitavas de final',
  quartas: 'Quartas de final',
  semi: 'Semifinal',
  final: 'Final',
};

const letra = (i: number) => String.fromCharCode(65 + i);

/**
 * Todos contra todos pelo método do círculo: fixa o primeiro e rotaciona
 * o resto. Com número ímpar de equipes entra um "bye" (null), e a equipe
 * que cair com ele folga na rodada. O mando alterna a cada rodada para
 * ninguém jogar sempre em casa.
 */
export function roundRobin<T>(ids: T[]): [T, T][][] {
  const t: (T | null)[] = ids.slice();
  if (t.length % 2) t.push(null);

  const n = t.length;
  const rodadas: [T, T][][] = [];

  for (let r = 0; r < n - 1; r++) {
    const jogos: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = t[i];
      const b = t[n - 1 - i];
      if (a != null && b != null) jogos.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rodadas.push(jogos);
    t.splice(1, 0, t.pop()!); // rotaciona mantendo o primeiro fixo
  }
  return rodadas;
}

/**
 * Distribuição em serpentina: 1º grupo recebe a 1ª equipe, 2º grupo a 2ª,
 * e a volta é invertida. Equilibra a força das chaves quando a lista chega
 * ordenada por ranking.
 */
export function distribuirEmGrupos<T>(ids: T[], numGrupos: number): T[][] {
  const nG = Math.max(1, numGrupos);
  const grupos: T[][] = Array.from({ length: nG }, () => []);
  ids.forEach((id, i) => {
    const volta = Math.floor(i / nG);
    const pos = volta % 2 === 0 ? i % nG : nG - 1 - (i % nG);
    grupos[pos].push(id);
  });
  return grupos;
}

/**
 * Cruzamento da primeira fase eliminatória: 1ºA × 2ºB, 1ºB × 2ºA…
 * Com grupo único vira 1º × último, 2º × penúltimo, e assim por diante.
 */
export function paresPrimeiraFase(numGrupos: number, numClassificados: number): [string, string][] {
  const pares: [string, string][] = [];

  if (numGrupos <= 1) {
    for (let i = 0; i < numClassificados / 2; i++) {
      pares.push([`${i + 1}º colocado`, `${numClassificados - i}º colocado`]);
    }
    return pares;
  }

  const porGrupo = Math.max(1, Math.round(numClassificados / numGrupos));

  // caso clássico: dois classificados por grupo, cruzando com o vizinho
  if (porGrupo === 2 && numGrupos % 2 === 0) {
    for (let g = 0; g < numGrupos; g++) {
      const par = g % 2 === 0 ? g + 1 : g - 1;
      pares.push([`1º Grupo ${letra(g)}`, `2º Grupo ${letra(par)}`]);
    }
    return pares;
  }

  // demais casos: semeia por colocação e cruza extremos
  const seeds: string[] = [];
  for (let p = 0; p < porGrupo; p++) {
    for (let g = 0; g < numGrupos; g++) seeds.push(`${p + 1}º Grupo ${letra(g)}`);
  }
  for (let i = 0; i < seeds.length / 2; i++) {
    pares.push([seeds[i], seeds[seeds.length - 1 - i]]);
  }
  return pares;
}

export interface JogoDeGrupo {
  rodada: number;
  /**
   * O grupo a que o JOGO pertence. Nulo no confronto cruzado: ali o
   * jogo é de dois grupos ao mesmo tempo, e eleger um deles poria
   * "Grupo A" num jogo que metade das equipes disputa pelo B.
   *
   * A classificação não se abala com isso — `v_classificacao` tira o
   * grupo do VÍNCULO da equipe (`categoria_times.grupo_id`), nunca do
   * jogo. Cada equipe segue somando na tabela do grupo dela.
   */
  grupoIndice: number | null;
  grupo: string | null;
  mandante: string;
  visitante: string;
  ordem: number;
}

/** Um grupo contra outro, pelos índices da lista de grupos. */
export type Cruzamento = [number, number];

export interface JogoDeMata {
  fase: FaseMata;
  nomeDaFase: string;
  ordem: number;
  mandanteRotulo: string;
  visitanteRotulo: string;
}

/** Monta a fase de grupos inteira, já com turno e returno se pedido. */
export function montarFaseDeGrupos(
  grupos: string[][],
  turnoReturno: boolean,
): JogoDeGrupo[] {
  const jogos: JogoDeGrupo[] = [];

  grupos.forEach((ids, gi) => {
    if (ids.length < 2) return;
    let rodadas = roundRobin(ids);
    if (turnoReturno) {
      // returno é o turno com o mando invertido
      rodadas = rodadas.concat(rodadas.map((r) => r.map(([a, b]) => [b, a] as [string, string])));
    }
    rodadas.forEach((doGrupo, ri) => {
      doGrupo.forEach(([m, v], idx) => {
        jogos.push({
          rodada: ri + 1,
          grupoIndice: gi,
          grupo: letra(gi),
          mandante: m,
          visitante: v,
          ordem: idx,
        });
      });
    });
  });

  return jogos;
}

/**
 * Confronto CRUZADO: cada equipe de um grupo enfrenta as do outro.
 *
 * ── POR QUE ISTO EXISTE ──────────────────────────────────────────────
 * Dois grupos nem sempre significam dois mini-campeonatos. Em muita
 * competição de base os grupos são divisões logísticas — manhã e tarde,
 * ginásio A e ginásio B — e o que se joga é A contra B. Sem esta opção,
 * a única saída era montar a tabela à mão, jogo por jogo.
 *
 * ── COMO AS RODADAS SAEM SEM NINGUÉM JOGAR DUAS VEZES ────────────────
 * Para um par de grupos é um quadrado latino: com N = max(|A|,|B|), na
 * rodada `r` a equipe `A[i]` pega `B[(i + r) % N]`. Cada combinação
 * aparece exatamente uma vez (dado (i,j), existe um único r que o
 * produz) e, dentro de uma rodada, cada equipe aparece no máximo uma
 * vez. Grupos de tamanhos diferentes funcionam: as posições que não
 * existem viram folga.
 *
 * ── E QUANDO UM GRUPO ENTRA EM DOIS CRUZAMENTOS ──────────────────────
 * Com três grupos não há como emparelhar todos de uma vez, e A×B + A×C
 * é um pedido legítimo. Só que aí A jogaria duas vezes na mesma rodada.
 * Por isso cada cruzamento começa na primeira rodada em que **os dois
 * grupos estão livres**: pares disjuntos correm em paralelo (o caso
 * comum, e o que dá menos rodadas) e pares que compartilham um grupo
 * entram em fila. Ninguém joga duas vezes no mesmo dia.
 */
export function montarConfrontoCruzado(
  grupos: string[][],
  cruzamentos: Cruzamento[],
  turnoReturno: boolean,
): JogoDeGrupo[] {
  const jogos: JogoDeGrupo[] = [];
  /** Primeira rodada livre de cada grupo. */
  const livreEm = new Map<number, number>();

  for (const [ga, gb] of cruzamentos) {
    const a = grupos[ga] ?? [];
    const b = grupos[gb] ?? [];
    if (!a.length || !b.length) continue;

    const n = Math.max(a.length, b.length);
    let rodadas: [string, string][][] = [];

    for (let r = 0; r < n; r++) {
      const daRodada: [string, string][] = [];
      for (let i = 0; i < n; i++) {
        const casa = a[i];
        const fora = b[(i + r) % n];
        if (casa == null || fora == null) continue;
        // o mando alterna por rodada, como no rodízio: sem isso o
        // grupo A jogaria o campeonato inteiro em casa
        daRodada.push(r % 2 === 0 ? [casa, fora] : [fora, casa]);
      }
      if (daRodada.length) rodadas.push(daRodada);
    }

    if (turnoReturno) {
      rodadas = rodadas.concat(
        rodadas.map((r) => r.map(([m, v]) => [v, m] as [string, string])),
      );
    }

    const inicio = Math.max(livreEm.get(ga) ?? 0, livreEm.get(gb) ?? 0);
    rodadas.forEach((daRodada, ri) => {
      daRodada.forEach(([m, v], idx) => {
        jogos.push({
          rodada: inicio + ri + 1,
          grupoIndice: null,
          grupo: null,
          mandante: m,
          visitante: v,
          ordem: idx,
        });
      });
    });

    const fim = inicio + rodadas.length;
    livreEm.set(ga, fim);
    livreEm.set(gb, fim);
  }

  // rodadas de cruzamentos diferentes se misturam; ordenar deixa a
  // tabela sair na ordem em que será jogada
  return jogos.sort((x, y) => x.rodada - y.rodada || x.ordem - y.ordem);
}

/**
 * O emparelhamento que a tela oferece pronto: A×B, C×D, E×F…
 *
 * Com número ímpar de grupos sobra um, e o que sobra é emparelhado com
 * o primeiro — senão as equipes dele não teriam jogo nenhum, que é o
 * tipo de buraco que só aparece no dia da partida.
 */
export function cruzamentosPadrao(numGrupos: number): Cruzamento[] {
  const pares: Cruzamento[] = [];
  for (let g = 0; g + 1 < numGrupos; g += 2) pares.push([g, g + 1]);
  if (numGrupos % 2 === 1 && numGrupos > 1) pares.push([numGrupos - 1, 0]);
  return pares;
}

/** Monta o chaveamento a partir da fase inicial escolhida. */
export function montarMataMata(
  faseInicial: FaseMata,
  numGrupos: number,
): JogoDeMata[] {
  const classificados = TIMES_POR_FASE[faseInicial];
  const fases = ORDEM_FASES.slice(ORDEM_FASES.indexOf(faseInicial));
  const pares = paresPrimeiraFase(numGrupos, classificados);
  const jogos: JogoDeMata[] = [];

  fases.forEach((fase, fi) => {
    const quantos = Math.max(1, classificados / 2 ** (fi + 1));
    for (let i = 0; i < quantos; i++) {
      jogos.push({
        fase,
        nomeDaFase: NOME_DA_FASE[fase],
        ordem: i,
        mandanteRotulo:
          fi === 0
            ? (pares[i]?.[0] ?? 'A definir')
            : `Vencedor ${NOME_DA_FASE[fases[fi - 1]]} ${i * 2 + 1}`,
        visitanteRotulo:
          fi === 0
            ? (pares[i]?.[1] ?? 'A definir')
            : `Vencedor ${NOME_DA_FASE[fases[fi - 1]]} ${i * 2 + 2}`,
      });
    }
  });

  return jogos;
}

/**
 * A vaga que um rótulo de mata-mata descreve.
 *
 * `grupo` é `null` quando a categoria tem chave única e o rótulo saiu como
 * "3º colocado" — aí a posição é na tabela inteira, não dentro de um grupo.
 */
export interface VagaDeClassificado {
  posicao: number;
  grupo: string | null;
}

const VAGA_COM_GRUPO = /^(\d+)º\s+Grupo\s+([A-Za-z])$/;
const VAGA_SEM_GRUPO = /^(\d+)º\s+colocado$/;

/**
 * Lê de volta o que `paresPrimeiraFase` escreveu.
 *
 * Só a PRIMEIRA fase eliminatória tem rótulo de classificado; da segunda em
 * diante é "Vencedor Semifinal 1", que quem preenche é o gatilho
 * `trg_avanca_mata_mata`. Por isso um rótulo que não casa devolve `null` em
 * vez de erro: significa "esta vaga não é minha".
 */
export function interpretarRotulo(
  rotulo: string | null | undefined,
): VagaDeClassificado | null {
  if (!rotulo) return null;
  const texto = rotulo.trim();

  const comGrupo = VAGA_COM_GRUPO.exec(texto);
  if (comGrupo) {
    return { posicao: Number(comGrupo[1]), grupo: comGrupo[2].toUpperCase() };
  }

  const semGrupo = VAGA_SEM_GRUPO.exec(texto);
  if (semGrupo) return { posicao: Number(semGrupo[1]), grupo: null };

  return null;
}
