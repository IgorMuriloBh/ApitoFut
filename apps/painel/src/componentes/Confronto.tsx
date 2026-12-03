import { EquipeComEscudo } from './Escudo';
import { formataData } from '../lib/dominio';
import type { JogoDaTabela } from '../lib/api';

/**
 * O confronto — mandante, visitante e placar (fase 2 da auditoria).
 *
 * ── POR QUE ISTO VIROU COMPONENTE ───────────────────────────────────
 * A linha do jogo era desenhada em três telas, sempre do mesmo jeito:
 * `mandante — placar — visitante`, com `min-w-52` em cada lado. Dois
 * blocos de 208 px e um placar não cabem em 375 px, então a linha
 * quebrava — e quebrava do pior jeito possível, com o placar ficando
 * colado no mandante e o visitante caindo sozinho para a linha de
 * baixo. Quem lia não sabia quem tinha ganhado sem parar para
 * interpretar.
 *
 * Não é defeito só de estética: a arte de divulgação e a súmula
 * impressa saem do mesmo modelo mental de confronto. Quando a tela
 * ensina errado quem é mandante, o operador confere errado o que
 * imprime.
 *
 * ── DUAS FORMAS, UM SÓ CONCEITO ─────────────────────────────────────
 * Acima de 640 px, a linha de sempre: o confronto lido da esquerda para
 * a direita, como num cartaz.
 *
 * Abaixo, um MARCADOR: as equipes empilhadas, os gols alinhados numa
 * coluna à direita. É como um placar de ginásio se lê, e resolve o
 * problema pela raiz — não há par para quebrar. O vencedor ganha peso,
 * então o resultado se lê num relance.
 *
 * As duas formas vivem no DOM e se alternam por `hidden`, que também
 * as tira da árvore de acessibilidade: o leitor de tela anuncia uma só.
 */

export function Confronto({ jogo: j }: { jogo: JogoDaTabela }) {
  const temPlacar = j.placar !== null;
  const mandanteVenceu = temPlacar && j.placar!.mandante > j.placar!.visitante;
  const visitanteVenceu = temPlacar && j.placar!.visitante > j.placar!.mandante;

  /** O que vai no lugar do placar quando o jogo ainda não aconteceu. */
  const aindaSemPlacar = j.hora ?? '—';

  const quando = (
    <>
      {j.data ? formataData(j.data) : 'sem data'}
      {j.hora && temPlacar ? ` · ${j.hora}` : ''}
      {j.campo && <span className="block text-[11px] text-slate-400">📍 {j.campo.nome}</span>}
    </>
  );

  return (
    <>
      {/* ------------------------------------- celular: um marcador */}
      <div className="sm:hidden">
        <div className="flex items-center gap-2.5 py-1">
          <EquipeComEscudo
            nome={j.mandante.nome}
            url={j.mandante.escudoUrl}
            className={`flex-1 min-w-0 ${mandanteVenceu ? 'font-semibold' : ''}`}
          />
          <span
            className={`shrink-0 tabular-nums text-lg font-bold ${
              mandanteVenceu ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            {temPlacar ? j.placar!.mandante : ''}
          </span>
        </div>

        <div className="flex items-center gap-2.5 py-1">
          <EquipeComEscudo
            nome={j.visitante.nome}
            url={j.visitante.escudoUrl}
            className={`flex-1 min-w-0 ${visitanteVenceu ? 'font-semibold' : ''}`}
          />
          <span
            className={`shrink-0 tabular-nums text-lg font-bold ${
              visitanteVenceu ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            {temPlacar ? j.placar!.visitante : ''}
          </span>
        </div>

        <p className="mt-1 text-xs text-slate-500">
          {/* sem placar, o horário é a informação principal e sobe para cá:
              no marcador ele ficaria numa coluna de gols vazia */}
          {!temPlacar && j.hora ? <span className="font-medium">{j.hora} · </span> : null}
          {quando}
        </p>
      </div>

      {/* --------------------------------- computador: a linha de sempre */}
      <div className="hidden sm:flex flex-wrap items-center gap-3">
        <EquipeComEscudo
          nome={j.mandante.nome}
          url={j.mandante.escudoUrl}
          className="flex-1 min-w-52 justify-end text-right"
        />
        <span
          className={`px-2.5 py-0.5 rounded-lg font-bold text-xs tabular-nums ${
            temPlacar ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {temPlacar
            ? `${j.placar!.mandante} × ${j.placar!.visitante}`
            : aindaSemPlacar}
        </span>
        <EquipeComEscudo
          nome={j.visitante.nome}
          url={j.visitante.escudoUrl}
          className="flex-1 min-w-52"
        />
        <span className="text-xs text-slate-500 text-right">{quando}</span>
      </div>
    </>
  );
}
