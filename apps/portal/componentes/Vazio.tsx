import type { ReactNode } from 'react';

/**
 * O estado vazio do portal (fase 4 da auditoria).
 *
 * Mesma régua do `Vazio` do painel: o vazio diz **o que não há**, **por
 * que**, e — quando existe — **qual é o próximo passo**. Tela em branco,
 * ou uma frase solta de quatro palavras, é lida como falha do sistema.
 *
 * É componente próprio e não o do painel porque o portal não herda nada
 * de lá: o painel é Tailwind, o portal é CSS em `globals.css`. A régua
 * viaja; o código, não.
 *
 * Diferença de propósito em relação ao painel, e é por isso que a maioria
 * das chamadas aqui não passa `acao`: quem lê o portal é o público, e
 * quase nada do que falta é ação dele. O "próximo passo" do portal é
 * normalmente **quando aquilo muda** — "os placares aparecem assim que as
 * partidas forem encerradas" —, não um botão.
 */
export function Vazio({
  titulo,
  children,
  acao,
}: {
  titulo: string;
  /** Por que está vazio e o que muda isso. Uma ou duas frases. */
  children?: ReactNode;
  /** O próximo passo, quando esta tela tem um para oferecer. */
  acao?: ReactNode;
}) {
  return (
    <div className="vazio">
      <p className="vazio-titulo">{titulo}</p>
      {children && <p className="vazio-porque">{children}</p>}
      {acao && <div className="vazio-acao">{acao}</div>}
    </div>
  );
}
