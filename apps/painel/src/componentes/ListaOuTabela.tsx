import type { ReactNode } from 'react';

/**
 * Tabela no computador, lista no celular (fase 3 da auditoria).
 *
 * ── POR QUE ROLAR DE LADO NÃO RESOLVE ────────────────────────────────
 * A fase 1 pôs as tabelas dentro de um contêiner de rolagem, e isso
 * impediu o pior: a página inteira andando de lado. Mas foi remendo.
 * Numa classificação de treze colunas ninguém compara o 2º com o 7º
 * deslizando — a pergunta "quem está na frente" exige ver as duas
 * pontas ao mesmo tempo, e deslizar é justamente perder uma delas.
 *
 * ── O QUE A COLUNA DECLARA ───────────────────────────────────────────
 * Cada coluna diz o PAPEL que tem quando a tabela vira lista:
 *
 *   inicio     — a ponta esquerda. A posição, o número da camisa.
 *   principal  — o nome. Toma a largura que sobrar e corta com reticências.
 *   fim        — a ponta direita. O número que decide: pontos, gols.
 *   apoio      — o resto, numa linha menor embaixo: "3V 0E 0D · SG +5".
 *
 * No computador todas viram coluna, na ordem em que vieram. A decisão
 * de o que é essencial é de quem monta a tela, não deste componente:
 * em classificação o que decide são pontos, em artilharia são gols.
 */

export interface ColunaDaLista<T> {
  chave: string;
  /** Cabeçalho da coluna, no computador. */
  titulo: string;
  /** Como a coluna se identifica na linha de apoio. Sem isto, usa `titulo`. */
  rotuloCurto?: string;
  papel?: 'inicio' | 'principal' | 'fim' | 'apoio';
  alinhamento?: 'esquerda' | 'centro' | 'direita';
  /** Classe de largura da coluna, no computador. */
  largura?: string;
  celula: (linha: T) => ReactNode;
  /** Dica no cabeçalho, para sigla que não se explica sozinha. */
  titulolongo?: string;
}

const ALINHA = {
  esquerda: 'text-left',
  centro: 'text-center',
  direita: 'text-right',
} as const;

export function ListaOuTabela<T>({
  colunas,
  linhas,
  chave,
  vazio,
}: {
  colunas: ColunaDaLista<T>[];
  linhas: T[];
  chave: (linha: T) => string;
  /** O que mostrar quando não há linha nenhuma. */
  vazio?: ReactNode;
}) {
  if (!linhas.length && vazio) return <>{vazio}</>;

  const inicio = colunas.find((c) => c.papel === 'inicio');
  const principal = colunas.find((c) => c.papel === 'principal');
  const fim = colunas.find((c) => c.papel === 'fim');
  const apoio = colunas.filter((c) => !c.papel || c.papel === 'apoio');

  return (
    <>
      {/* -------------------------------------------- celular: lista */}
      <ul className="sm:hidden divide-y divide-slate-100">
        {linhas.map((linha) => (
          <li key={chave(linha)} className="flex items-center gap-3 px-4 py-2.5">
            {inicio && (
              <span className="shrink-0 min-w-5 text-center text-sm font-semibold tabular-nums text-slate-400">
                {inicio.celula(linha)}
              </span>
            )}

            <div className="flex-1 min-w-0">
              {principal && (
                <div className="truncate text-sm font-medium">
                  {principal.celula(linha)}
                </div>
              )}
              {apoio.length > 0 && (
                /* flex com `gap` em vez de separador `·` entre os itens:
                   com apoio suficiente para quebrar em duas linhas, o
                   ponto ficava pendurado no fim da primeira, parecendo
                   que o número seguinte tinha sumido. O par
                   valor-em-negrito + rótulo-claro já delimita sozinho.
                   Mesmo conserto que a fase 2 do portal fez lá. */
                <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500">
                  {apoio.map((c) => (
                    /* `min-w-0 break-words`: um item de apoio pode ser um
                       token sem espaço — e-mail, endereço — e sem isto ele
                       atravessa a coluna da direita em vez de quebrar.
                       `flex-wrap` sozinho não parte palavra. */
                    <span key={c.chave} className="min-w-0 break-words">
                      <span className="tabular-nums">{c.celula(linha)}</span>
                      {(c.rotuloCurto ?? c.titulo) && (
                        <span className="ml-0.5">{c.rotuloCurto ?? c.titulo}</span>
                      )}
                    </span>
                  ))}
                </p>
              )}
            </div>

            {fim && (
              <span className="shrink-0 text-lg font-bold tabular-nums">
                {fim.celula(linha)}
              </span>
            )}
          </li>
        ))}
      </ul>

      {/* ------------------------------------- computador: a tabela */}
      {/* continua com rolagem própria: mesmo no computador uma
          classificação cheia pode passar da largura do cartão */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-500 border-b border-slate-200">
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  title={c.titulolongo}
                  className={`px-2 py-2 font-medium ${c.largura ?? ''} ${
                    ALINHA[c.alinhamento ?? 'esquerda']
                  }`}
                >
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.map((linha) => (
              <tr key={chave(linha)}>
                {colunas.map((c) => (
                  <td
                    key={c.chave}
                    className={`px-2 py-2 ${ALINHA[c.alinhamento ?? 'esquerda']} ${
                      c.papel === 'fim' ? 'font-bold tabular-nums' : ''
                    } ${c.papel === 'apoio' || !c.papel ? 'tabular-nums' : ''}`}
                  >
                    {c.celula(linha)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
