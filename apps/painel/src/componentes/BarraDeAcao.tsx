import type { ReactNode } from 'react';

/**
 * A confirmação que acompanha o dedo (fase 2 da auditoria).
 *
 * Formulários longos — configuração da categoria, cadastro do evento —
 * passam de duas telas de altura no celular, e o botão de salvar fica no
 * topo. Quem termina de mexer no último campo precisa rolar de volta
 * para confirmar, e quem não rola sai da tela achando que salvou.
 *
 * Esta barra aparece **só quando há algo a salvar** e **só no celular**:
 * no computador o botão do topo já está à vista. Ela se encaixa acima da
 * barra de navegação, que ocupa os 56 px de baixo.
 */

export function BarraDeAcao({
  visivel,
  children,
  acao,
}: {
  /** Só aparece quando há mudança pendente. Barra sempre presente vira paisagem. */
  visivel: boolean;
  /** O que está pendente, em poucas palavras. */
  children?: ReactNode;
  acao: ReactNode;
}) {
  if (!visivel) return null;

  return (
    <div
      className="lg:hidden fixed inset-x-0 bottom-14 z-30 flex items-center gap-3 border-t border-amber-200 bg-amber-50 px-4 py-2.5 shadow-[0_-4px_12px_rgba(15,23,42,.06)]"
      role="status"
    >
      {children && (
        <span className="flex-1 min-w-0 text-xs font-medium text-amber-900">
          {children}
        </span>
      )}
      <div className="shrink-0">{acao}</div>
    </div>
  );
}
