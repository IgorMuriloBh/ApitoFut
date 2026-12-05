import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Escudo } from '../componentes/Escudo';
import { Folha } from '../componentes/Folha';
import { Timeline } from '../componentes/Timeline';
import { Alerta, Botao, Cartao, classeAcao, classeEntrada } from '../componentes/ui';
import { iniciais, lance as aparenciaDoLance, lancesDaCategoria, SEM_ATLETA } from '../lib/dominio';
import { gravarModoDeCampo, modoDeCampoInicial, useTelaAcesa } from '../lib/tela-acesa';
import {
  api,
  type AtletaInscrito,
  type Elenco,
  type EstadoDoJogo,
  type JogoDaTabela,
  type LanceDaCronologia,
} from '../lib/api';

/**
 * Operação da súmula ao vivo (RF019/RF020). O cronômetro daqui é apenas
 * VISUAL: o minuto oficial do lance é calculado no servidor a partir de
 * crono_base_seg/crono_desde, e o operador nunca o envia. Se esta tela e o
 * servidor divergirem por um segundo, quem vale é o servidor.
 *
 * ── OS BOTÕES VÊM DA CATEGORIA ───────────────────────────────────────
 * Havia aqui uma lista de SEIS lances fixa no código, e o organizador
 * tinha dezessete interruptores em "Campos da súmula" que não mudavam
 * nada: quem habilitava "falta" ou "desarme" não tinha botão para
 * lançá-los, e quem DESLIGAVA cartão amarelo continuava com o botão —
 * que a API recusa ("não está habilitado"), um erro vindo de um botão
 * que não devia existir. O protótipo já filtrava assim (`VIEWS.operar`).
 *
 * ── MODO DE CAMPO ────────────────────────────────────────────────────
 * Esta tela é operada em pé, no telefone, com o jogo correndo. O modo de
 * campo troca o layout de mesa por um de campo: placar grudado no topo,
 * lances em blocos grandes, o formulário numa folha que sobe (antes ele
 * era desenhado DEPOIS da cronologia — no celular, tocar em "Gol" abria
 * um formulário fora da vista), equipe e atleta escolhidos por toque em
 * vez de `<select>`, e a tela que não apaga enquanto o jogo está ao vivo.
 */

function formataCrono(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function Sumula({
  jogo,
  categoriaId,
  aoVoltar,
}: {
  jogo: JogoDaTabela;
  categoriaId: string;
  aoVoltar: () => void;
}) {
  /**
   * Estado começa a partir do que a tabela já sabe do jogo. Antes ele
   * nascia nulo e só era preenchido após uma ação — então, entrando num
   * jogo JÁ em andamento, o placar ficava congelado a cada lance
   * registrado, porque não havia estado para atualizar.
   */
  const [estado, setEstado] = useState<EstadoDoJogo>({
    id: jogo.id,
    status: jogo.status,
    periodo: 0,
    cronoRodando: false,
    cronoBaseSeg: 0,
    placar: jogo.placar ?? { mandante: 0, visitante: 0 },
    penaltis: null,
  });
  const [elenco, setElenco] = useState<Elenco | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lancando, setLancando] = useState<string | null>(null);
  const [segundos, setSegundos] = useState(0);
  const [lances, setLances] = useState<LanceDaCronologia[]>([]);
  const [campoSumula, setCampoSumula] = useState<Record<string, boolean> | null>(null);
  const [configFalhou, setConfigFalhou] = useState(false);
  const [modoCampo, setModoCampo] = useState(modoDeCampoInicial);
  const desde = useRef<number>(Date.now());

  useEffect(() => {
    void api.elenco(categoriaId).then(setElenco).catch(() => undefined);
  }, [categoriaId]);

  /**
   * Quais lances esta categoria registra. GET passa sempre no
   * `PermissaoGuard`, então o mesário — que opera mas não configura —
   * alcança esta leitura.
   */
  useEffect(() => {
    void api
      .configuracao(categoriaId)
      .then((c) => setCampoSumula(c.campoSumula))
      .catch(() => setConfigFalhou(true));
  }, [categoriaId]);

  /**
   * Recarrega a cronologia. Chamada a cada lance, correção e exclusão —
   * reler é mais barato que manter uma cópia local em sincronia, e o
   * placar vem do trigger, não do cliente.
   */
  const recarregarLances = useCallback(async () => {
    try {
      const r = await api.cronologia(jogo.id);
      setLances(r.lances);
      setEstado((atual) => ({ ...atual, placar: r.jogo.placar }));
    } catch {
      /* a timeline é apoio: falhar nela não pode travar a operação */
    }
  }, [jogo.id]);

  useEffect(() => {
    void recarregarLances();
  }, [recarregarLances]);

  // relógio local: só apresentação, ressincroniza a cada resposta da API
  useEffect(() => {
    if (!estado.cronoRodando) {
      setSegundos(estado.cronoBaseSeg);
      return;
    }
    const base = estado.cronoBaseSeg;
    desde.current = Date.now();
    const id = setInterval(() => {
      setSegundos(base + Math.floor((Date.now() - desde.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [estado.cronoRodando, estado.cronoBaseSeg]);

  async function acao(fn: () => Promise<EstadoDoJogo>) {
    setErro(null);
    try {
      setEstado(await fn());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha na operação.');
    }
  }

  const emAndamento = estado.status === 'ao_vivo';
  const encerrado = estado.status === 'encerrado';
  const placar = estado.placar;

  // a tela só fica acesa com jogo correndo E modo de campo: no notebook
  // da secretaria segurar a tela acesa é só gastar bateria alheia
  useTelaAcesa(modoCampo && emAndamento);

  /**
   * Enquanto a configuração não chega, nenhum botão — e se ela FALHAR,
   * só o núcleo que a API aceita sem perguntar. Mostrar um botão que o
   * servidor vai recusar é pior do que mostrar menos: o operador
   * descobre no meio do jogo.
   */
  const lancesVisiveis = useMemo(
    () => (campoSumula || configFalhou ? lancesDaCategoria(campoSumula) : null),
    [campoSumula, configFalhou],
  );

  const equipeMandante = elenco?.equipes.find((e) => e.id === jogo.mandante.id);
  const equipeVisitante = elenco?.equipes.find((e) => e.id === jogo.visitante.id);

  function trocarModo(ligado: boolean) {
    setModoCampo(ligado);
    gravarModoDeCampo(ligado);
  }

  return (
    <div className={`max-w-4xl mx-auto ${modoCampo ? 'p-3 pb-24' : 'p-6'}`}>
      <div className="flex items-center gap-2">
        <button
          onClick={aoVoltar}
          className={`${classeAcao} text-sm text-slate-500 hover:text-slate-900`}
        >
          ← Tabela
        </button>
        <span className="flex-1" />
        {/* o interruptor fica na tela, não numa configuração de conta: a
            escolha muda quando a pessoa sai da mesa e vai para o campo */}
        <label className={`${classeAcao} gap-2 text-sm text-slate-600 cursor-pointer`}>
          <input
            type="checkbox"
            className="w-4 h-4 accent-marca"
            checked={modoCampo}
            onChange={(e) => trocarModo(e.target.checked)}
          />
          Modo de campo
        </label>
      </div>

      <header
        className={`bg-slate-900 text-white rounded-xl p-5 mt-3 text-center ${
          // 56 px é a altura da barra superior do painel, que também é
          // `sticky`: sem o `top-14` o placar deslizaria por baixo dela
          modoCampo ? 'sticky top-14 z-20 shadow-lg' : ''
        }`}
      >
        {/* o confronto É o título desta tela, e era um `<div>`: a súmula
            era a única do painel sem cabeçalho de nível 1. O Tailwind
            zera tamanho e peso de `h1` no preflight, então a aparência
            não muda — muda o que o leitor de tela anuncia ao entrar. */}
        {/* em 320 px as três colunas espremiam o placar numa coluna de um
            caractere: o "2 × 1" saía empilhado em três linhas, e é o dado
            mais olhado da tela. Abaixo de 640 px vira MARCADOR — equipes
            uma sobre a outra à esquerda, placar à direita —, como a linha
            da Central ao vivo e o confronto do portal. */}
        <h1 className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-1 sm:gap-4 text-left sm:text-center">
          <strong className="flex items-center gap-2 min-w-0 sm:justify-end sm:text-right">
            <Escudo nome={jogo.mandante.nome} url={jogo.mandante.escudoUrl} tamanho="lg" />
            {jogo.mandante.nome}
          </strong>
          <span className="row-span-2 self-center sm:row-span-1 text-3xl sm:text-4xl font-bold tabular-nums">
            {placar.mandante} × {placar.visitante}
          </span>
          <strong className="flex items-center gap-2 min-w-0 text-left">
            {jogo.visitante.nome}
            {/* no computador o escudo do visitante fica DEPOIS do nome,
                espelhando o mandante. Empilhadas à esquerda as duas
                equipes, esse espelho desalinha os escudos — aqui o
                visitante volta a começar pelo escudo. */}
            <span className="order-first sm:order-none">
              <Escudo
                nome={jogo.visitante.nome}
                url={jogo.visitante.escudoUrl}
                tamanho="lg"
              />
            </span>
          </strong>
        </h1>
        <p
          className={`mt-3 font-mono tabular-nums ${modoCampo ? 'text-2xl' : 'text-3xl'}`}
        >
          {formataCrono(segundos)}
        </p>
        <p className="text-xs text-white/70 mt-1">
          {encerrado
            ? 'Tempo final'
            : !emAndamento
              ? 'Aguardando o início da partida'
              : `${estado.periodo === 2 ? '2º' : estado.periodo === 0 ? 'Intervalo —' : '1º'} tempo · ${estado.cronoRodando ? 'em andamento' : 'parado'}`}
        </p>
      </header>

      {erro && (
        <div className="my-4">
          <Alerta tom="erro">{erro}</Alerta>
        </div>
      )}

      <div className="flex flex-wrap gap-2 my-4">
        {!emAndamento && !encerrado && (
          <Botao onClick={() => acao(() => api.iniciarJogo(jogo.id))}>
            ▶ Iniciar partida
          </Botao>
        )}
        {emAndamento && (
          <>
            <Botao variante="neutro" onClick={() => acao(() => api.trocarPeriodo(jogo.id, 0))}>
              ⏸ Intervalo
            </Botao>
            <Botao variante="neutro" onClick={() => acao(() => api.trocarPeriodo(jogo.id, 2))}>
              2º tempo
            </Botao>
            <Botao
              variante="perigo"
              onClick={() => {
                if (confirm('Encerrar a partida?')) {
                  void acao(() => api.encerrarJogo(jogo.id));
                }
              }}
            >
              ⏹ Encerrar
            </Botao>
          </>
        )}
      </div>

      {/* Registro à esquerda, cronologia à direita: o operador lança e
          confere sem trocar de tela — era aqui que o gol no atleta errado
          passava batido até a súmula impressa. */}
      <div className="grid lg:grid-cols-[1fr_380px] gap-4 items-start">
        <div className="space-y-4">
          {emAndamento ? (
            <Cartao
              titulo="Registrar lance"
              sub="O minuto é gravado pelo servidor e não pode ser alterado depois"
            >
              {configFalhou && (
                <div className="px-5 pt-4">
                  <Alerta tom="aviso">
                    Não foi possível ler os campos de súmula desta categoria.
                    Ficam disponíveis os lances que valem em qualquer
                    configuração; recarregue a página para tentar de novo.
                  </Alerta>
                </div>
              )}
              <BotoesDeLance
                tipos={lancesVisiveis}
                modoCampo={modoCampo}
                aoEscolher={setLancando}
              />
            </Cartao>
          ) : (
            <Alerta tom="aviso">
              {encerrado
                ? 'Partida encerrada. Os lances continuam corrigíveis na timeline.'
                : 'Inicie a partida para registrar lances.'}
            </Alerta>
          )}
        </div>

        {equipeMandante && equipeVisitante && (
          <Timeline
            lances={lances}
            jogoId={jogo.id}
            mandante={{
              id: jogo.mandante.id!,
              nome: jogo.mandante.nome,
              atletas: equipeMandante.atletas,
            }}
            visitante={{
              id: jogo.visitante.id!,
              nome: jogo.visitante.nome,
              atletas: equipeVisitante.atletas,
            }}
            // encerrado ainda corrige: é quando a reclamação chega
            podeEditar={emAndamento || encerrado}
            recolhida={modoCampo}
            aoMudar={recarregarLances}
          />
        )}
      </div>

      {lancando && equipeMandante && equipeVisitante && (
        <FormularioDeLance
          tipo={lancando}
          jogoId={jogo.id}
          modoCampo={modoCampo}
          mandante={{
            id: jogo.mandante.id!,
            nome: jogo.mandante.nome,
            escudoUrl: jogo.mandante.escudoUrl,
            atletas: equipeMandante.atletas,
          }}
          visitante={{
            id: jogo.visitante.id!,
            nome: jogo.visitante.nome,
            escudoUrl: jogo.visitante.escudoUrl,
            atletas: equipeVisitante.atletas,
          }}
          aoFechar={() => setLancando(null)}
          aoRegistrar={(novo) => {
            setLancando(null);
            setEstado((atual) => ({ ...atual, placar: novo.placar }));
            void recarregarLances();
          }}
        />
      )}
    </div>
  );
}

/**
 * Os botões de lance desta categoria.
 *
 * No modo de campo são blocos de 88 px numa grade de duas colunas — o
 * alvo que o polegar acerta sem olhar. Fora dele, as pílulas de sempre.
 */
function BotoesDeLance({
  tipos,
  modoCampo,
  aoEscolher,
}: {
  /** `null` enquanto a configuração da categoria não chegou. */
  tipos: string[] | null;
  modoCampo: boolean;
  aoEscolher: (tipo: string) => void;
}) {
  if (!tipos) {
    return (
      <p className="px-5 py-8 text-center text-sm text-slate-500">
        Lendo os campos de súmula desta categoria…
      </p>
    );
  }

  if (modoCampo) {
    return (
      <div className="p-3 grid grid-cols-2 gap-2">
        {tipos.map((tipo) => {
          const l = aparenciaDoLance(tipo);
          return (
            <button
              key={tipo}
              onClick={() => aoEscolher(tipo)}
              className="min-h-[88px] flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-center transition hover:border-marca hover:bg-slate-50"
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                {l.icone}
              </span>
              <span className="text-sm font-medium">{l.curto}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="p-5 flex flex-wrap gap-2">
      {tipos.map((tipo) => {
        const l = aparenciaDoLance(tipo);
        return (
          <Botao key={tipo} variante="neutro" onClick={() => aoEscolher(tipo)}>
            {l.icone} {l.rotulo}
          </Botao>
        );
      })}
    </div>
  );
}

interface LadoDoJogo {
  id: string;
  nome: string;
  escudoUrl?: string | null;
  atletas: AtletaInscrito[];
}

function FormularioDeLance({
  tipo,
  jogoId,
  modoCampo,
  mandante,
  visitante,
  aoFechar,
  aoRegistrar,
}: {
  tipo: string;
  jogoId: string;
  modoCampo: boolean;
  mandante: LadoDoJogo;
  visitante: LadoDoJogo;
  aoFechar: () => void;
  aoRegistrar: (r: { placar: { mandante: number; visitante: number } }) => void;
}) {
  const [timeId, setTimeId] = useState(mandante.id);
  const [atletaId, setAtletaId] = useState('');
  const [assistenciaId, setAssistenciaId] = useState('');
  const [substituidoId, setSubstituidoId] = useState('');
  const [golContra, setGolContra] = useState(false);
  const [convertido, setConvertido] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const lado = timeId === mandante.id ? mandante : visitante;
  const semAtleta = SEM_ATLETA.includes(tipo);
  const mostraAssistencia = tipo === 'gol' || tipo === 'penalti';
  const l = aparenciaDoLance(tipo);

  function trocarLado(id: string) {
    setTimeId(id);
    setAtletaId('');
    setAssistenciaId('');
    setSubstituidoId('');
  }

  async function registrar() {
    setErro(null);
    setEnviando(true);
    try {
      const r = await api.registrarLance(jogoId, {
        tipo,
        timeId,
        ...(semAtleta ? {} : { atletaId }),
        ...(mostraAssistencia && assistenciaId ? { assistenciaAtletaId: assistenciaId } : {}),
        ...(tipo === 'substituicao' ? { substituidoAtletaId: substituidoId } : {}),
        ...(tipo === 'gol' ? { golContra } : {}),
        ...(tipo === 'penalti' ? { convertido } : {}),
      });
      aoRegistrar(r);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao registrar o lance.');
      setEnviando(false);
    }
  }

  const corpo = (
    <div className="p-5">
      {erro && (
        <div className="mb-4">
          <Alerta tom="erro">{erro}</Alerta>
        </div>
      )}

      {modoCampo ? (
        <SeletorDeEquipe
          mandante={mandante}
          visitante={visitante}
          valor={timeId}
          aoMudar={trocarLado}
        />
      ) : (
        <label className="block mb-4">
          <span className="block text-sm font-medium mb-1.5">Equipe</span>
          <select
            className={classeEntrada}
            value={timeId}
            onChange={(e) => trocarLado(e.target.value)}
          >
            <option value={mandante.id}>{mandante.nome}</option>
            <option value={visitante.id}>{visitante.nome}</option>
          </select>
        </label>
      )}

      {semAtleta ? (
        <p className="text-sm text-slate-500 mb-4">
          Este lance é registrado apenas para a equipe, sem atleta.
        </p>
      ) : (
        <SeletorDeAtleta
          rotulo="Atleta"
          atletas={lado.atletas}
          valor={atletaId}
          aoMudar={setAtletaId}
          modoCampo={modoCampo}
        />
      )}

      {mostraAssistencia && (
        <SeletorDeAtleta
          rotulo="Assistência (opcional)"
          atletas={lado.atletas.filter((a) => a.atletaId !== atletaId)}
          valor={assistenciaId}
          aoMudar={setAssistenciaId}
          modoCampo={modoCampo}
          opcional
        />
      )}

      {tipo === 'substituicao' && (
        <SeletorDeAtleta
          rotulo="Sai"
          atletas={lado.atletas.filter((a) => a.atletaId !== atletaId)}
          valor={substituidoId}
          aoMudar={setSubstituidoId}
          modoCampo={modoCampo}
        />
      )}

      {tipo === 'gol' && (
        <label className="flex items-center gap-2 min-h-11 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 accent-marca"
            checked={golContra}
            onChange={(e) => setGolContra(e.target.checked)}
          />
          Gol contra
        </label>
      )}

      {tipo === 'penalti' && (
        <label className="flex items-center gap-2 min-h-11 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 accent-marca"
            checked={!convertido}
            onChange={(e) => setConvertido(!e.target.checked)}
          />
          Pênalti perdido (não conta no placar)
        </label>
      )}
    </div>
  );

  const rodape = (
    <footer className="sticky bottom-0 px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
      <Botao variante="neutro" onClick={aoFechar}>
        Cancelar
      </Botao>
      <Botao onClick={registrar} disabled={enviando}>
        {enviando ? 'Registrando…' : 'Registrar'}
      </Botao>
    </footer>
  );

  // no modo de campo o formulário sobe do rodapé: desenhado onde estava,
  // depois da cronologia, ele nascia fora da vista no celular
  if (modoCampo) {
    return (
      <Folha titulo={`${l.icone} ${l.rotulo}`} aoFechar={aoFechar}>
        {corpo}
        {rodape}
      </Folha>
    );
  }

  return (
    <div className="mt-4">
      <Cartao titulo={`${l.icone} ${l.rotulo}`}>
        {corpo}
        {rodape}
      </Cartao>
    </div>
  );
}

/** Duas equipes não precisam de `<select>`: precisam de dois botões. */
function SeletorDeEquipe({
  mandante,
  visitante,
  valor,
  aoMudar,
}: {
  mandante: LadoDoJogo;
  visitante: LadoDoJogo;
  valor: string;
  aoMudar: (id: string) => void;
}) {
  return (
    <fieldset className="mb-4">
      <legend className="block text-sm font-medium mb-1.5">Equipe</legend>
      <div className="grid grid-cols-2 gap-2">
        {[mandante, visitante].map((e) => (
          <button
            key={e.id}
            onClick={() => aoMudar(e.id)}
            aria-pressed={valor === e.id}
            className={`min-h-[72px] flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 text-center transition ${
              valor === e.id
                ? 'border-marca bg-marca/5 font-semibold'
                : 'border-slate-200 bg-white hover:border-slate-400'
            }`}
          >
            <Escudo nome={e.nome} url={e.escudoUrl ?? null} />
            <span className="text-xs leading-tight line-clamp-2">{e.nome}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * O atleta.
 *
 * No modo de campo é uma GRADE DE CAMISAS: o mesário pensa "o 10 fez o
 * gol", e a camisa é um toque contra abrir a roda do sistema e rolar uma
 * lista. Quem não tem número entra pelas iniciais, como o `Escudo` faz
 * sem imagem. O elenco já chega ordenado por número da API.
 */
function SeletorDeAtleta({
  rotulo,
  atletas,
  valor,
  aoMudar,
  modoCampo,
  opcional,
}: {
  rotulo: string;
  atletas: AtletaInscrito[];
  valor: string;
  aoMudar: (v: string) => void;
  modoCampo: boolean;
  opcional?: boolean;
}) {
  const [busca, setBusca] = useState('');

  if (!modoCampo) {
    return (
      <label className="block mb-4">
        <span className="block text-sm font-medium mb-1.5">{rotulo}</span>
        <select
          className={classeEntrada}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
        >
          <option value="">{opcional ? '— sem assistência' : 'Selecione…'}</option>
          {atletas.map((a) => (
            <option key={a.atletaId} value={a.atletaId}>
              {a.numero ? `${a.numero} · ` : ''}
              {a.nome}
            </option>
          ))}
        </select>
        {atletas.length === 0 && (
          <span className="block text-xs text-amber-700 mt-1">
            Nenhum atleta inscrito nesta equipe.
          </span>
        )}
      </label>
    );
  }

  // a busca só aparece onde rolar a grade custaria mais que digitar
  const termo = busca.trim().toLowerCase();
  const visiveis = termo
    ? atletas.filter(
        (a) =>
          a.nome.toLowerCase().includes(termo) ||
          String(a.numero ?? '').startsWith(termo),
      )
    : atletas;

  return (
    <fieldset className="mb-4">
      <legend className="block text-sm font-medium mb-1.5">{rotulo}</legend>

      {atletas.length > 20 && (
        <input
          className={`${classeEntrada} mb-2`}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Número ou nome…"
        />
      )}

      {atletas.length === 0 ? (
        <p className="text-xs text-amber-700">
          Nenhum atleta inscrito nesta equipe.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {opcional && (
            <button
              onClick={() => aoMudar('')}
              aria-pressed={valor === ''}
              className={`min-h-[72px] flex items-center justify-center rounded-xl border-2 px-1 text-xs transition ${
                valor === ''
                  ? 'border-marca bg-marca/5 font-semibold'
                  : 'border-slate-200 bg-white hover:border-slate-400'
              }`}
            >
              sem assistência
            </button>
          )}
          {visiveis.map((a) => (
            <button
              key={a.atletaId}
              onClick={() => aoMudar(a.atletaId)}
              aria-pressed={valor === a.atletaId}
              className={`min-h-[72px] flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 transition ${
                valor === a.atletaId
                  ? 'border-marca bg-marca/5'
                  : 'border-slate-200 bg-white hover:border-slate-400'
              }`}
            >
              <span className="text-xl font-bold tabular-nums leading-none">
                {a.numero ?? iniciais(a.nome)}
              </span>
              <span className="text-[11px] leading-tight line-clamp-2 text-center">
                {a.apelido || a.nome}
              </span>
            </button>
          ))}
          {visiveis.length === 0 && (
            <p className="col-span-3 text-xs text-slate-500">
              Nenhum atleta com “{busca}”.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
