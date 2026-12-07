import type { ReactNode } from 'react';
import { useDialogo } from '../lib/dialogo';

/**
 * A folha que sobe do rodapé.
 *
 * Nasceu dentro do `MenuLateral`, para o "Mais" do celular. O modo de
 * campo precisou da mesma coisa pelo mesmo motivo — e o motivo é o
 * polegar: no celular, conteúdo que aparece **abaixo** do que já está na
 * tela não aparece. Era o que acontecia na tela de operação, onde tocar
 * em "⚽ Gol" renderizava o formulário depois da cronologia, fora da
 * vista: parecia que o toque não tinha pegado.
 *
 * O que a folha carrega por desenho, e por isso vale ser um componente:
 * o véu que fecha ao toque fora, `role="dialog"` com `aria-modal`, o teto
 * de 85% da altura para a folha nunca cobrir a tela inteira, o
 * `env(safe-area-inset-bottom)` do iPhone com barra de gestos, e o
 * travamento da rolagem de trás — sem ele o dedo arrasta a página em vez
 * do conteúdo da folha.
 */
export function Folha({
  titulo,
  aoFechar,
  children,
  /** `lg:hidden` no menu; a folha do lance vale em qualquer largura. */
  className = '',
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  className?: string;
}) {
  // Esc e o travamento da rolagem nasceram aqui, para o menu do celular.
  // Saíram para `useDialogo` quando o modal centrado precisou dos mesmos
  // — e a folha ganhou de volta o que lhe faltava: o foco ENTRA ao
  // abrir, fica preso enquanto está aberta e VOLTA para quem a abriu.
  const painel = useDialogo(aoFechar);

  return (
    <div className={`fixed inset-0 z-50 flex flex-col justify-end ${className}`}>
      <button
        aria-label={`Fechar ${titulo}`}
        onClick={aoFechar}
        className="absolute inset-0 bg-slate-900/40"
      />
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        /* `tabIndex={-1}` é onde o foco pousa quando a folha não tem
           nenhum controle próprio — sem ele o foco ficaria no `<body>` */
        tabIndex={-1}
        className="relative max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <span className="font-semibold">{titulo}</span>
          <span className="flex-1" />
          <button
            onClick={aoFechar}
            className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-2 px-2 rounded-lg text-sm text-slate-500 transition hover:bg-slate-100"
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
