import { useState } from 'react';
import { api, type AtletaInscrito, type LanceDaCronologia } from '../lib/api';
import { lance as aparencia, SEM_ATLETA } from '../lib/dominio';
import { classeAcao } from './ui';
import { Botao, Cartao, classeEntrada } from './ui';

/**
 * Cronologia do jogo enquanto se opera a súmula.
 *
 * Sem ela o operador lançava às cegas: o POST devolvia só o lance criado e
 * o placar, e um gol atribuído ao atleta errado só aparecia na súmula
 * impressa — ou na reclamação da equipe no vestiário.
 *
 * Corrigir aqui altera **atleta, equipe e assistência**. Minuto e período
 * são imutáveis por regra (CLAUDE.md): o tempo nasce no servidor no
 * instante do registro, e reescrevê-lo depois desfaria a cronologia.
 */

/**
 * Ícone, rótulo e cor vêm de `lib/dominio.ts`.
 *
 * Esta tabela tinha nove dos dezenove tipos que a API aceita, e um tipo
 * fora dela caía no `tipo.replace(/_/g,' ')` — "desarme" em minúsculas,
 * sem ícone. O organizador pode habilitar qualquer um dos dezessete em
 * "Campos da súmula": o conjunto não é fechado.
 */

export function Timeline({
  lances,
  mandante,
  visitante,
  podeEditar,
  jogoId,
  aoMudar,
  recolhida = false,
}: {
  lances: LanceDaCronologia[];
  mandante: { id: string; nome: string; atletas: AtletaInscrito[] };
  visitante: { id: string; nome: string; atletas: AtletaInscrito[] };
  /** Jogo encerrado ainda permite correção; agendado, não. */
  podeEditar: boolean;
  jogoId: string;
  aoMudar: () => void;
  /**
   * No modo de campo a cronologia começa com os três últimos lances: ela
   * é conferência, e os botões de lançar é que precisam estar à mão. Quem
   * quer corrigir abre a lista inteira num toque.
   */
  recolhida?: boolean;
}) {
  const [editando, setEditando] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tudo, setTudo] = useState(false);

  // a API devolve do mais recente para o mais antigo
  // (`orderBy: periodo desc, minuto desc`), então os últimos são os do topo
  const encolhida = recolhida && !tudo && lances.length > 3;
  const visiveis = encolhida ? lances.slice(0, 3) : lances;

  async function agir(acao: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      setEditando(null);
      aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao
      titulo="Timeline"
      sub={
        podeEditar
          ? 'Clique em um lance para corrigi-lo'
          : 'Cronologia da partida'
      }
    >
      {erro && (
        <p className="mx-5 mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {erro}
        </p>
      )}

      {lances.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          Nenhum lance registrado ainda.
        </p>
      ) : (
        <div
          className={`p-3 space-y-2 ${encolhida ? '' : 'max-h-[28rem] overflow-y-auto'}`}
        >
          {visiveis.map((l) => {
            const visual = aparencia(l.tipo);
            const doMandante = l.timeId === mandante.id;

            return (
              <div key={l.id} className="border border-slate-200 rounded-xl">
                <div className="flex items-center gap-3 px-3 py-2">
                  <span className="text-xs font-bold text-slate-400 w-10 shrink-0 tabular-nums">
                    {l.minuto}'
                    <span className="block text-[10px] font-normal">
                      {l.periodo}ºT
                    </span>
                  </span>

                  <span className="text-lg leading-none">{visual.icone}</span>

                  <span className="flex-1 min-w-0">
                    <span className="text-sm font-medium">
                      {visual.rotulo}
                      {l.atleta && ` — ${l.atleta}`}
                      {l.golContra && ' (contra)'}
                      {l.penaltiConvertido === false && ' (perdido)'}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {l.equipe ?? (doMandante ? mandante.nome : visitante.nome)}
                      {l.assistencia && ` · assist. ${l.assistencia}`}
                    </span>
                  </span>

                  {podeEditar && (
                    <span className="flex gap-1 shrink-0">
                      <button
                        onClick={() => setEditando(editando === l.id ? null : l.id)}
                        className={`${classeAcao} text-xs text-slate-400 hover:text-slate-900`}
                        aria-label="Corrigir atleta ou equipe deste lance"
                        title="Corrigir atleta ou equipe"
                      >
                        ✎
                      </button>
                      <button
                        disabled={ocupado}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Excluir este lance (${visual.rotulo}${l.atleta ? ` — ${l.atleta}` : ''})?`,
                            )
                          ) {
                            void agir(() => api.removerLance(jogoId, l.id));
                          }
                        }}
                        className={`${classeAcao} text-xs text-slate-400 hover:text-red-600`}
                        aria-label="Excluir este lance"
                        title="Excluir lance"
                      >
                        ✕
                      </button>
                    </span>
                  )}
                </div>

                {editando === l.id && (
                  <Correcao
                    lance={l}
                    mandante={mandante}
                    visitante={visitante}
                    ocupado={ocupado}
                    aoCancelar={() => setEditando(null)}
                    aoSalvar={(dados) =>
                      agir(() => api.editarLance(jogoId, l.id, dados))
                    }
                  />
                )}
              </div>
            );
          })}

          {encolhida && (
            <button
              onClick={() => setTudo(true)}
              className={`${classeAcao} w-full justify-center text-sm text-marca font-medium`}
            >
              Ver todos os {lances.length} lances
            </button>
          )}
        </div>
      )}
    </Cartao>
  );
}

function Correcao({
  lance,
  mandante,
  visitante,
  ocupado,
  aoSalvar,
  aoCancelar,
}: {
  lance: LanceDaCronologia;
  mandante: { id: string; nome: string; atletas: AtletaInscrito[] };
  visitante: { id: string; nome: string; atletas: AtletaInscrito[] };
  ocupado: boolean;
  aoSalvar: (dados: Record<string, unknown>) => void;
  aoCancelar: () => void;
}) {
  const [timeId, setTimeId] = useState(lance.timeId ?? mandante.id);
  const [atletaId, setAtletaId] = useState(lance.atletaId ?? '');
  const [assistenciaId, setAssistenciaId] = useState(
    lance.assistenciaAtletaId ?? '',
  );

  const elenco = (timeId === mandante.id ? mandante : visitante).atletas;
  const exigeAtleta = !SEM_ATLETA.includes(lance.tipo);
  const aceitaAssistencia = lance.tipo === 'gol' || lance.tipo === 'penalti';

  return (
    <div className="px-3 pb-3 pt-1 border-t border-slate-100 bg-slate-50/60 rounded-b-xl">
      <p className="text-[11px] text-slate-500 mb-2">
        Minuto e período não mudam — o tempo foi gravado pelo servidor no
        instante do lance.
      </p>

      <div className="grid sm:grid-cols-3 gap-2">
        <label>
          <span className="block text-[11px] text-slate-500 mb-1">Equipe</span>
          <select
            className={classeEntrada}
            value={timeId}
            onChange={(e) => {
              setTimeId(e.target.value);
              // trocar de equipe invalida o atleta escolhido: ele é do
              // elenco da outra
              setAtletaId('');
              setAssistenciaId('');
            }}
          >
            <option value={mandante.id}>{mandante.nome}</option>
            <option value={visitante.id}>{visitante.nome}</option>
          </select>
        </label>

        {exigeAtleta && (
          <label>
            <span className="block text-[11px] text-slate-500 mb-1">Atleta</span>
            <select
              className={classeEntrada}
              value={atletaId}
              onChange={(e) => setAtletaId(e.target.value)}
            >
              <option value="">Selecione…</option>
              {elenco.map((a) => (
                <option key={a.atletaId} value={a.atletaId}>
                  {a.numero ? `${a.numero} · ` : ''}
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
        )}

        {aceitaAssistencia && (
          <label>
            <span className="block text-[11px] text-slate-500 mb-1">
              Assistência
            </span>
            <select
              className={classeEntrada}
              value={assistenciaId}
              onChange={(e) => setAssistenciaId(e.target.value)}
            >
              <option value="">Sem assistência</option>
              {/* a assistência nunca é do próprio autor do gol (CLAUDE.md) */}
              {elenco
                .filter((a) => a.atletaId !== atletaId)
                .map((a) => (
                  <option key={a.atletaId} value={a.atletaId}>
                    {a.nome}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex justify-end gap-2 mt-3">
        <Botao variante="neutro" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao
          disabled={ocupado || (exigeAtleta && !atletaId)}
          onClick={() =>
            aoSalvar({
              timeId,
              atletaId: exigeAtleta ? atletaId : null,
              assistenciaAtletaId: aceitaAssistencia
                ? assistenciaId || null
                : null,
              golContra: lance.golContra ?? undefined,
              penaltiConvertido: lance.penaltiConvertido ?? undefined,
            })
          }
        >
          {ocupado ? 'Salvando…' : 'Salvar correção'}
        </Botao>
      </div>
    </div>
  );
}
