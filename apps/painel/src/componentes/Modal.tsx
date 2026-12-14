import type { ReactNode } from 'react';
import { useDialogo } from '../lib/dialogo';
import { classeAcao } from './ui';

/**
 * O diálogo centrado.
 *
 * Existiam três cópias à mão — a ficha do atleta (`BaseDeAtletas`), o
 * "Configurar fases" (`ConfigurarFases`) e a decisão do empate
 * (`Sumula`) —, idênticas no véu, no `stopPropagation` do miolo e no
 * fechar ao clicar fora, e diferentes só na largura e na camada. O que
 * as três NÃO tinham era teclado: nenhuma fechava com Esc, duas não
 * declaravam `role="dialog"`, e em todas o foco continuava no `<body>`,
 * a 19 Tabs do primeiro controle (fase 6 da auditoria).
 *
 * Irmão da `Folha`, não substituto: a folha sobe do rodapé e é do
 * celular; o modal fica no meio e é de qualquer largura. As duas
 * compartilham o que importa, que é `useDialogo`.
 */
export function Modal({
  titulo,
  sub,
  icone,
  aoFechar,
  children,
  rodape,
  /** `max-w-lg` para uma pergunta, `max-w-4xl` para uma tabela. */
  largura = 'max-w-2xl',
  /** A folha é z-50; um modal aberto DE DENTRO de outra camada sobe. */
  camada = 'z-30',
}: {
  titulo: string;
  sub?: ReactNode;
  /** À esquerda do título — a foto do atleta, na ficha. */
  icone?: ReactNode;
  aoFechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
  largura?: string;
  camada?: string;
}) {
  const painel = useDialogo(aoFechar);

  return (
    <div
      className={`fixed inset-0 bg-black/40 grid place-items-center p-4 ${camada}`}
      onClick={aoFechar}
    >
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        className={`bg-white rounded-xl w-full ${largura} max-h-[90vh] overflow-auto outline-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="p-5 border-b border-slate-200 flex items-start gap-3">
          {icone}
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-lg">{titulo}</h2>
            {sub && <div className="text-xs text-slate-500">{sub}</div>}
          </div>
          <button
            type="button"
            onClick={aoFechar}
            aria-label={`Fechar ${titulo}`}
            className={`${classeAcao} text-slate-400 hover:text-slate-700 text-lg leading-none`}
          >
            ✕
          </button>
        </header>

        {children}

        {rodape && (
          <footer className="sticky bottom-0 px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-end gap-2">
            {rodape}
          </footer>
        )}
      </div>
    </div>
  );
}
