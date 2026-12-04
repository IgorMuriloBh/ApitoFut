import type { ReactNode } from 'react';

/**
 * O estado vazio (fase 2 da auditoria).
 *
 * Tela em branco é lida como falha do sistema. O vazio precisa dizer
 * três coisas, nesta ordem: **o que não há**, **por que**, e **qual é o
 * próximo passo**.
 *
 * O modelo é a Central ao vivo, que já acertava sozinha: "Nenhuma
 * partida agendada. Gere a tabela de jogos primeiro." Diz o que falta e
 * para onde ir, sem pedir desculpa e sem culpar ninguém. Este
 * componente só padroniza a forma para que todas as telas falem assim.
 *
 * `acao` é opcional de propósito: há vazio que não tem próximo passo
 * nesta tela — o ranking só enche quando houver jogo encerrado, e não
 * existe botão que faça isso acontecer.
 */

export function Vazio({
  titulo,
  icone,
  children,
  acao,
}: {
  titulo: string;
  /**
   * Um emoji, quando a tela tem um que diga de que assunto se trata —
   * 🎟 evento, 👥 cliente, 🍺 produto. Não é enfeite: numa conta com
   * sete telas de dinheiro parecidas, ele é o que distingue à distância
   * de um braço qual delas está vazia. `aria-hidden` porque o título
   * logo abaixo já diz a mesma coisa em palavras.
   */
  icone?: string;
  /** Por que está vazio e o que muda isso. Uma ou duas frases. */
  children?: ReactNode;
  /** O botão do próximo passo, quando esta tela tem um. */
  acao?: ReactNode;
}) {
  return (
    <div className="px-6 py-10 text-center">
      {icone && (
        <p aria-hidden className="text-4xl mb-3">
          {icone}
        </p>
      )}
      <p className="font-medium">{titulo}</p>
      {children && (
        <p className="mt-1.5 mx-auto max-w-sm text-sm text-slate-500">
          {children}
        </p>
      )}
      {acao && <div className="mt-4 flex justify-center">{acao}</div>}
    </div>
  );
}
