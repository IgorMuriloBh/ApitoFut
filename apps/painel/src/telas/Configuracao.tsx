import { useCallback, useEffect, useState } from 'react';
import { Alerta, Botao, Cartao, classeAcao, classeEntrada } from '../componentes/ui';
import { BarraDeAcao } from '../componentes/BarraDeAcao';
import { api, type ConfiguracaoDaCategoria, type CompeticaoDoPainel } from '../lib/api';
import { podeEscrever } from '../lib/permissoes';
import { Esqueleto } from '../componentes/Esqueleto';
import { lance } from '../lib/dominio';

/**
 * Configuração da categoria (RF005) — `VIEWS.configuracao` no protótipo.
 *
 * A configuração é **por categoria**: o seletor no topo troca de alvo, e
 * "replicar" copia para as irmãs. Salvar é explícito, não a cada clique —
 * são muitos campos, e um POST por toggle transformaria uma revisão de
 * regras em dezenas de gravações parciais.
 */

const ROTULO_COLUNA: Record<string, string> = {
  pontos: 'Pontos',
  jogos: 'Jogos',
  vitorias: 'Vitórias',
  empates: 'Empates',
  derrotas: 'Derrotas',
  gols_pro: 'Gols pró',
  gols_contra: 'Gols contra',
  saldo_gols: 'Saldo de gols',
  porcentagem: 'Aproveitamento (%)',
  cartao_amarelo: 'Cartões amarelos',
  cartao_vermelho: 'Cartões vermelhos',
  cartao_azul: 'Cartões azuis',
  coluna_extra: 'Coluna extra (ajuste manual)',
};

const ROTULO_ATLETA: Record<string, string> = {
  apelido: 'Apelido',
  foto: 'Foto',
  cpf: 'CPF',
  rg: 'RG',
  certidao_nascimento: 'Certidão de nascimento',
  data_nascimento: 'Data de nascimento',
  posicao: 'Posição',
  numero_camisa: 'Número da camisa',
  celular: 'Celular',
  email: 'E-mail',
  passaporte: 'Passaporte',
  titulo_eleitor: 'Título de eleitor',
  genero: 'Gênero',
  responsavel: 'Responsável (menor de idade)',
  nacionalidade: 'Nacionalidade',
  documentos_anexo: 'Anexo de documentos',
};

type Aba = 'regras' | 'inscricoes' | 'classificacao' | 'ficha';

const ABAS: [Aba, string][] = [
  ['regras', '1. Regras'],
  ['classificacao', '2. Classificação e súmula'],
  ['inscricoes', '3. Inscrições'],
  ['ficha', '4. Ficha do atleta'],
];

function Interruptor({
  rotulo,
  valor,
  aoMudar,
  desabilitado,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (v: boolean) => void;
  desabilitado?: boolean;
}) {
  return (
    <label
      className={`flex items-center gap-3 py-2 border-b border-slate-100 last:border-0 ${
        desabilitado ? 'opacity-50' : 'cursor-pointer'
      }`}
    >
      <input
        type="checkbox"
        checked={valor}
        disabled={desabilitado}
        onChange={(e) => aoMudar(e.target.checked)}
        className="w-4 h-4 accent-marca"
      />
      <span className="text-sm flex-1">{rotulo}</span>
    </label>
  );
}

function Numero({
  rotulo,
  valor,
  minimo = 0,
  aoMudar,
}: {
  rotulo: string;
  valor: number;
  minimo?: number;
  aoMudar: (v: number) => void;
}) {
  return (
    /*
     * Empilha no celular. Com o campo de 96 px ao lado, sobravam ~160 px
     * para o rótulo, e "Jogos suspensos por vermelho" virava quatro
     * linhas enquanto o número ficava sozinho na primeira.
     */
    <label className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 py-2 border-b border-slate-100 last:border-0">
      <span className="text-sm sm:flex-1">{rotulo}</span>
      <input
        type="number"
        min={minimo}
        value={valor}
        onChange={(e) => aoMudar(Number(e.target.value))}
        className={`${classeEntrada} sm:w-24 text-center`}
      />
    </label>
  );
}

export function Configuracao({ competicao }: { competicao: CompeticaoDoPainel }) {
  const [categoriaId, setCategoriaId] = useState(competicao.categorias[0]?.id ?? '');
  const [cfg, setCfg] = useState<ConfiguracaoDaCategoria | null>(null);
  const [aba, setAba] = useState<Aba>('regras');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  /**
   * Há marcação feita e ainda não gravada.
   *
   * Salvar é explícito nesta tela, e trocar de categoria recarrega tudo —
   * quem marcava "pedir foto" e mudava o seletor perdia a marcação sem
   * ver nada acontecer, e depois descobria pela área da equipe que o
   * campo não era pedido. O aviso é o que faltava.
   */
  const [sujo, setSujo] = useState(false);

  const carregar = useCallback(async () => {
    if (!categoriaId) return;
    setErro(null);
    try {
      setCfg(await api.configuracao(categoriaId));
      setSujo(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar.');
    }
  }, [categoriaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!competicao.categorias.length) {
    return (
      <Cartao titulo="Configuração">
        <p className="p-8 text-center text-sm text-slate-500">
          Crie uma categoria primeiro.
        </p>
      </Cartao>
    );
  }
  if (!cfg) {
    return (
      <Cartao titulo="Configuração">
        {erro ? (
          <div className="p-5">
            <Alerta tom="erro">{erro}</Alerta>
          </div>
        ) : (
          <Esqueleto linhas={6} />
        )}
      </Cartao>
    );
  }

  const mexer = (mudanca: Partial<ConfiguracaoDaCategoria>) => {
    setAviso(null);
    setSujo(true);
    setCfg({ ...cfg, ...mudanca });
  };

  /** Trocar de categoria recarrega: confirma antes de descartar. */
  function trocarCategoria(id: string) {
    if (
      sujo &&
      !window.confirm(
        'Há alterações não salvas nesta categoria. Trocar agora descarta o que foi marcado. Continuar?',
      )
    ) {
      return;
    }
    setCategoriaId(id);
  }

  async function salvar() {
    setErro(null);
    setAviso(null);
    setSalvando(true);
    try {
      await api.salvarConfiguracao(categoriaId, cfg!);
      // recarrega em vez de confiar no estado local: o servidor pode ter
      // podado critério de coluna escondida, e a tela precisa mostrar o
      // que ficou de fato gravado
      await carregar();
      setAviso('Configuração salva.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function replicar() {
    // a réplica lê do BANCO, não da tela: marcar e replicar sem salvar
    // propagaria a configuração antiga, e o organizador sairia achando
    // que as quatro categorias ficaram iguais ao que ele está vendo
    if (sujo) {
      setErro(
        'Salve a configuração desta categoria antes de replicar — a réplica copia o que está gravado.',
      );
      return;
    }
    if (
      !window.confirm(
        `Replicar a configuração de "${cfg!.categoria.nome}" para as outras categorias desta competição?`,
      )
    ) {
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      const r = await api.replicarConfiguracao(categoriaId);
      setAviso(`Configuração replicada para ${r.replicadas} categoria(s).`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao replicar.');
    } finally {
      setSalvando(false);
    }
  }

  const colunasVisiveis = cfg.opcoes.colunas.filter((c) => cfg.colunas[c]);

  return (
    /* aqui o form é da TELA inteira, e não de um bloco, porque a tela
       inteira tem uma ação só: "Salvar configuração". Os campos de
       número estão espalhados por sete cartões, e o botão mora no
       cabeçalho — o Enter num deles salva tudo, que é o que a tela já
       fazia pelo botão. */
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!salvando && podeEscrever('estrutura')) void salvar();
      }}
    >
      <Cartao>
        <div className="p-4 flex flex-wrap gap-3 items-center">
          <label className="text-sm font-medium">Configurando a categoria:</label>
          <select
            className={`${classeEntrada} max-w-64`}
            value={categoriaId}
            onChange={(e) => trocarCategoria(e.target.value)}
          >
            {competicao.categorias.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nome}
              </option>
            ))}
          </select>
          <span className="flex-1" />
          {sujo && (
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
              alterações não salvas
            </span>
          )}
          {competicao.categorias.length > 1 && (
            <Botao
              variante="neutro"
              disabled={salvando || !podeEscrever('estrutura')}
              onClick={replicar}
            >
              ⧉ Replicar para as outras
            </Botao>
          )}
          <Botao type="submit" disabled={salvando || !podeEscrever('estrutura')}>
            {salvando ? 'Salvando…' : 'Salvar configuração'}
          </Botao>
        </div>
      </Cartao>

      {/* no celular o botão do topo fica a duas telas de distância depois
          que a pessoa desce o formulário; esta barra traz a confirmação
          para onde o dedo está */}
      <BarraDeAcao
        visivel={sujo && podeEscrever('estrutura')}
        acao={
          <Botao type="submit" disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Botao>
        }
      >
        Alterações não salvas
      </BarraDeAcao>

      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {aviso && <Alerta tom="info">{aviso}</Alerta>}

      {/* mesma tira de abas da tela de Estatísticas, e o mesmo aperto:
          os quatro passos somam ~373 px em 320 de tela. Sem quebrar
          linha os rótulos se espremiam em seis linhas cada e o
          documento crescia para 394 px. O `aria-current` faltava aqui e
          existia lá — a régua do portal vale para as duas pontas. */}
      <nav
        aria-label="Passos da configuração"
        className="flex flex-wrap gap-1 border-b border-slate-200"
      >
        {ABAS.map(([chave, rotulo]) => (
          <button
            type="button"
            key={chave}
            onClick={() => setAba(chave)}
            aria-current={aba === chave ? 'page' : undefined}
            className={`min-h-11 px-4 py-2 text-sm -mb-px border-b-2 ${
              aba === chave
                ? 'border-marca text-marca font-medium'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      {aba === 'regras' && (
        <div className="grid md:grid-cols-2 gap-4">
          <Cartao titulo="🚫 Suspensão" sub="1.1 — suspensão automática por cartões">
            <div className="p-5">
              <Interruptor
                rotulo="Habilitar suspensões automáticas"
                valor={cfg.regras.suspensaoAtiva}
                aoMudar={(v) =>
                  mexer({ regras: { ...cfg.regras, suspensaoAtiva: v } })
                }
              />
              <Numero
                rotulo="Nº de cartões amarelos para suspender"
                valor={cfg.regras.numAmarelos}
                minimo={1}
                aoMudar={(v) => mexer({ regras: { ...cfg.regras, numAmarelos: v } })}
              />
              <Numero
                rotulo="Jogos suspensos por amarelo"
                valor={cfg.regras.jogosPorAmarelo}
                aoMudar={(v) =>
                  mexer({ regras: { ...cfg.regras, jogosPorAmarelo: v } })
                }
              />
              <Numero
                rotulo="Jogos suspensos por vermelho"
                valor={cfg.regras.jogosPorVermelho}
                aoMudar={(v) =>
                  mexer({ regras: { ...cfg.regras, jogosPorVermelho: v } })
                }
              />
              <Interruptor
                rotulo="Acumular quando forem dois amarelos no mesmo jogo"
                valor={cfg.regras.acumularDoisAmarelos}
                aoMudar={(v) =>
                  mexer({ regras: { ...cfg.regras, acumularDoisAmarelos: v } })
                }
              />
            </div>
          </Cartao>

          <Cartao titulo="🏅 Pontuação" sub="1.2 — pontos por resultado">
            <div className="p-5">
              <Numero
                rotulo="Vitória"
                valor={cfg.regras.pontosVitoria}
                aoMudar={(v) => mexer({ regras: { ...cfg.regras, pontosVitoria: v } })}
              />
              <Numero
                rotulo="Empate"
                valor={cfg.regras.pontosEmpate}
                aoMudar={(v) => mexer({ regras: { ...cfg.regras, pontosEmpate: v } })}
              />
              <Numero
                rotulo="Derrota"
                valor={cfg.regras.pontosDerrota}
                aoMudar={(v) => mexer({ regras: { ...cfg.regras, pontosDerrota: v } })}
              />
            </div>
          </Cartao>

          <Cartao
            titulo="🔀 Tabela de jogos"
            sub="1.3 — o que pode ser mexido depois do sorteio"
          >
            <div className="p-5">
              <Interruptor
                rotulo="Permitir alterar confrontos gerados automaticamente"
                valor={cfg.regras.permiteRearranjarConfrontos}
                aoMudar={(v) =>
                  mexer({
                    regras: { ...cfg.regras, permiteRearranjarConfrontos: v },
                  })
                }
              />
              {/* Dito com todas as letras porque é uma permissão, não um
                  ajuste: quem liga precisa saber o que está abrindo. */}
              <p className="mt-2 text-xs text-slate-500">
                Com isto ligado, a Tabela de jogos ganha o botão{' '}
                <b>reorganizar</b> em cada rodada. Ele <b>embaralha</b> as
                equipes daquela rodada entre os jogos dela — nenhuma entra,
                nenhuma sai, e ninguém passa a jogar duas vezes no mesmo dia.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Nasce desligado de propósito: mexer em confronto sorteado é
                decisão de quem responde pela competição. Rodada com jogo já
                iniciado ou encerrado continua intocável.
              </p>
            </div>
          </Cartao>
        </div>
      )}

      {aba === 'classificacao' && (
        <div className="grid md:grid-cols-2 gap-4">
          <Cartao titulo="📈 Colunas da classificação" sub="1.3 — o que aparece na tabela">
            <div className="p-5">
              {cfg.opcoes.colunas.map((c) => (
                <Interruptor
                  key={c}
                  rotulo={ROTULO_COLUNA[c] ?? c}
                  valor={Boolean(cfg.colunas[c])}
                  aoMudar={(v) => mexer({ colunas: { ...cfg.colunas, [c]: v } })}
                />
              ))}
            </div>
          </Cartao>

          <div className="space-y-4">
            <Cartao titulo="⚖️ Critérios de desempate" sub="1.6 — do mais forte ao mais fraco">
              <div className="p-5">
                {/* Regra do protótipo: só desempata por coluna visível. A
                    lista se limita ao que está marcado ao lado, e a API
                    poda de novo ao salvar. */}
                <p className="text-xs text-slate-500 mb-3">
                  Só é possível desempatar por coluna visível na classificação.
                  Esconder uma coluna a remove daqui.
                </p>
                {cfg.desempate.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhum critério definido.</p>
                )}
                {cfg.desempate.map((d, i) => (
                  <div
                    key={d.criterio}
                    className="flex flex-wrap items-center gap-2 py-2 border-b border-slate-100 last:border-0"
                  >
                    <span className="text-xs text-slate-400 w-6">{i + 1}º</span>
                    {/* `min-w-0` com `basis-24`: o nome do critério é o que
                        cede quando os quatro comandos tomam seus 44 px. Em
                        320 px "Saldo de gols" quebra em duas linhas em vez
                        de empurrar o ✕ para fora da tela. */}
                    <span className="text-sm flex-1 basis-24 min-w-0">
                      {ROTULO_COLUNA[d.criterio] ?? d.criterio}
                    </span>
                    <button
                      type="button"
                      title={
                        d.direcao === 'DESC'
                          ? 'Maior valor classifica melhor'
                          : 'Menor valor classifica melhor'
                      }
                      onClick={() => {
                        const lista = [...cfg.desempate];
                        lista[i] = {
                          ...d,
                          direcao: d.direcao === 'DESC' ? 'ASC' : 'DESC',
                        };
                        mexer({ desempate: lista });
                      }}
                      aria-label={
                        d.direcao === 'DESC'
                          ? 'Maior valor classifica melhor — trocar'
                          : 'Menor valor classifica melhor — trocar'
                      }
                      className="inline-flex items-center justify-center min-h-11 min-w-11 text-xs font-mono px-2 rounded border border-slate-300"
                    >
                      {d.direcao}
                    </button>
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={() => {
                        const lista = [...cfg.desempate];
                        [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]];
                        mexer({ desempate: lista });
                      }}
                      aria-label="Subir um lugar"
                      className={`${classeAcao} text-sm disabled:opacity-30`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === cfg.desempate.length - 1}
                      onClick={() => {
                        const lista = [...cfg.desempate];
                        [lista[i], lista[i + 1]] = [lista[i + 1], lista[i]];
                        mexer({ desempate: lista });
                      }}
                      aria-label="Descer um lugar"
                      className={`${classeAcao} text-sm disabled:opacity-30`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        mexer({
                          desempate: cfg.desempate.filter(
                            (x) => x.criterio !== d.criterio,
                          ),
                        })
                      }
                      aria-label="Remover este critério"
                      className={`${classeAcao} text-sm text-slate-400 hover:text-red-600`}
                    >
                      ✕
                    </button>
                  </div>
                ))}

                <select
                  className={`${classeEntrada} mt-3`}
                  value=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    mexer({
                      desempate: [
                        ...cfg.desempate,
                        { criterio: e.target.value, direcao: 'DESC' },
                      ],
                    });
                  }}
                >
                  <option value="">+ Adicionar critério…</option>
                  {colunasVisiveis
                    .filter((c) => !cfg.desempate.some((d) => d.criterio === c))
                    .map((c) => (
                      <option key={c} value={c}>
                        {ROTULO_COLUNA[c] ?? c}
                      </option>
                    ))}
                </select>
              </div>
            </Cartao>

            <Cartao titulo="📋 Campos da súmula" sub="1.4 — lances além do gol">
              <div className="p-5 max-h-96 overflow-y-auto">
                {cfg.opcoes.camposSumula.map((c) => (
                  <Interruptor
                    key={c}
                    /* o rótulo e o ícone saem do vocabulário único: antes
                       havia uma tabela aqui e outra na cronologia, e os
                       dois nomes do mesmo lance podiam divergir */
                    rotulo={`${lance(c).icone} ${lance(c).rotulo}`}
                    valor={Boolean(cfg.campoSumula[c])}
                    aoMudar={(v) =>
                      mexer({ campoSumula: { ...cfg.campoSumula, [c]: v } })
                    }
                  />
                ))}
              </div>
            </Cartao>
          </div>
        </div>
      )}

      {aba === 'inscricoes' && (
        <div className="grid md:grid-cols-2 gap-4">
          <Cartao titulo="👥 Limites" sub="2.1">
            <div className="p-5">
              <Numero
                rotulo="Máximo de atletas por equipe"
                valor={cfg.inscricoes.maxAtletas}
                minimo={1}
                aoMudar={(v) =>
                  mexer({ inscricoes: { ...cfg.inscricoes, maxAtletas: v } })
                }
              />
              <Numero
                rotulo="Máximo na comissão técnica"
                valor={cfg.inscricoes.maxComissao}
                aoMudar={(v) =>
                  mexer({ inscricoes: { ...cfg.inscricoes, maxComissao: v } })
                }
              />
            </div>
          </Cartao>

          <Cartao
            titulo="🔐 O que a equipe pode fazer sozinha"
            sub="2.2 — vale na área da equipe, pelo link de convite"
          >
            <div className="p-5">
              <Interruptor
                rotulo="Inscrever atletas"
                valor={cfg.inscricoes.permiteInscrever}
                aoMudar={(v) =>
                  mexer({ inscricoes: { ...cfg.inscricoes, permiteInscrever: v } })
                }
              />
              <Interruptor
                rotulo="Editar atletas"
                valor={cfg.inscricoes.permiteEditar}
                aoMudar={(v) =>
                  mexer({ inscricoes: { ...cfg.inscricoes, permiteEditar: v } })
                }
              />
              <Interruptor
                rotulo="Remover atletas"
                valor={cfg.inscricoes.permiteRemover}
                aoMudar={(v) =>
                  mexer({ inscricoes: { ...cfg.inscricoes, permiteRemover: v } })
                }
              />
              <div className="mt-4 pt-4 border-t border-slate-200">
                <Interruptor
                  rotulo="Receber inscrição de novas equipes pelo link"
                  valor={cfg.inscricoes.inscricoesAbertas}
                  aoMudar={(v) =>
                    mexer({
                      inscricoes: { ...cfg.inscricoes, inscricoesAbertas: v },
                    })
                  }
                />
                <p className="text-xs text-slate-500 mt-1">
                  Desligado, o link de inscrição para de aceitar equipes nesta
                  categoria.
                </p>
              </div>
            </div>
          </Cartao>
        </div>
      )}

      {aba === 'ficha' && (
        <Cartao
          titulo="🎽 Ficha de inscrição do atleta"
          sub="2.4 — o nome completo é sempre pedido e sempre obrigatório"
        >
          <div className="p-5">
            {/* grade com variante responsiva: em 320 px as duas colunas
                fixas somavam 190 dos 278 px úteis e o nome do campo não
                cabia no resto — a coluna "Obrigatório" saía pela direita.
                No computador as larguras são as de antes. */}
            <div className="grid grid-cols-[1fr_56px_72px] sm:grid-cols-[1fr_80px_110px] gap-1 text-xs uppercase text-slate-500 pb-2 border-b border-slate-200">
              <span>Informação</span>
              <span className="text-center">Pedir</span>
              <span className="text-center">
                <span className="sm:hidden">Obrigat.</span>
                <span className="hidden sm:inline">Obrigatório</span>
              </span>
            </div>
            {cfg.opcoes.camposAtleta.map((c) => {
              const atual = cfg.camposAtleta[c] ?? { pedir: false, obrigatorio: false };
              return (
                <div
                  key={c}
                  className="grid grid-cols-[1fr_56px_72px] sm:grid-cols-[1fr_80px_110px] gap-1 items-center border-b border-slate-100 last:border-0"
                >
                  <span className="text-sm min-w-0 break-words">
                    {ROTULO_ATLETA[c] ?? c}
                  </span>
                  {/* a caixa mede 16 px e isso não é defeito — desde que o
                      alvo seja o `<label>`. Aqui ela estava dentro de um
                      `<span>`, então 16 px era mesmo tudo o que o dedo
                      tinha. O `aria-label` dá nome à caixa: sem ele o
                      leitor de tela anuncia uma caixa sem dizer de quê. */}
                  <label className="flex items-center justify-center min-h-11 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label={`Pedir ${ROTULO_ATLETA[c] ?? c}`}
                      className="w-4 h-4 accent-marca"
                      checked={atual.pedir}
                      onChange={(e) =>
                        mexer({
                          camposAtleta: {
                            ...cfg.camposAtleta,
                            // deixar de pedir desliga o obrigatório: o
                            // banco tem check para isso e recusaria
                            [c]: {
                              pedir: e.target.checked,
                              obrigatorio: e.target.checked && atual.obrigatorio,
                            },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-center min-h-11 cursor-pointer">
                    <input
                      type="checkbox"
                      aria-label={`${ROTULO_ATLETA[c] ?? c} obrigatório`}
                      className="w-4 h-4 accent-marca"
                      disabled={!atual.pedir}
                      checked={atual.obrigatorio}
                      onChange={(e) =>
                        mexer({
                          camposAtleta: {
                            ...cfg.camposAtleta,
                            [c]: { pedir: true, obrigatorio: e.target.checked },
                          },
                        })
                      }
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </Cartao>
      )}
    </form>
  );
}
