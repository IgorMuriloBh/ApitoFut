/**
 * O carregamento com a forma do que vai chegar (fase 3 da auditoria).
 *
 * A maioria das telas mostrava "Carregando…" em texto. O problema não é
 * feiura: é o SALTO. O texto ocupa uma linha, a lista ocupa dez, e a
 * página pula no instante em que os dados chegam — às vezes debaixo do
 * dedo que já estava descendo para tocar em algo.
 *
 * O esqueleto reserva a altura aproximada do conteúdo real, então a
 * página fica parada. E diz, sem palavras, o que está vindo: linhas de
 * lista não se confundem com cartões.
 *
 * `aria-hidden` e `role="status"` no invólucro: quem usa leitor de tela
 * ouve "carregando" uma vez, não a descrição de dez retângulos.
 */

export function Esqueleto({
  linhas = 3,
  formato = 'lista',
}: {
  linhas?: number;
  /** `lista` para linhas de tabela; `cartoes` para blocos de resumo. */
  formato?: 'lista' | 'cartoes';
}) {
  return (
    <div role="status" aria-busy="true" aria-label="Carregando">
      <span className="sr-only">Carregando…</span>

      {formato === 'cartoes' ? (
        <div aria-hidden className="grid grid-cols-2 gap-3 p-4">
          {Array.from({ length: linhas }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="h-3 w-20 rounded bg-slate-100 animate-pulse" />
              <div className="mt-3 h-6 w-10 rounded bg-slate-100 animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <ul aria-hidden className="divide-y divide-slate-100">
          {Array.from({ length: linhas }).map((_, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3">
              <span className="h-8 w-8 shrink-0 rounded-full bg-slate-100 animate-pulse" />
              <span className="flex-1 min-w-0">
                <span className="block h-3.5 w-2/5 rounded bg-slate-100 animate-pulse" />
                <span className="mt-2 block h-2.5 w-1/4 rounded bg-slate-100 animate-pulse" />
              </span>
              <span className="h-5 w-7 shrink-0 rounded bg-slate-100 animate-pulse" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
