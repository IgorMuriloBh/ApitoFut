import type { ReactNode } from 'react';

/**
 * Tabela no computador, lista no celular — o primitivo que o portal não
 * tinha (fase 2 da auditoria do portal).
 *
 * ── POR QUE ESTE COMPONENTE EXISTE ───────────────────────────────────
 * `.cartao` é `overflow: hidden`. A classificação é mais larga que o
 * cartão abaixo de ~445 px, e as colunas que sobram não rolam: SOMEM.
 * Sem barra, sem sombra, sem nada dizendo que existe mais à direita —
 * e a primeira a sair é o SG, que é critério de desempate. A tabela
 * mostrava a ordem das equipes e escondia o número que explica a ordem.
 *
 * ── POR QUE ROLAR DE LADO NÃO BASTA ──────────────────────────────────
 * Envolver a tabela em `overflow-x: auto` devolve o dado ao alcance do
 * dedo, e é o que esta classe faz no computador. Mas não responde "quem
 * está na frente": comparar o 2º com o 7º exige ver as duas pontas ao
 * mesmo tempo, e deslizar é justamente perder uma delas. No celular a
 * tabela vira LISTA, com o número que decide fixo na direita.
 *
 * ── O QUE A COLUNA DECLARA ───────────────────────────────────────────
 * Cada coluna diz o PAPEL que tem quando a tabela vira lista:
 *
 *   inicio     — a ponta esquerda. A posição, o número da camisa.
 *   principal  — o nome. Toma a largura que sobrar e corta com reticências.
 *   fim        — a ponta direita. O número que decide: pontos, gols.
 *   apoio      — o resto, numa linha menor embaixo: "3V · 0E · 0D · 5SG".
 *
 * No computador todas viram coluna, na ordem em que vieram. Qual é
 * essencial é decisão de quem monta a tela, não deste componente: em
 * classificação o que decide são pontos, em artilharia são gols.
 *
 * ── POR QUE AS DUAS FORMAS SAEM NO HTML ──────────────────────────────
 * O portal é SSR: uma única resposta serve celular e computador, e quem
 * escolhe é a media query (`globals.css`, 640 px). Então as duas formas
 * são renderizadas e uma fica `display: none` — que é também o que faz o
 * leitor de tela anunciar só a forma visível. É o mesmo desenho do
 * `ListaOuTabela` do painel; a diferença é que lá quem alterna é o
 * Tailwind (`sm:hidden`) e aqui é CSS escrito à mão, porque o portal não
 * tem framework de estilo.
 *
 * ── A SIGLA PRECISA DE LEGENDA FALADA ────────────────────────────────
 * Na tabela quem explica "SG" é o `<th>`. Na lista não há cabeçalho, e
 * um leitor de tela anunciaria "um jota, um vê, zero é" — pior do que a
 * tabela cortada, que ao menos tinha os cabeçalhos (corte de CSS não
 * esconde nada de quem ouve a página). Então cada número carrega o nome
 * por extenso em texto invisível, e a sigla visível sai do fluxo falado
 * com `aria-hidden`. Ouve-se "1 Jogos · 1 Vitórias … 3 Pontos".
 */

export interface ColunaDaLista<T> {
  chave: string;
  /** Cabeçalho da coluna, no computador. */
  titulo: string;
  /**
   * Como a coluna se identifica na linha de apoio. Sem isto, usa `titulo`.
   * String VAZIA é válida e significa "a célula já se explica" — é o caso
   * do aproveitamento, onde "66,7%" com um rótulo "%" viraria "66,7%%".
   */
  rotuloCurto?: string;
  papel?: 'inicio' | 'principal' | 'fim' | 'apoio';
  alinhamento?: 'esquerda' | 'centro' | 'direita';
  /** Largura da coluna no computador, em px. */
  largura?: number;
  /** Dica no cabeçalho, para sigla que não se explica sozinha. */
  tituloLongo?: string;
  celula: (linha: T) => ReactNode;
}

const ALINHA = {
  esquerda: 'left',
  centro: 'center',
  direita: 'right',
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
  /**
   * O que mostrar quando não há linha nenhuma — normalmente um `Vazio`.
   *
   * Vai para a tela como veio, sem embrulho: quem monta a tela decide a
   * forma. Envolvendo num `<p>`, como era antes da fase 4, um `Vazio`
   * passado aqui produziria `<div>` dentro de `<p>` — HTML inválido, que
   * o navegador conserta fechando o parágrafo antes da hora.
   */
  vazio?: ReactNode;
}) {
  if (!linhas.length) {
    return vazio ? <>{vazio}</> : null;
  }

  const inicio = colunas.find((c) => c.papel === 'inicio');
  const principal = colunas.find((c) => c.papel === 'principal');
  const fim = colunas.find((c) => c.papel === 'fim');
  const apoio = colunas.filter((c) => !c.papel || c.papel === 'apoio');

  return (
    <>
      {/* ---------------------------------------------- celular: lista */}
      <ul className="lista-estreita">
        {linhas.map((linha) => (
          <li key={chave(linha)}>
            {inicio && <span className="lista-inicio">{inicio.celula(linha)}</span>}

            <div className="lista-miolo">
              {principal && (
                <div className="lista-principal">{principal.celula(linha)}</div>
              )}
              {apoio.length > 0 && (
                <p className="lista-apoio">
                  {apoio.map((c) => (
                    <span key={c.chave}>
                      <b>{c.celula(linha)}</b>
                      <span aria-hidden="true">{c.rotuloCurto ?? c.titulo}</span>
                      <span className="so-leitor"> {c.tituloLongo ?? c.titulo}</span>
                    </span>
                  ))}
                </p>
              )}
            </div>

            {fim && (
              <span className="lista-fim">
                {fim.celula(linha)}
                <span className="so-leitor"> {fim.tituloLongo ?? fim.titulo}</span>
              </span>
            )}
          </li>
        ))}
      </ul>

      {/* ------------------------------------- computador: a tabela */}
      {/* com rolagem própria: mesmo no computador uma classificação de
          treze colunas passa da largura do cartão, e `.cartao` é
          `overflow: hidden` — sem isto, cortaria ali também */}
      <div className="tabela-larga">
        <table>
          <thead>
            <tr>
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  title={c.tituloLongo}
                  style={{
                    width: c.largura,
                    textAlign: ALINHA[c.alinhamento ?? 'esquerda'],
                  }}
                >
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={chave(linha)}>
                {colunas.map((c) => (
                  <td
                    key={c.chave}
                    className={c.papel === 'fim' ? 'decide' : undefined}
                    style={{ textAlign: ALINHA[c.alinhamento ?? 'esquerda'] }}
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
