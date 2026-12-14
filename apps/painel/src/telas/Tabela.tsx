import { useEffect, useState } from 'react';
import { Alerta, Botao, Campo, Cartao, classeAcao, classeEntrada, LARGURA_DO_CAMPO } from '../componentes/ui';
import {
  ErroDaApi,
  api,
  type CompeticaoDoPainel,
  type CampoDoPainel,
  type JogoDaTabela,
  type ResultadoDosClassificados,
} from '../lib/api';

import { Confronto } from '../componentes/Confronto';
import { Vazio } from '../componentes/Vazio';
import { ConfigurarFases } from './ConfigurarFases';
import { podeEscrever } from '../lib/permissoes';
import { arteDaRodada, arteDoJogo } from '../lib/arte';
import { Esqueleto } from '../componentes/Esqueleto';

/**
 * Tabela de jogos da categoria (RF015/RF017): geração automática e
 * programação posterior de data e hora.
 */
export function Tabela({
  competicao,
  aoOperar,
}: {
  competicao: CompeticaoDoPainel;
  aoOperar: (jogo: JogoDaTabela, categoriaId: string) => void;
}) {
  const [categoriaId, setCategoriaId] = useState(competicao.categorias[0]?.id ?? '');
  const [configurandoFases, setConfigurandoFases] = useState(false);
  const [jogos, setJogos] = useState<JogoDaTabela[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [definindo, setDefinindo] = useState(false);
  // os campos da competição, para o editor de programação oferecer o local.
  // Carregados uma vez: a lista muda em Campos e árbitros, não aqui.
  const [campos, setCampos] = useState<CampoDoPainel[]>([]);
  /*
   * A permissão de rearranjar vem da configuração da categoria, numa
   * requisição própria: a listagem da tabela devolve um array de jogos, e
   * pendurar um campo solto nela mudaria a forma de uma resposta que
   * várias telas já consomem.
   */
  const [podeRearranjar, setPodeRearranjar] = useState(false);
  const [rodadaEmEdicao, setRodadaEmEdicao] = useState<string | null>(null);
  const [classificados, setClassificados] =
    useState<ResultadoDosClassificados | null>(null);
  // equipes inscritas na categoria, para lançar o confronto do mata-mata
  // à mão. Buscadas só quando alguém abre o editor: a lista vem dentro do
  // elenco, com todos os atletas junto, e seria peso inútil em toda troca
  // de categoria
  const [equipes, setEquipes] = useState<{ id: string; nome: string }[] | null>(
    null,
  );

  async function garantirEquipes() {
    const atual = await api.elenco(categoriaId);
    const lista = atual.equipes.map((e) => ({ id: e.id, nome: e.nome }));
    setEquipes(lista);
    return lista;
  }

  /**
   * Leva os classificados dos grupos para a primeira fase eliminatória.
   *
   * O gatilho do banco promove vencedor de mata-mata para mata-mata; a
   * ponte grupos → mata-mata é esta. Sem ela a vaga fica em "1º Grupo A"
   * para sempre e a Central ao vivo não abre o jogo, porque exige as duas
   * equipes definidas.
   */
  async function definirClassificados() {
    setDefinindo(true);
    setClassificados(null);
    try {
      setClassificados(await api.definirClassificados(categoriaId));
      setErro(null);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao definir os classificados.');
    } finally {
      setDefinindo(false);
    }
  }

  async function carregar(id = categoriaId) {
    if (!id) return;
    try {
      setJogos(await api.tabela(id));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar a tabela.');
    }
  }

  useEffect(() => {
    setClassificados(null);
    setEquipes(null);
    setRodadaEmEdicao(null);
    setPodeRearranjar(false);
    if (categoriaId) {
      api
        .configuracao(categoriaId)
        .then((c) => setPodeRearranjar(c.regras.permiteRearranjarConfrontos))
        .catch(() => setPodeRearranjar(false));
    }
    void carregar(categoriaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriaId]);

  useEffect(() => {
    // sem campos cadastrados a tela avisa e aponta o caminho, em vez de
    // mostrar uma lista vazia sem explicação
    api.campos(competicao.id).then(setCampos).catch(() => setCampos([]));
  }, [competicao.id]);

  if (!competicao.categorias.length) {
    return <Alerta tom="aviso">Crie uma categoria antes de gerar a tabela.</Alerta>;
  }

  const porBloco = agrupar(jogos ?? []);

  // vaga de classificado ainda vazia: "1º Grupo A" espera alguém, enquanto
  // "Vencedor Semifinal 1" é do gatilho e não aparece aqui
  const vagasAbertas = (jogos ?? []).some(
    (j) =>
      j.fase?.tipo === 'mata' &&
      ((!j.mandante.id && !j.mandante.nome.startsWith('Vencedor')) ||
        (!j.visitante.id && !j.visitante.nome.startsWith('Vencedor'))),
  );

  const categoriaAtual = competicao.categorias.find((k) => k.id === categoriaId);

  return (
    <div className="space-y-4">
      {erro && <Alerta tom="erro">{erro}</Alerta>}

      {configurandoFases && categoriaAtual && (
        <ConfigurarFases
          categoriaId={categoriaId}
          categoriaNome={categoriaAtual.nome}
          aoFechar={() => setConfigurandoFases(false)}
          aoSalvar={() => void carregar(categoriaId)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {competicao.categorias.map((k) => (
          <button
            key={k.id}
            onClick={() => setCategoriaId(k.id)}
            className={`inline-flex items-center min-h-11 px-4 py-1.5 rounded-full text-sm border ${
              categoriaId === k.id
                ? 'bg-marca text-white border-marca'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            {k.nome}
          </button>
        ))}
      </div>

      {gerando && (
        <FormularioDeGeracao
          categoriaId={categoriaId}
          numGrupos={
            categoriaAtual?.formato === 'pontos_mata'
              ? 1
              : Math.max(1, categoriaAtual?.numGrupos ?? 1)
          }
          temJogos={(jogos?.length ?? 0) > 0}
          dataDaCompeticao={competicao.dataInicio}
          aoFechar={() => setGerando(false)}
          aoGerar={async () => {
            setGerando(false);
            await carregar();
          }}
        />
      )}

      {classificados && (
        <Alerta tom={classificados.pendencias.length ? 'aviso' : 'info'}>
          <div className="space-y-1">
            {classificados.definidos.length > 0 && (
              <p>
                {classificados.definidos.length} vaga(s) preenchida(s):{' '}
                {classificados.definidos
                  .map((d) => `${d.rotulo} = ${d.nome}`)
                  .join(' · ')}
                .
              </p>
            )}
            {classificados.pendencias.map((p, i) => (
              <p key={i}>
                <b>{p.rotulo}</b>{' '}
                {p.motivo === 'empate' ? (
                  <>
                    continua em aberto: {p.empatados?.join(' e ')} empatam em
                    todos os critérios. Desempate pelo regulamento em
                    Classificação → "Ajustar" (a coluna extra é o confronto
                    direto), e clique aqui de novo.
                  </>
                ) : (
                  <>
                    não pôde ser resolvida: a classificação não tem essa
                    posição. Confira as fases da categoria.
                  </>
                )}
              </p>
            ))}
            {classificados.bloqueados.map((b, i) => (
              <p key={`b${i}`}>{b.motivo}</p>
            ))}
            {!classificados.definidos.length &&
              !classificados.pendencias.length &&
              !classificados.bloqueados.length && (
                <p>Nenhuma vaga de classificado para preencher nesta categoria.</p>
              )}
          </div>
        </Alerta>
      )}

      <Cartao
        titulo="Tabela de jogos"
        sub={
          jogos
            ? `${jogos.length} jogo(s) · ${jogos.filter((j) => !j.data).length} sem data`
            : 'carregando…'
        }
        acao={
          <span className="flex gap-2">
            {/* configurar fases fica ao lado de gerar: são as duas coisas
                que mudam a forma da tabela, e o organizador chega nelas
                pelo mesmo caminho */}
            {/* montar e refazer a tabela é do gestor: o mesário opera os
                jogos que já existem, e gerar de novo SUBSTITUI a tabela */}
            {podeEscrever('tabela') && (
              <>
                <Botao variante="neutro" onClick={() => setConfigurandoFases(true)}>
                  🗂 Configurar fases
                </Botao>
                {vagasAbertas && (
                  <Botao
                    variante="neutro"
                    onClick={() => void definirClassificados()}
                    disabled={definindo}
                  >
                    {definindo ? 'Definindo…' : '🎟 Definir classificados'}
                  </Botao>
                )}
                <Botao onClick={() => setGerando(true)}>⚙ Gerar tabela</Botao>
              </>
            )}
          </span>
        }
      >
        {jogos === null ? (
          <Esqueleto linhas={6} />
        ) : jogos.length === 0 ? (
          <Vazio titulo="Nenhum jogo ainda">
            Vincule as equipes à categoria e gere a tabela automaticamente.
          </Vazio>
        ) : (
          <div>
            {porBloco.map(({ titulo, lista }) => (
              <div key={titulo}>
                <div className="px-5 py-1.5 bg-slate-50 text-xs uppercase tracking-wide text-slate-600 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                  <span className="sm:flex-1">{titulo}</span>
                  {/* o uso real da secretaria é imprimir a rodada inteira na
                      véspera, não jogo a jogo */}
                  {/* a arte sai com o que houver: jogos programados viram
                      chamada, jogos encerrados viram resultado. Por isso não
                      há duas opções — quem decide é o estado dos jogos */}
                  <BotaoDeArte
                    rotulo={
                      lista.every((j) => j.placar)
                        ? '🖼 arte de resultados'
                        : '🖼 arte da rodada'
                    }
                    titulo="Gerar a arte desta rodada em PNG"
                    aoFalhar={setErro}
                    gerar={() =>
                      arteDaRodada(
                        categoriaId,
                        {
                          faseId: lista[0].fase?.id,
                          grupo: lista[0].grupo,
                          rodada: lista[0].rodada,
                        },
                        `${competicao.nome} ${titulo}`,
                      )
                    }
                  />
                  {lista[0]?.rodada != null && (
                    <button
                      onClick={() =>
                        void api
                          .imprimirSumulasDaRodada(categoriaId, lista[0].rodada!)
                          .catch(() => {})
                      }
                      className={`${classeAcao} normal-case tracking-normal text-slate-500 hover:text-slate-900`}
                      title="Imprimir as súmulas desta rodada"
                    >
                      🖨 imprimir rodada
                    </button>
                  )}
                {/* Só onde faz sentido: rodada de verdade, com todos os
                    jogos ainda agendados. Rodada com jogo iniciado ou
                    encerrado não se rearranja — reescreveria o que
                    aconteceu em campo. */}
                {podeRearranjar &&
                  lista[0]?.rodada != null &&
                  lista.length > 1 &&
                  lista.every(
                    (j) =>
                      (j.status === 'agendado' || j.status === 'adiado') &&
                      j.mandante.id &&
                      j.visitante.id,
                  ) && (
                    <button
                      onClick={() =>
                        setRodadaEmEdicao(rodadaEmEdicao === titulo ? null : titulo)
                      }
                      className={`${classeAcao} normal-case tracking-normal text-slate-500 hover:text-slate-900`}
                      title="Reorganizar os confrontos desta rodada"
                    >
                      {rodadaEmEdicao === titulo ? '✕ cancelar' : '🔀 reorganizar'}
                    </button>
                  )}
                </div>
                {rodadaEmEdicao === titulo ? (
                  <EditorDaRodada
                    jogos={lista}
                    daFase={(jogos ?? []).filter(
                      (x) => x.fase?.id === lista[0].fase?.id,
                    )}
                    categoriaId={categoriaId}
                    aoFechar={() => setRodadaEmEdicao(null)}
                    aoSalvar={async () => {
                      setRodadaEmEdicao(null);
                      await carregar();
                    }}
                    aoFalhar={setErro}
                  />
                ) : (
                  <>
                {lista.map((j) => (
                  <LinhaDeJogo
                    key={j.id}
                    jogo={j}
                    competicao={competicao.nome}
                    campos={campos}
                    equipes={equipes}
                    carregarEquipes={garantirEquipes}
                    // quando existe mata-mata ANTES desta fase, o gatilho
                    // sobrescreve a vaga ao encerrar aquele jogo — a
                    // escolha manual aqui é provisória, e a tela diz isso
                    alimentadoPorMata={(jogos ?? []).some(
                      (x) =>
                        x.fase?.tipo === 'mata' &&
                        j.fase != null &&
                        x.fase.ordem < j.fase.ordem,
                    )}
                    aoOperar={() => aoOperar(j, categoriaId)}
                    aoProgramar={carregar}
                    aoFalhar={setErro}
                  />
                ))}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </Cartao>
    </div>
  );
}

function agrupar(jogos: JogoDaTabela[]) {
  const mapa = new Map<string, JogoDaTabela[]>();
  for (const j of jogos) {
    const titulo =
      j.fase?.tipo === 'grupos'
        ? `${j.fase.nome}${j.grupo ? ` · Grupo ${j.grupo}` : ''}${j.rodada ? ` · ${j.rodada}ª rodada` : ''}`
        : (j.fase?.nome ?? 'Sem fase');
    const lista = mapa.get(titulo) ?? [];
    lista.push(j);
    mapa.set(titulo, lista);
  }
  return [...mapa.entries()].map(([titulo, lista]) => ({ titulo, lista }));
}

/**
 * Botão que gera uma arte. Some enquanto gera — a conversão para PNG leva
 * um instante, e sem sinal o organizador clica de novo e baixa duas vezes.
 */
function BotaoDeArte({
  rotulo,
  titulo,
  gerar,
  aoFalhar,
}: {
  rotulo: string;
  titulo: string;
  gerar: () => Promise<void>;
  aoFalhar: (m: string) => void;
}) {
  const [gerando, setGerando] = useState(false);
  return (
    <button
      disabled={gerando}
      title={titulo}
      onClick={async () => {
        setGerando(true);
        try {
          await gerar();
        } catch (e) {
          aoFalhar(e instanceof Error ? e.message : 'Não foi possível gerar a arte.');
        } finally {
          setGerando(false);
        }
      }}
      className={`${classeAcao} normal-case tracking-normal text-slate-500 hover:text-slate-900 disabled:opacity-50`}
    >
      {gerando ? 'gerando…' : rotulo}
    </button>
  );
}

function LinhaDeJogo({
  jogo: j,
  competicao,
  campos,
  equipes,
  carregarEquipes,
  alimentadoPorMata,
  aoOperar,
  aoProgramar,
  aoFalhar,
}: {
  jogo: JogoDaTabela;
  competicao: string;
  campos: CampoDoPainel[];
  equipes: { id: string; nome: string }[] | null;
  carregarEquipes: () => Promise<{ id: string; nome: string }[]>;
  alimentadoPorMata: boolean;
  aoOperar: () => void;
  aoProgramar: () => void;
  aoFalhar: (m: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [data, setData] = useState(j.data ?? '');
  const [hora, setHora] = useState(j.hora ?? '');
  const [campoId, setCampoId] = useState(j.campo?.id ?? '');
  const [erro, setErro] = useState<string | null>(null);

  const [editandoConfronto, setEditandoConfronto] = useState(false);
  const [mandanteId, setMandanteId] = useState(j.mandante.id ?? '');
  const [visitanteId, setVisitanteId] = useState(j.visitante.id ?? '');
  const [salvandoConfronto, setSalvandoConfronto] = useState(false);

  const [editandoRotulos, setEditandoRotulos] = useState(false);
  const [mandanteRotulo, setMandanteRotulo] = useState(j.mandante.rotulo ?? '');
  const [visitanteRotulo, setVisitanteRotulo] = useState(
    j.visitante.rotulo ?? '',
  );
  const [salvandoRotulos, setSalvandoRotulos] = useState(false);
  /** Lados que deixaram de ser preenchidos por "Levar classificados". */
  const [vagaManual, setVagaManual] = useState<string[]>([]);

  async function abrirConfronto() {
    if (editandoConfronto) return setEditandoConfronto(false);
    setErro(null);
    setMandanteId(j.mandante.id ?? '');
    setVisitanteId(j.visitante.id ?? '');
    setEditandoConfronto(true);
    if (!equipes) {
      try {
        await carregarEquipes();
      } catch {
        setErro('Não foi possível carregar as equipes da categoria.');
      }
    }
  }

  async function salvarConfronto() {
    setSalvandoConfronto(true);
    try {
      await api.definirConfronto(j.id, {
        // vazio = vaga sem dono; volta a mostrar o rótulo do chaveamento
        mandanteId: mandanteId || null,
        visitanteId: visitanteId || null,
      });
      setEditandoConfronto(false);
      setErro(null);
      aoProgramar();
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Falha ao salvar o confronto.');
    } finally {
      setSalvandoConfronto(false);
    }
  }

  function abrirRotulos() {
    if (editandoRotulos) return setEditandoRotulos(false);
    setErro(null);
    setVagaManual([]);
    setMandanteRotulo(j.mandante.rotulo ?? '');
    setVisitanteRotulo(j.visitante.rotulo ?? '');
    setEditandoRotulos(true);
  }

  async function salvarRotulos() {
    setSalvandoRotulos(true);
    try {
      const r = await api.definirRotulos(j.id, {
        // só manda o lado que é vaga: o lado com equipe não tem rótulo
        // visível, e mandá-lo sobrescreveria o que o chaveamento guardou
        ...(j.mandante.id ? {} : { mandanteRotulo: mandanteRotulo || null }),
        ...(j.visitante.id ? {} : { visitanteRotulo: visitanteRotulo || null }),
      });

      // o aviso que importa: a vaga que ERA preenchida pelos classificados
      // e deixou de ser. Só se descobriria clicando em "Levar
      // classificados" e vendo a vaga não mudar. Quem decide é a API —
      // ela conhece o formato e sabe como o rótulo estava antes
      const perdidos: string[] = [];
      if (r.perdeuOAutomatico.mandante) perdidos.push(r.mandante.nome);
      if (r.perdeuOAutomatico.visitante) perdidos.push(r.visitante.nome);
      setVagaManual(perdidos);

      if (!perdidos.length) setEditandoRotulos(false);
      setErro(null);
      aoProgramar();
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Falha ao salvar o rótulo.');
    } finally {
      setSalvandoRotulos(false);
    }
  }

  async function salvar() {
    try {
      await api.programarJogo(j.id, {
        data: data || null,
        hora: hora || null,
        // vazio = sem local definido, e é assim que se desmarca
        campoId: campoId || null,
      });
      setEditando(false);
      aoProgramar();
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Falha ao programar.');
    }
  }

  // só faz sentido operar jogo com as duas equipes definidas. O jogo
  // encerrado também abre: a cronologia aceita correção depois do apito,
  // e era um caminho que não existia em tela nenhuma — nem o "reabrir"
  const podeOperar = Boolean(j.mandante.id && j.visitante.id);

  // o rótulo só é lido enquanto a vaga está aberta: com as duas equipes
  // definidas ele existe no banco mas não aparece em tela nenhuma
  const temVagaAberta = !j.mandante.id || !j.visitante.id;

  // o jogo que já começou não TROCA de equipe: a súmula passaria a falar
  // de quem não entrou em campo. A API recusa igual — isto é só a tela
  const podeTrocarConfronto =
    j.fase?.tipo === 'mata' && (j.status === 'agendado' || j.status === 'adiado');

  // PREENCHER vaga vazia é outra coisa: não tira ninguém, não mexe em
  // lance e o placar é derivado dos lances. Vale em qualquer status —
  // é como se recoloca a equipe numa final cuja vaga foi esvaziada
  const podeDefinirConfronto = j.fase?.tipo === 'mata' && temVagaAberta;

  return (
    <div className="px-5 py-2.5 border-t border-slate-100 text-sm">
      <Confronto jogo={j} />

      {/* os comandos do jogo, abaixo do confronto: no celular eles
          ficariam espremidos ao lado do marcador */}
      <div className="flex flex-wrap items-center gap-3 mt-1">
        {podeEscrever('tabela') && (
          <button
            onClick={() => setEditando((v) => !v)}
            className={`${classeAcao} text-xs text-slate-500 hover:text-slate-900`}
          >
            programar
          </button>
        )}
        {/* só no mata-mata: na fase de grupos o confronto vem do rodízio,
            e trocar uma equipe de lugar desmonta a rodada inteira */}
        {podeEscrever('tabela') && (podeTrocarConfronto || podeDefinirConfronto) && (
          <button
            onClick={() => void abrirConfronto()}
            className={`${classeAcao} text-xs text-slate-500 hover:text-slate-900`}
            title="Lançar ou trocar as equipes deste jogo"
          >
            {temVagaAberta ? '⚔ definir equipes' : 'trocar equipes'}
          </button>
        )}
        {/* renomear a VAGA, não a equipe: só aparece onde há vaga aberta,
            que é o único lugar em que esse texto chega à tela */}
        {podeEscrever('tabela') && podeTrocarConfronto && temVagaAberta && (
          <button
            onClick={abrirRotulos}
            className={`${classeAcao} text-xs text-slate-500 hover:text-slate-900`}
            title="Mudar o texto da vaga ainda não preenchida"
          >
            ✎ renomear vaga
          </button>
        )}
        {/* a súmula em branco é o papel que vai para a mesa (RF018); a
            "operar súmula" é a digitação depois do jogo */}
        <button
          onClick={() => void api.imprimirSumula(j.id).catch(() => {})}
          className={`${classeAcao} text-xs text-slate-500 hover:text-slate-900`}
          title="Imprimir súmula em branco"
        >
          🖨 súmula
        </button>
        {/* sem as duas equipes não há confronto para anunciar: a vaga do
            mata-mata ainda em "1º Grupo A" viraria uma arte sem informação */}
        {j.mandante.id && j.visitante.id && (
          <span className="text-xs">
            <BotaoDeArte
              rotulo={j.placar ? '🖼 arte do resultado' : '🖼 arte'}
              titulo="Gerar a arte deste jogo em PNG"
              aoFalhar={aoFalhar}
              gerar={() =>
                arteDoJogo(
                  j.id,
                  `${competicao} ${j.mandante.nome} x ${j.visitante.nome}`,
                )
              }
            />
          </span>
        )}
        {/* o comando que ABRE a partida, e era o único da linha sem o piso
            de 44 px: `text-xs` puro dava 101 × 16 px, enquanto os cinco
            vizinhos ("programar", "🖨 súmula", "✎ renomear vaga") já vinham
            de `classeAcao`. A aparência não muda — continua texto sem
            moldura; o que muda é a área que o dedo acerta. */}
        {podeOperar && (
          <button
            onClick={aoOperar}
            className={`${classeAcao} text-xs text-marca font-medium`}
          >
            {j.status === 'encerrado' ? 'corrigir súmula →' : 'operar súmula →'}
          </button>
        )}
      </div>

      {editandoConfronto && (
        <div className="mt-2 pl-2 border-l-2 border-amber-300 space-y-1.5">
          <div className="flex flex-wrap items-end gap-2">
            <select
              className={`${classeEntrada} max-w-56`}
              value={mandanteId}
              onChange={(e) => setMandanteId(e.target.value)}
              title="Equipe mandante"
            >
              <option value="">{j.mandante.id ? 'Sem equipe' : 'A definir'}</option>
              {(equipes ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500 self-center pb-2">×</span>
            <select
              className={`${classeEntrada} max-w-56`}
              value={visitanteId}
              onChange={(e) => setVisitanteId(e.target.value)}
              title="Equipe visitante"
            >
              <option value="">{j.visitante.id ? 'Sem equipe' : 'A definir'}</option>
              {(equipes ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
            <Botao onClick={() => void salvarConfronto()} disabled={salvandoConfronto}>
              {salvandoConfronto ? 'Salvando…' : 'Salvar'}
            </Botao>
            <Botao variante="neutro" onClick={() => setEditandoConfronto(false)}>
              Cancelar
            </Botao>
          </div>
          {/* a recusa precisa aparecer AQUI: o `erro` é compartilhado com o
              editor de programar, e lá ele só é renderizado quando aquele
              editor está aberto — a mensagem morria sem ninguém ver */}
          {erro && <Alerta tom="erro">{erro}</Alerta>}
          {equipes === null && (
            <p className="text-xs text-slate-500">Carregando as equipes…</p>
          )}
          {equipes?.length === 0 && (
            <p className="text-xs text-slate-500">
              Nenhuma equipe inscrita nesta categoria — vincule em <b>Equipes</b>.
            </p>
          )}
          {/* dizer isto aqui é o que evita a surpresa: o organizador lança
              a final, a semifinal termina e o vencedor toma o lugar */}
          {alimentadoPorMata && (
            <p className="text-xs text-amber-700">
              ⚠ Este jogo recebe o vencedor de uma fase anterior. Quando
              aquele jogo for encerrado, o vencedor substitui o que você
              lançar aqui.
            </p>
          )}
        </div>
      )}

      {editandoRotulos && (
        <div className="mt-2 pl-2 border-l-2 border-sky-300 space-y-1.5">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!salvandoRotulos) void salvarRotulos();
            }}
          >
            {j.mandante.id ? (
              <span className="text-xs text-slate-500 self-center pb-2">
                {j.mandante.nome}
              </span>
            ) : (
              <input
                className={`${classeEntrada} ${LARGURA_DO_CAMPO.largo}`}
                value={mandanteRotulo}
                onChange={(e) => setMandanteRotulo(e.target.value)}
                placeholder="Vaga do mandante"
                maxLength={60}
                aria-label="Rótulo da vaga do mandante"
              />
            )}
            {/* no celular os dois campos empilham e o "×" vira um glifo
                solto numa linha só dele, sem nada para separar */}
            <span className="hidden sm:inline text-xs text-slate-500 self-center pb-2">
              ×
            </span>
            {j.visitante.id ? (
              <span className="text-xs text-slate-500 self-center pb-2">
                {j.visitante.nome}
              </span>
            ) : (
              <input
                className={`${classeEntrada} ${LARGURA_DO_CAMPO.largo}`}
                value={visitanteRotulo}
                onChange={(e) => setVisitanteRotulo(e.target.value)}
                placeholder="Vaga do visitante"
                maxLength={60}
                aria-label="Rótulo da vaga do visitante"
              />
            )}
            <Botao type="submit" disabled={salvandoRotulos}>
              {salvandoRotulos ? 'Salvando…' : 'Salvar'}
            </Botao>
            <Botao variante="neutro" onClick={() => setEditandoRotulos(false)}>
              {vagaManual.length ? 'Fechar' : 'Cancelar'}
            </Botao>
          </form>

          {erro && <Alerta tom="erro">{erro}</Alerta>}

          <p className="text-xs text-slate-500">
            Este texto aparece na tabela, no portal, na súmula impressa e no
            CSV enquanto a vaga não tiver equipe. Em branco, volta a{' '}
            <b>A definir</b>. O avanço do mata-mata não depende dele — quem
            encerra a fase anterior continua subindo para cá.
          </p>

          {/* a consequência que ninguém descobriria sozinho: o preenchimento
              automático lê o TEXTO, e só reconhece "1º Grupo A" e
              "3º colocado". Fora disso a vaga passa a ser lançada à mão */}
          {vagaManual.length > 0 && (
            <p className="text-xs text-amber-700">
              ⚠ <b>{vagaManual.join('” e “')}</b>: fora do formato
              “1º Grupo A”, o botão <b>Levar classificados</b> não preenche
              mais esta vaga sozinho. Use <b>definir equipes</b> quando a
              fase de grupos terminar.
            </p>
          )}
        </div>
      )}

      {editando && (
        <form
          className="flex flex-wrap items-end gap-2 mt-2 pl-2 border-l-2 border-slate-200"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <input
            type="date"
            className={`${classeEntrada} max-w-44`}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
          <input
            type="time"
            className={`${classeEntrada} max-w-32`}
            value={hora}
            onChange={(e) => setHora(e.target.value)}
          />
          {/* o local é opcional: jogo marcado sem campo definido é comum
              no começo da competição, e exigir travaria a programação */}
          {campos.length > 0 ? (
            <select
              className={`${classeEntrada} max-w-56`}
              value={campoId}
              onChange={(e) => setCampoId(e.target.value)}
              title="Local do jogo"
            >
              <option value="">Local a definir</option>
              {campos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-slate-500 self-center">
              Nenhum campo cadastrado — cadastre em <b>Campos e árbitros</b>.
            </span>
          )}
          <Botao type="submit">Salvar</Botao>
          <Botao variante="neutro" onClick={() => setEditando(false)}>
            Cancelar
          </Botao>
          {/* o componente, como nas outras 30 telas: recusa que some no meio
              de uma barra de botões é recusa que ninguém lê */}
          {erro && <Alerta tom="erro">{erro}</Alerta>}
        </form>
      )}
    </div>
  );
}

function FormularioDeGeracao({
  categoriaId,
  numGrupos,
  temJogos,
  dataDaCompeticao,
  aoFechar,
  aoGerar,
}: {
  categoriaId: string;
  numGrupos: number;
  temJogos: boolean;
  dataDaCompeticao: string;
  aoFechar: () => void;
  aoGerar: () => void;
}) {
  const [modo, setModo] = useState<'simples' | 'completa'>('completa');
  const [confronto, setConfronto] = useState<'grupo' | 'cruzado'>('grupo');
  const [cruzamentos, setCruzamentos] = useState<[number, number][]>(() =>
    cruzamentosPadrao(numGrupos),
  );

  /*
   * Emparelhamento incompleto não vira requisição.
   *
   * A API recusa do mesmo jeito — e é ela quem decide —, mas oferecer o
   * botão para depois voltar com erro é pior do que não oferecer: com
   * tabela existente, o caminho do erro passa pelo "substituir", e o
   * organizador lê "substituirá toda a tabela" quando o problema era
   * outro.
   */
  const grupoSemJogo =
    numGrupos > 1 &&
    confronto === 'cruzado' &&
    (!cruzamentos.length ||
      cruzamentos.some(([a, b]) => a === b) ||
      new Set(cruzamentos.flat()).size < numGrupos);
  const [dataInicio, setDataInicio] = useState(dataDaCompeticao);
  const [intervaloDias, setIntervaloDias] = useState(7);
  const [primeiroHorario, setPrimeiroHorario] = useState('09:00');
  const [intervaloMinutos, setIntervaloMinutos] = useState(90);
  const [erro, setErro] = useState<string | null>(null);
  const [precisaConfirmar, setPrecisaConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function gerar(substituir = false) {
    setErro(null);
    setEnviando(true);
    try {
      await api.gerarTabela(categoriaId, {
        simples: modo === 'simples',
        ...(numGrupos > 1 && {
          confronto,
          ...(confronto === 'cruzado' && { cruzamentos }),
        }),
        ...(modo === 'completa' && {
          dataInicio,
          intervaloDias,
          primeiroHorario,
          intervaloMinutos,
        }),
        substituir,
      });
      aoGerar();
    } catch (e) {
      // A API pede confirmação quando já há tabela: refazer apaga tudo.
      if (e instanceof ErroDaApi && e.status === 409 && !substituir) {
        setPrecisaConfirmar(true);
      }
      setErro(e instanceof Error ? e.message : 'Falha ao gerar a tabela.');
      setEnviando(false);
    }
  }

  return (
    <Cartao titulo="Gerar tabela automaticamente" sub="RF015 — sorteio e chaveamento">
      {/* o form envolve corpo e rodapé: o botão que envia precisa estar
          dentro dele para o Enter alcançá-lo. Substituir a tabela
          continua exigindo DOIS envios — o primeiro acende
          `precisaConfirmar` e troca o rótulo do botão. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!enviando && !grupoSemJogo) void gerar(precisaConfirmar);
        }}
      >
      <div className="p-5">
        {temJogos && !erro && (
          <div className="mb-4">
            <Alerta tom="aviso">
              Já existem jogos nesta categoria. Gerar novamente{' '}
              <b>substituirá toda a tabela</b>.
            </Alerta>
          </div>
        )}
        {erro && (
          <div className="mb-4">
            <Alerta tom={precisaConfirmar ? 'aviso' : 'erro'}>{erro}</Alerta>
          </div>
        )}

        {numGrupos > 1 && (
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Confrontos da fase de grupos
            </p>
            <div className="flex flex-wrap gap-2">
              <Botao
                variante={confronto === 'grupo' ? 'primario' : 'neutro'}
                onClick={() => setConfronto('grupo')}
              >
                Dentro do grupo
              </Botao>
              <Botao
                variante={confronto === 'cruzado' ? 'primario' : 'neutro'}
                onClick={() => setConfronto('cruzado')}
              >
                Grupo contra grupo
              </Botao>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              {confronto === 'grupo'
                ? `Cada um dos ${numGrupos} grupos joga todos contra todos entre si.`
                : 'Cada equipe enfrenta as do grupo adversário — e não as do próprio grupo. A classificação continua separada por grupo.'}
            </p>

            {/* Com dois grupos a resposta é única (A × B) e perguntar
                seria dar trabalho sem dar escolha. De três em diante o
                emparelhamento é decisão do organizador. */}
            {confronto === 'cruzado' && numGrupos > 2 && (
              <EditorDeCruzamentos
                numGrupos={numGrupos}
                cruzamentos={cruzamentos}
                aoMudar={setCruzamentos}
              />
            )}
          </div>
        )}

        <div className="flex gap-2 mb-4">
          <Botao
            variante={modo === 'completa' ? 'primario' : 'neutro'}
            onClick={() => setModo('completa')}
          >
            Com programação
          </Botao>
          <Botao
            variante={modo === 'simples' ? 'primario' : 'neutro'}
            onClick={() => setModo('simples')}
          >
            Somente confrontos
          </Botao>
        </div>

        {modo === 'completa' ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo rotulo="Data da 1ª rodada">
              <input
                type="date"
                className={classeEntrada}
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Dias entre rodadas">
              <input
                type="number"
                min={0}
                className={classeEntrada}
                value={intervaloDias}
                onChange={(e) => setIntervaloDias(+e.target.value)}
              />
            </Campo>
            <Campo rotulo="Horário do 1º jogo">
              <input
                type="time"
                className={classeEntrada}
                value={primeiroHorario}
                onChange={(e) => setPrimeiroHorario(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Minutos entre jogos">
              <input
                type="number"
                min={0}
                step={15}
                className={classeEntrada}
                value={intervaloMinutos}
                onChange={(e) => setIntervaloMinutos(+e.target.value)}
              />
            </Campo>
          </div>
        ) : (
          <Alerta>
            Os confrontos são criados sem data, horário e campo — o
            organizador programa rodada a rodada depois.
          </Alerta>
        )}
      </div>

      <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
        <Botao variante="neutro" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao
          type="submit"
          variante={precisaConfirmar ? 'perigo' : 'primario'}
          disabled={enviando || grupoSemJogo}
        >
          {enviando
            ? 'Gerando…'
            : precisaConfirmar
              ? 'Substituir a tabela'
              : 'Gerar tabela'}
        </Botao>
      </footer>
      </form>
    </Cartao>
  );
}

/** A × B, C × D… — o mesmo padrão que a API aplica quando nada é dito. */
function cruzamentosPadrao(numGrupos: number): [number, number][] {
  const pares: [number, number][] = [];
  for (let g = 0; g + 1 < numGrupos; g += 2) pares.push([g, g + 1]);
  // número ímpar: o que sobra volta ao primeiro, senão fica sem jogo
  if (numGrupos % 2 === 1 && numGrupos > 1) pares.push([numGrupos - 1, 0]);
  return pares;
}

const letraDoGrupo = (i: number) => String.fromCharCode(65 + i);

/**
 * Quem enfrenta quem, com três grupos ou mais.
 *
 * O aviso de grupo sem jogo fica aqui em cima, e não só na resposta da
 * API: um grupo de fora significa equipes que chegam ao campo sem
 * partida marcada, e descobrir isso depois de gerar é tarde. A API
 * recusa do mesmo jeito — esta é a primeira barreira, não a única.
 */
function EditorDeCruzamentos({
  numGrupos,
  cruzamentos,
  aoMudar,
}: {
  numGrupos: number;
  cruzamentos: [number, number][];
  aoMudar: (c: [number, number][]) => void;
}) {
  const indices = Array.from({ length: numGrupos }, (_, i) => i);
  const dentro = new Set(cruzamentos.flat());
  const deFora = indices.filter((g) => !dentro.has(g));

  const trocar = (linha: number, lado: 0 | 1, valor: number) => {
    const copia = cruzamentos.map((p) => [...p] as [number, number]);
    copia[linha][lado] = valor;
    aoMudar(copia);
  };

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
      <p className="text-xs font-medium text-slate-600">Quem enfrenta quem</p>

      {cruzamentos.map((par, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select
            className={`${classeEntrada} ${LARGURA_DO_CAMPO.medio}`}
            value={par[0]}
            onChange={(e) => trocar(i, 0, +e.target.value)}
          >
            {indices.map((g) => (
              <option key={g} value={g}>
                Grupo {letraDoGrupo(g)}
              </option>
            ))}
          </select>
          <span className="text-slate-400">×</span>
          <select
            className={`${classeEntrada} ${LARGURA_DO_CAMPO.medio}`}
            value={par[1]}
            onChange={(e) => trocar(i, 1, +e.target.value)}
          >
            {indices.map((g) => (
              <option key={g} value={g}>
                Grupo {letraDoGrupo(g)}
              </option>
            ))}
          </select>
          {par[0] === par[1] && (
            <span className="text-xs text-red-600">
              um grupo não enfrenta a si mesmo
            </span>
          )}
          <button
            type="button"
            className={`${classeAcao} text-xs text-slate-500 hover:text-red-600`}
            onClick={() => aoMudar(cruzamentos.filter((_, j) => j !== i))}
          >
            remover
          </button>
        </div>
      ))}

      <button
        type="button"
        className={`${classeAcao} text-xs font-medium text-sky-700 hover:underline`}
        onClick={() => aoMudar([...cruzamentos, [0, Math.min(1, numGrupos - 1)]])}
      >
        + adicionar cruzamento
      </button>

      {deFora.length > 0 && (
        <p className="text-xs text-red-600">
          {deFora.length === 1 ? 'O grupo' : 'Os grupos'}{' '}
          <b>{deFora.map(letraDoGrupo).join(', ')}</b> {deFora.length === 1 ? 'ficaria' : 'ficariam'}{' '}
          sem jogo nenhum.
        </p>
      )}
    </div>
  );
}

/**
 * Reorganizar os confrontos de uma rodada (RF015).
 *
 * ── TROCAR UM LADO É SEMPRE UMA TROCA ────────────────────────────────
 * Cada posição vira um select com as equipes DA RODADA. Escolher uma
 * equipe que já está em outro jogo não a duplica: as duas trocam de
 * lugar. É isso que torna impossível, pela tela, produzir uma rodada
 * com alguém jogando duas vezes — a API confere de novo, mas aqui o
 * estado inválido nem chega a existir.
 *
 * Por isso também não há "adicionar" nem "remover" jogo: o rearranjo
 * embaralha quem já está, e quem quer outra equipe gera a tabela de
 * novo.
 */
function EditorDaRodada({
  jogos,
  daFase,
  categoriaId,
  aoFechar,
  aoSalvar,
  aoFalhar,
}: {
  jogos: JogoDaTabela[];
  /** Todos os jogos da MESMA fase — para avisar de confronto repetido. */
  daFase: JogoDaTabela[];
  categoriaId: string;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
  aoFalhar: (m: string) => void;
}) {
  /** O par de cada jogo, na ordem em que a rodada é exibida. */
  const [pares, setPares] = useState<[string, string][]>(() =>
    jogos.map((j) => [j.mandante.id!, j.visitante.id!]),
  );
  const [salvando, setSalvando] = useState(false);

  const nomeDe = new Map<string, string>();
  for (const j of jogos) {
    if (j.mandante.id) nomeDe.set(j.mandante.id, j.mandante.nome);
    if (j.visitante.id) nomeDe.set(j.visitante.id, j.visitante.nome);
  }
  const daRodada = [...nomeDe.keys()];

  /** Põe `timeId` na posição (linha, lado), trocando com onde ele estava. */
  const trocar = (linha: number, lado: 0 | 1, timeId: string) => {
    const copia = pares.map((p) => [...p] as [string, string]);
    const atual = copia[linha][lado];
    if (atual === timeId) return;

    // onde o escolhido está hoje
    for (let i = 0; i < copia.length; i++) {
      for (const l of [0, 1] as const) {
        if (copia[i][l] === timeId) {
          copia[i][l] = atual;
        }
      }
    }
    copia[linha][lado] = timeId;
    setPares(copia);
  };

  const mudou = pares.some(
    (p, i) => p[0] !== jogos[i].mandante.id || p[1] !== jogos[i].visitante.id,
  );

  /*
   * O aviso que a tela deve ao organizador.
   *
   * O rodízio garante que cada dupla se enfrenta uma vez só. Rearranjar
   * uma rodada quebra essa garantia em silêncio: o confronto que entra
   * pode já existir em outra rodada, e o que saiu pode não acontecer
   * nunca. Não é motivo para impedir — às vezes é exatamente o que se
   * quer —, mas é motivo para dizer.
   */
  const chaveDoPar = (a: string, b: string) => [a, b].sort().join('|');
  const naRodada = new Set(jogos.map((j) => j.id));
  const noutraRodada = new Set(
    daFase
      .filter((j) => !naRodada.has(j.id) && j.mandante.id && j.visitante.id)
      .map((j) => chaveDoPar(j.mandante.id!, j.visitante.id!)),
  );
  const repetidos = pares
    .filter(([m, v]) => noutraRodada.has(chaveDoPar(m, v)))
    .map(([m, v]) => `${nomeDe.get(m)} × ${nomeDe.get(v)}`);

  return (
    <div className="px-5 py-4 bg-amber-50/60 border-y border-amber-200 space-y-3">
      <p className="text-xs text-amber-900">
        Escolher uma equipe que já está em outro jogo <b>troca as duas de
        lugar</b> — nenhuma entra, nenhuma sai da rodada.
      </p>

      {pares.map((par, i) => (
        <div key={jogos[i].id} className="flex flex-wrap items-center gap-2">
          <select
            className={`${classeEntrada} ${LARGURA_DO_CAMPO.largo}`}
            value={par[0]}
            onChange={(e) => trocar(i, 0, e.target.value)}
          >
            {daRodada.map((t) => (
              <option key={t} value={t}>
                {nomeDe.get(t)}
              </option>
            ))}
          </select>
          <span className="text-slate-400 text-sm">×</span>
          <select
            className={`${classeEntrada} ${LARGURA_DO_CAMPO.largo}`}
            value={par[1]}
            onChange={(e) => trocar(i, 1, e.target.value)}
          >
            {daRodada.map((t) => (
              <option key={t} value={t}>
                {nomeDe.get(t)}
              </option>
            ))}
          </select>
        </div>
      ))}

      {repetidos.length > 0 && (
        <p className="text-xs text-amber-900">
          ⚠️ {repetidos.length === 1 ? 'Este confronto já acontece' : 'Estes confrontos já acontecem'}{' '}
          em outra rodada desta fase: <b>{repetidos.join(', ')}</b>. O rodízio
          marca cada dupla uma vez só — rearranjando, alguma dupla se enfrenta
          duas vezes e outra não se enfrenta nenhuma.
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <Botao
          disabled={salvando || !mudou}
          onClick={async () => {
            setSalvando(true);
            try {
              await api.rearranjarConfrontos(
                categoriaId,
                pares.map(([m, v], i) => ({
                  id: jogos[i].id,
                  mandanteId: m,
                  visitanteId: v,
                })),
              );
              await aoSalvar();
            } catch (e) {
              aoFalhar(
                e instanceof Error ? e.message : 'Falha ao reorganizar a rodada.',
              );
            } finally {
              setSalvando(false);
            }
          }}
        >
          {salvando ? 'Salvando…' : 'Salvar confrontos'}
        </Botao>
        <Botao variante="neutro" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}
