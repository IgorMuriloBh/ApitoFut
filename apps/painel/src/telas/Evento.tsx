import { useCallback, useEffect, useState } from 'react';
import { Alerta, Botao, Campo, Cartao, classeAcao, classeEntrada, SeloDoEvento } from '../componentes/ui';
import { SeletorDeCidade } from '../componentes/SeletorDeCidade';
import {
  api,
  portalUrl,
  type AplicacaoDoCardapio,
  type DetalheDoEvento,
  type Estado,
  type LoteDoPainel,
  type PedidoDoPainel,
  type ProdutoDoCatalogo,
} from '../lib/api';
import {
  STATUS_DO_EVENTO,
  centavosDeTexto,
  formataData,
  moeda,
  textoDeCentavos,
} from '../lib/dominio';
import { perfilAtual, podeEscrever } from '../lib/permissoes';
import { Esqueleto } from '../componentes/Esqueleto';
import { Vazio } from '../componentes/Vazio';

/**
 * Um evento: lotes, bilheteria de balcão e pedidos (RF035).
 *
 * ── O QUE ESTA TELA DELIBERADAMENTE NÃO FAZ ──────────────────────────
 * Não cobra no cartão nem gera Pix. A venda online entra na fase do
 * gateway (Asaas); aqui a emissão é de BALCÃO — o organizador recebeu na
 * mão ou está dando cortesia. Por isso o pedido nasce pago, com taxa zero:
 * a plataforma não intermediou nada, e cobrar taxa de intermediação sobre
 * dinheiro que ela não viu passar seria cobrar por serviço não prestado.
 *
 * ── PREÇO NÃO VIAJA DAQUI ────────────────────────────────────────────
 * A tela manda qual lote e quantos. Quanto custa é lido do banco pela API.
 * Fosse diferente, bastaria o DevTools aberto para comprar a R$ 0,01.
 */

/** Como a taxa em vigor é dita em uma linha. */
function descreverTaxa(t: { percentual: number; fixaCentavos: number }): string {
  const partes: string[] = [];
  // `7.5%` é como o JavaScript escreve; em português é `7,5%`
  if (t.percentual > 0) {
    partes.push(`${t.percentual.toLocaleString('pt-BR')}%`);
  }
  if (t.fixaCentavos > 0) partes.push(`${moeda(t.fixaCentavos)} por pedido`);
  return partes.join(' + ') || 'sem taxa';
}

/**
 * Os três modelos, com a frase que explica cada um.
 *
 * Nenhuma delas calcula nada: a conta de verdade mora no banco
 * (`fn_precifica_pedido`), e repeti-la aqui criaria uma terceira versão
 * da mesma fórmula para divergir das outras duas.
 */
const MODELOS: [
  'comprador' | 'organizador' | 'isento',
  string,
  (taxa: string) => string,
][] = [
  [
    'comprador',
    'O comprador paga a taxa',
    (t) => `O comprador paga o preço mais ${t}. Você recebe o preço cheio.`,
  ],
  [
    'organizador',
    'Eu absorvo a taxa',
    (t) => `O comprador paga o preço de tabela. Você recebe o preço menos ${t}.`,
  ],
  [
    'isento',
    'Sem taxa neste evento',
    () => 'A plataforma não cobra nada nesta venda.',
  ],
];

const vazioDoLote = {
  id: '' as string | undefined,
  especie: 'ingresso' as 'ingresso' | 'ficha',
  produtoId: '',
  nome: '',
  descricao: '',
  preco: '0,00',
  quantidade: '',
  maxPorPedido: '10',
  dia: '',
  ativo: true,
};

type FormularioDeLote = typeof vazioDoLote;

function doLote(l: LoteDoPainel): FormularioDeLote {
  return {
    id: l.id,
    especie: (l.especie === 'ficha' ? 'ficha' : 'ingresso') as 'ingresso' | 'ficha',
    produtoId: l.produto?.id ?? '',
    nome: l.nome,
    descricao: l.descricao ?? '',
    preco: textoDeCentavos(l.precoCentavos),
    quantidade: l.quantidade === null ? '' : String(l.quantidade),
    maxPorPedido: String(l.maxPorPedido),
    dia: l.dia ?? '',
    ativo: l.ativo,
  };
}

export function Evento({
  eventoId,
  aoVoltar,
}: {
  eventoId: string;
  aoVoltar: () => void;
}) {
  const [evento, setEvento] = useState<DetalheDoEvento | null>(null);
  const [pedidos, setPedidos] = useState<PedidoDoPainel[] | null>(null);
  const [estados, setEstados] = useState<Estado[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const [editando, setEditando] = useState(false);
  const [cadastro, setCadastro] = useState({
    nome: '',
    descricao: '',
    localNome: '',
    estado: '',
    cidade: '',
  });

  const [lote, setLote] = useState<FormularioDeLote | null>(null);
  const [produtos, setProdutos] = useState<ProdutoDoCatalogo[]>([]);

  const [venda, setVenda] = useState<{
    aberta: boolean;
    nome: string;
    email: string;
    telefone: string;
    loteId: string;
    quantidade: string;
    cortesia: boolean;
    observacoes: string;
  }>({
    aberta: false,
    nome: '',
    email: '',
    telefone: '',
    loteId: '',
    quantidade: '1',
    cortesia: false,
    observacoes: '',
  });
  const [emitidos, setEmitidos] = useState<
    { codigo: string; exibicao: string }[] | null
  >(null);

  const podeMexer = podeEscrever('evento');
  // o ajuste comercial da taxa é do ADM da plataforma; o banco confere
  // de novo, então isto aqui só evita oferecer um botão que dá 403
  const ehAdm = perfilAtual() === 'superadmin';
  const [ajuste, setAjuste] = useState({ percentual: '', fixa: '' });

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const [e, p] = await Promise.all([
        api.eventos.detalhe(eventoId),
        api.eventos.pedidos(eventoId),
      ]);
      setEvento(e);
      setPedidos(p);
      setCadastro({
        nome: e.nome,
        descricao: e.descricao ?? '',
        localNome: e.local ?? '',
        estado: e.estado ?? '',
        cidade: e.cidade ?? '',
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar o evento.');
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
    void api.estados().then(setEstados).catch(() => undefined);
    // o cardápio é da conta: serve a qualquer evento, e é o que permite
    // vender ficha sem redigitar produto
    void api.produtos
      .listar()
      .then((p) => setProdutos(p.filter((x) => x.ativo)))
      .catch(() => setProdutos([]));
  }, [carregar]);

  /** Toda escrita passa por aqui: mesmo tratamento de erro e recarga. */
  async function agir(acao: () => Promise<unknown>, sucesso?: string) {
    setErro(null);
    setAviso(null);
    setOcupado(true);
    try {
      await acao();
      await carregar();
      if (sucesso) setAviso(sucesso);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir.');
    } finally {
      setOcupado(false);
    }
  }

  function salvarLote() {
    if (!lote) return;
    if (lote.especie === 'ficha' && !lote.produtoId) {
      setErro('Escolha o produto que esta ficha entrega.');
      return;
    }
    const centavos = centavosDeTexto(lote.preco);
    if (centavos === null) {
      setErro('Preço inválido. Use o formato 25,00 — ou 0 para cortesia.');
      return;
    }
    const quantidade = lote.quantidade.trim()
      ? Number(lote.quantidade.trim())
      : null;
    if (quantidade !== null && (!Number.isInteger(quantidade) || quantidade <= 0)) {
      setErro('Quantidade deve ser um número inteiro positivo, ou vazia para sem limite.');
      return;
    }

    void agir(async () => {
      await api.eventos.salvarLote(eventoId, {
        id: lote.id || undefined,
        especie: lote.especie,
        produtoId: lote.especie === 'ficha' ? lote.produtoId : null,
        nome: lote.nome,
        descricao: lote.descricao || null,
        precoCentavos: centavos,
        quantidade,
        maxPorPedido: Number(lote.maxPorPedido) || 10,
        dia: lote.dia || null,
        ativo: lote.ativo,
      });
      setLote(null);
    }, 'Lote salvo.');
  }

  function emitir() {
    const quantidade = Number(venda.quantidade);
    if (!venda.loteId) {
      setErro('Escolha o lote.');
      return;
    }
    if (!Number.isInteger(quantidade) || quantidade <= 0) {
      setErro('Quantidade inválida.');
      return;
    }

    void agir(async () => {
      const r = await api.eventos.emitir(eventoId, {
        compradorNome: venda.nome,
        compradorEmail: venda.email,
        compradorTelefone: venda.telefone || null,
        itens: [{ loteId: venda.loteId, quantidade }],
        cortesia: venda.cortesia,
        observacoes: venda.observacoes || null,
      });
      setEmitidos(r.ingressos);
      setVenda({ ...venda, aberta: false, nome: '', email: '', telefone: '', observacoes: '' });
    });
  }

  if (!evento) {
    return (
      <div className="max-w-5xl mx-auto p-5">
        {erro ? (
          <Alerta tom="erro">{erro}</Alerta>
        ) : (
          <Esqueleto linhas={4} />
        )}
      </div>
    );
  }

  const ativos = evento.lotes.filter((l) => l.ativo);
  const urlPublica = portalUrl() ? `${portalUrl()}/e/${evento.slug}` : '';

  return (
    <div className="max-w-5xl mx-auto p-5 space-y-4">
      <button
        onClick={aoVoltar}
        className={`${classeAcao} text-sm text-slate-500 hover:text-marca`}
      >
        ← Todos os eventos
      </button>

      <header className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold">{evento.nome}</h1>
            <SeloDoEvento status={evento.status} />
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {formataData(evento.dataInicio)}
            {evento.dataFim !== evento.dataInicio
              ? ` a ${formataData(evento.dataFim)}`
              : ''}
            {evento.aberturaPortoes ? ` · portões ${evento.aberturaPortoes}` : ''}
            {evento.local ? ` · ${evento.local}` : ''}
            {evento.cidade ? ` · ${evento.cidade}/${evento.estado}` : ''}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {STATUS_DO_EVENTO[evento.status]?.descricao}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Arrecadado</p>
          <p className="text-xl font-bold text-marca">
            {moeda(evento.arrecadadoCentavos)}
          </p>
        </div>
      </header>

      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {aviso && <Alerta tom="info">{aviso}</Alerta>}

      {!evento.estado && (
        <Alerta tom="aviso">
          Este evento está sem estado definido. O portão vai decidir o dia
          pelo fuso de Brasília — o que erra por uma hora no Acre, Amazonas,
          Rondônia, Roraima, Mato Grosso e Mato Grosso do Sul, e pode recusar
          ingresso válido durante o evento. Informe a UF em{' '}
          <b>Dados do evento</b>.
        </Alerta>
      )}

      {/* ---------------------------------------------------- publicação */}
      {podeMexer && (
        <Cartao
          titulo="Situação"
          sub={
            evento.status === 'rascunho'
              ? 'Em rascunho o evento não aparece no portal — mas já dá para vender no balcão e testar o portão.'
              : undefined
          }
        >
          <div className="p-5 flex flex-wrap items-center gap-2">
            {evento.status !== 'publicado' && evento.status !== 'cancelado' && (
              <Botao
                disabled={ocupado}
                onClick={() =>
                  agir(
                    () => api.eventos.atualizar(eventoId, { status: 'publicado' }),
                    'Evento publicado.',
                  )
                }
              >
                Publicar
              </Botao>
            )}
            {evento.status === 'publicado' && (
              <Botao
                variante="neutro"
                disabled={ocupado}
                onClick={() =>
                  agir(
                    () => api.eventos.atualizar(eventoId, { status: 'encerrado' }),
                    'Evento encerrado.',
                  )
                }
              >
                Encerrar
              </Botao>
            )}
            {evento.status !== 'cancelado' && (
              <Botao
                variante="perigo"
                disabled={ocupado}
                onClick={() => {
                  if (
                    !confirm(
                      'Cancelar o evento? A página sai do ar e o portão passa a recusar todos os ingressos. Os pedidos continuam registrados.',
                    )
                  )
                    return;
                  void agir(
                    () => api.eventos.atualizar(eventoId, { status: 'cancelado' }),
                    'Evento cancelado.',
                  );
                }}
              >
                Cancelar evento
              </Botao>
            )}
            {urlPublica && evento.status !== 'rascunho' && (
              <a
                href={urlPublica}
                target="_blank"
                rel="noreferrer"
                className={`${classeAcao} text-sm text-marca underline sm:ml-auto`}
              >
                Abrir a página pública ↗
              </a>
            )}
          </div>
        </Cartao>
      )}

      {/* --------------------------------------------------------- lotes */}
      <Cartao
        titulo="🎫 Lotes"
        sub="Cada lote tem preço, limite e, se quiser, um dia específico."
        acao={
          podeMexer && !lote ? (
            <Botao
              variante="neutro"
              onClick={() => setLote({ ...vazioDoLote, id: undefined })}
            >
              + Lote
            </Botao>
          ) : null
        }
      >
        <div className="divide-y divide-slate-100">
          {evento.lotes.map((l) => (
            <div key={l.id} className="px-5 py-3 flex items-center gap-3 flex-wrap">
              {l.especie === 'ficha' &&
                (l.produto?.imagemUrl ? (
                  <img
                    src={l.produto.imagemUrl}
                    alt=""
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-slate-100 grid place-items-center">
                    🍺
                  </div>
                ))}
              <div className="flex-1 min-w-[180px]">
                <p className="font-medium">
                  {l.nome}
                  {!l.ativo && (
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      (inativo)
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {l.especie === 'ficha'
                    ? `Ficha · entrega ${l.produto?.nome ?? 'produto removido do cardápio'}`
                    : l.dia
                      ? `Dia ${formataData(l.dia)}`
                      : 'Vale qualquer dia do evento'}
                  {' · até '}
                  {l.maxPorPedido} por pedido
                  {l.descricao ? ` · ${l.descricao}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold">
                  {l.precoCentavos === 0 ? 'Gratuito' : moeda(l.precoCentavos)}
                </p>
                <p className="text-xs text-slate-500">
                  {l.vendidos} emitido(s)
                  {l.quantidade === null
                    ? ' · sem limite'
                    : ` de ${l.quantidade} · ${l.restantes} restante(s)`}
                </p>
              </div>
              {podeMexer && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setLote(doLote(l))}
                    className={`${classeAcao} text-sm text-slate-500 hover:text-marca`}
                  >
                    editar
                  </button>
                  <button
                    disabled={ocupado}
                    title={
                      l.vendidos
                        ? 'Lote com ingresso emitido: desative em vez de excluir'
                        : 'Excluir'
                    }
                    onClick={() => agir(() => api.eventos.removerLote(l.id))}
                    className="text-sm text-slate-400 hover:text-red-600 disabled:opacity-40"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          ))}
          {evento.lotes.length === 0 && (
            <Vazio titulo="Nenhum lote criado">
              O lote é quem vende: ele tem o preço, o estoque e o dia. Sem
              nenhum ativo o evento não publica — a página pública ficaria sem
              nada à venda.
            </Vazio>
          )}
        </div>

        {lote && (
          <form
            className="p-5 border-t border-slate-200 bg-slate-50"
            onSubmit={(e) => {
              e.preventDefault();
              if (ocupado || !lote.nome.trim()) return;
              void salvarLote();
            }}
          >
            {/* A espécie vem primeiro porque muda o resto do formulário:
                ficha entrega produto e não tem dia; ingresso tem dia e
                obedece ao mínimo do gateway. */}
            <div className="flex gap-2 mb-4">
              {(['ingresso', 'ficha'] as const).map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setLote({ ...lote, especie: e })}
                  className={`px-4 py-2 rounded-lg text-sm border ${
                    lote.especie === e
                      ? 'bg-marca text-white border-marca font-semibold'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  {e === 'ingresso' ? '🎟 Ingresso' : '🍺 Ficha de consumo'}
                </button>
              ))}
            </div>

            {lote.especie === 'ficha' && (
              <Campo
                rotulo="Produto que esta ficha entrega"
                obrigatorio
                dica="Sai do cardápio da conta, em Ficha e consumo › Produtos."
              >
                <select
                  className={classeEntrada}
                  value={lote.produtoId}
                  onChange={(e) => {
                    const p = produtos.find((x) => x.id === e.target.value);
                    // o nome e o preço do lote são a FOTOGRAFIA do
                    // produto no dia da venda: nascem do cardápio e
                    // podem ser ajustados aqui sem mexer no catálogo
                    setLote({
                      ...lote,
                      produtoId: e.target.value,
                      nome: p ? p.nome : lote.nome,
                      preco: p ? textoDeCentavos(p.precoCentavos) : lote.preco,
                    });
                  }}
                >
                  <option value="">Selecione…</option>
                  {produtos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.grupo} · {p.nome} — {moeda(p.precoCentavos)}
                    </option>
                  ))}
                </select>
                {produtos.length === 0 && (
                  <span className="block text-xs text-amber-700 mt-1">
                    Nenhum produto ativo no cardápio. Cadastre em Ficha e
                    consumo › Produtos.
                  </span>
                )}
              </Campo>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <Campo rotulo="Nome do lote" obrigatorio>
                <input
                  className={classeEntrada}
                  value={lote.nome}
                  onChange={(e) => setLote({ ...lote, nome: e.target.value })}
                  placeholder="Ex.: Inteira · 1º lote"
                />
              </Campo>
              <Campo rotulo="Preço" dica="0 para cortesia ou entrada franca.">
                <input
                  className={classeEntrada}
                  value={lote.preco}
                  onChange={(e) => setLote({ ...lote, preco: e.target.value })}
                  placeholder="25,00"
                  inputMode="decimal"
                />
              </Campo>
              <Campo
                rotulo="Quantidade"
                dica="Vazio = sem limite. Não dá para baixar abaixo do já emitido."
              >
                <input
                  className={classeEntrada}
                  value={lote.quantidade}
                  onChange={(e) => setLote({ ...lote, quantidade: e.target.value })}
                  placeholder="sem limite"
                  inputMode="numeric"
                />
              </Campo>
              <Campo rotulo="Máximo por pedido">
                <input
                  className={classeEntrada}
                  value={lote.maxPorPedido}
                  onChange={(e) => setLote({ ...lote, maxPorPedido: e.target.value })}
                  inputMode="numeric"
                />
              </Campo>
              {/* ficha não tem dia: vale enquanto o evento acontece, e
                  é entregue uma vez só */}
              {lote.especie === 'ingresso' && (
                <Campo
                  rotulo="Dia do evento"
                  dica="Deixe vazio para passe que vale todos os dias (uma entrada por dia)."
                >
                  <input
                    type="date"
                    className={classeEntrada}
                    min={evento.dataInicio}
                    max={evento.dataFim}
                    value={lote.dia}
                    onChange={(e) => setLote({ ...lote, dia: e.target.value })}
                  />
                </Campo>
              )}
              <Campo rotulo="Descrição">
                <input
                  className={classeEntrada}
                  value={lote.descricao}
                  onChange={(e) => setLote({ ...lote, descricao: e.target.value })}
                  placeholder="Ex.: estudante com carteirinha"
                />
              </Campo>
            </div>
            <label className="flex items-center gap-2 text-sm mb-4">
              <input
                type="checkbox"
                checked={lote.ativo}
                onChange={(e) => setLote({ ...lote, ativo: e.target.checked })}
              />
              Lote ativo (aparece na página pública)
            </label>
            <div className="flex gap-2">
              <Botao type="submit" disabled={ocupado || !lote.nome.trim()}>
                Salvar lote
              </Botao>
              <Botao variante="neutro" onClick={() => setLote(null)}>
                Cancelar
              </Botao>
            </div>
          </form>
        )}
      </Cartao>

      {/* ------------------------------------------ venda de produtos */}
      {podeMexer && (
        <VendaDeProdutos
          evento={evento}
          aoAplicar={carregar}
          aoFalhar={setErro}
        />
      )}

      {/* ------------------------------------------------------- taxa */}
      {podeMexer && (
        <Cartao
          titulo="💳 Taxa da venda on-line"
          sub="Só vale para a compra pela internet. No balcão não há taxa — a plataforma não intermediou nada."
        >
          <div className="p-5">
            <p className="text-sm font-medium mb-2">Quem paga a taxa?</p>
            <div className="space-y-2 mb-4">
              {MODELOS.map(([valor, rotulo, explica]) => (
                <label
                  key={valor}
                  className={`flex gap-3 items-start p-3 rounded-lg border cursor-pointer ${
                    evento.taxa.modelo === valor
                      ? 'border-marca bg-green-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    className="mt-1"
                    checked={evento.taxa.modelo === valor}
                    disabled={ocupado}
                    onChange={() =>
                      agir(
                        () => api.eventos.atualizar(eventoId, { taxaModelo: valor }),
                        'Modelo de taxa alterado.',
                      )
                    }
                  />
                  <span>
                    <span className="font-medium block">{rotulo}</span>
                    <span className="text-xs text-slate-500">
                      {explica(descreverTaxa(evento.taxa))}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            <p className="text-xs text-slate-500">
              Taxa em vigor: <b>{descreverTaxa(evento.taxa)}</b>
              {evento.taxa.ajustadoNoEvento
                ? ' — ajustada para este evento'
                : ' — padrão da plataforma'}
              .
            </p>

            {/* O quanto é contrato comercial: só o ADM mexe. O banco
                recusa de qualquer forma (fn_admin_define_taxa relê o
                perfil), então esconder aqui é cortesia, não defesa. */}
            {ehAdm && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <p className="text-sm font-medium mb-2">
                  🛡 Ajuste da plataforma (só ADM)
                </p>
                <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                  <Campo rotulo="Percentual (%)">
                    <input
                      className={classeEntrada}
                      value={ajuste.percentual}
                      onChange={(e) =>
                        setAjuste({ ...ajuste, percentual: e.target.value })
                      }
                      placeholder={String(evento.taxa.padraoPercentual)}
                      inputMode="decimal"
                    />
                  </Campo>
                  <Campo rotulo="Valor fixo por pedido">
                    <input
                      className={classeEntrada}
                      value={ajuste.fixa}
                      onChange={(e) => setAjuste({ ...ajuste, fixa: e.target.value })}
                      placeholder={textoDeCentavos(evento.taxa.padraoFixaCentavos)}
                      inputMode="decimal"
                    />
                  </Campo>
                  <div className="flex gap-2 mb-4">
                    <Botao
                      disabled={ocupado}
                      onClick={() => {
                        const p = ajuste.percentual.trim()
                          ? Number(ajuste.percentual.replace(',', '.'))
                          : null;
                        const f = ajuste.fixa.trim()
                          ? centavosDeTexto(ajuste.fixa)
                          : null;
                        if (p !== null && (Number.isNaN(p) || p < 0 || p > 100)) {
                          setErro('Percentual deve ficar entre 0 e 100.');
                          return;
                        }
                        if (ajuste.fixa.trim() && f === null) {
                          setErro('Valor fixo inválido. Use o formato 1,00.');
                          return;
                        }
                        void agir(
                          () => api.eventos.definirTaxa(eventoId, {
                            percentual: p,
                            fixaCentavos: f,
                          }),
                          'Taxa deste evento ajustada.',
                        );
                      }}
                    >
                      Aplicar
                    </Botao>
                    {evento.taxa.ajustadoNoEvento && (
                      <Botao
                        variante="neutro"
                        disabled={ocupado}
                        onClick={() => {
                          setAjuste({ percentual: '', fixa: '' });
                          void agir(
                            () => api.eventos.definirTaxa(eventoId, {
                              percentual: null,
                              fixaCentavos: null,
                            }),
                            'Evento voltou ao padrão da plataforma.',
                          );
                        }}
                      >
                        Usar o padrão
                      </Botao>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Campos vazios significam “seguir o padrão da plataforma”.
                  O que já foi vendido não muda: cada pedido guarda a taxa
                  que valia no dia.
                </p>
              </div>
            )}
          </div>
        </Cartao>
      )}

      {/* --------------------------------------------------- bilheteria */}
      {podeMexer && (
        <Cartao
          titulo="💵 Emitir ingresso (balcão)"
          sub="Venda recebida na mão ou cortesia. Não passa por gateway, então não há taxa."
          acao={
            <Botao
              variante="neutro"
              onClick={() => setVenda({ ...venda, aberta: !venda.aberta })}
              disabled={ativos.length === 0}
            >
              {venda.aberta ? 'Fechar' : 'Emitir'}
            </Botao>
          }
        >
          {ativos.length === 0 && (
            <p className="px-5 py-6 text-sm text-slate-500">
              Crie um lote ativo para poder emitir.
            </p>
          )}

          {emitidos && emitidos.length > 0 && (
            <div className="m-5 border border-green-200 bg-green-50 rounded-lg p-4">
              <p className="text-sm font-semibold text-green-900">
                {emitidos.length} ingresso(s) emitido(s)
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {emitidos.map((i) => (
                  <li key={i.codigo} className="flex items-center gap-2 flex-wrap">
                    <code className="font-mono font-semibold">{i.exibicao}</code>
                    {portalUrl() && (
                      <a
                        href={`${portalUrl()}/i/${i.codigo}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`${classeAcao} text-marca underline text-xs`}
                      >
                        abrir ingresso com QR ↗
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-green-900 mt-2">
                Mande o link ao comprador. É nele que fica o QR que o portão lê
                — e o código escrito, para quando a câmera não colaborar.
              </p>
            </div>
          )}

          {venda.aberta && ativos.length > 0 && (
            <form
              className="p-5 border-t border-slate-200"
              onSubmit={(e) => {
                e.preventDefault();
                if (ocupado || !venda.nome.trim() || !venda.email.trim()) return;
                void emitir();
              }}
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <Campo rotulo="Nome do comprador" obrigatorio>
                  <input
                    className={classeEntrada}
                    value={venda.nome}
                    onChange={(e) => setVenda({ ...venda, nome: e.target.value })}
                  />
                </Campo>
                <Campo
                  rotulo="E-mail"
                  obrigatorio
                  dica="É por ele que o ingresso é reenviado se o comprador perder o link."
                >
                  <input
                    type="email"
                    className={classeEntrada}
                    value={venda.email}
                    onChange={(e) => setVenda({ ...venda, email: e.target.value })}
                  />
                </Campo>
                <Campo rotulo="Telefone">
                  <input
                    className={classeEntrada}
                    value={venda.telefone}
                    onChange={(e) => setVenda({ ...venda, telefone: e.target.value })}
                  />
                </Campo>
                <Campo rotulo="Lote" obrigatorio>
                  <select
                    className={classeEntrada}
                    value={venda.loteId}
                    onChange={(e) => setVenda({ ...venda, loteId: e.target.value })}
                  >
                    <option value="">Selecione…</option>
                    {ativos.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome} — {l.precoCentavos === 0 ? 'gratuito' : moeda(l.precoCentavos)}
                        {l.restantes !== null ? ` (${l.restantes} restante)` : ''}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Quantidade" obrigatorio>
                  <input
                    className={classeEntrada}
                    value={venda.quantidade}
                    onChange={(e) => setVenda({ ...venda, quantidade: e.target.value })}
                    inputMode="numeric"
                  />
                </Campo>
                <Campo rotulo="Observações">
                  <input
                    className={classeEntrada}
                    value={venda.observacoes}
                    onChange={(e) =>
                      setVenda({ ...venda, observacoes: e.target.value })
                    }
                    placeholder="Ex.: pago em dinheiro no portão 2"
                  />
                </Campo>
              </div>

              <label className="flex items-center gap-2 text-sm mb-4">
                <input
                  type="checkbox"
                  checked={venda.cortesia}
                  onChange={(e) => setVenda({ ...venda, cortesia: e.target.checked })}
                />
                Cortesia — o pedido sai com total zero, mesmo em lote pago
              </label>

              <Botao
                type="submit"
                disabled={ocupado || !venda.nome.trim() || !venda.email.trim()}
              >
                {ocupado ? 'Emitindo…' : 'Emitir ingresso(s)'}
              </Botao>
            </form>
          )}
        </Cartao>
      )}

      {/* ------------------------------------------------------ pedidos */}
      <Cartao
        titulo="🧾 Pedidos"
        sub={`${pedidos?.length ?? 0} pedido(s) neste evento`}
      >
        <div className="divide-y divide-slate-100">
          {pedidos?.map((p) => (
            <div key={p.id} className="px-5 py-3">
              <div className="flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <p className="font-medium">
                    {p.compradorNome}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      {p.compradorEmail}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {new Date(p.criadoEm).toLocaleString('pt-BR')} ·{' '}
                    {p.origem === 'balcao' ? 'balcão' : p.origem} ·{' '}
                    <b
                      className={
                        p.status === 'pago'
                          ? 'text-green-700'
                          : p.status === 'cancelado' || p.status === 'estornado'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }
                    >
                      {p.status}
                    </b>
                    {p.observacoes ? ` · ${p.observacoes}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{moeda(p.totalCentavos)}</p>
                  {p.taxaCentavos > 0 && (
                    <p className="text-xs text-slate-500">
                      taxa {moeda(p.taxaCentavos)} · repasse{' '}
                      {moeda(p.repasseCentavos)}
                    </p>
                  )}
                </div>
                {podeMexer && p.status === 'pago' && (
                  <button
                    disabled={ocupado}
                    onClick={() => {
                      const motivo = prompt(
                        'Cancelar o pedido invalida todos os ingressos dele, na hora. Motivo (opcional):',
                      );
                      if (motivo === null) return;
                      void agir(
                        () => api.eventos.cancelarPedido(p.id, motivo || undefined),
                        'Pedido cancelado e ingressos invalidados.',
                      );
                    }}
                    className={`${classeAcao} text-sm text-slate-500 hover:text-red-600`}
                  >
                    cancelar
                  </button>
                )}
              </div>

              <ul className="mt-2 flex flex-wrap gap-2">
                {p.ingressos.map((i) => (
                  <li
                    key={i.codigo}
                    className={`text-xs border rounded-lg px-2 py-1 ${
                      i.status === 'valido'
                        ? 'border-slate-200 bg-white'
                        : 'border-red-200 bg-red-50 text-red-800 line-through'
                    }`}
                  >
                    <code className="font-mono font-semibold">{i.exibicao}</code>
                    <span className="text-slate-500 ml-1">
                      {i.lote}
                      {i.dia ? ` · ${formataData(i.dia)}` : ''}
                      {i.titular ? ` · ${i.titular}` : ''}
                    </span>
                    {portalUrl() && i.status === 'valido' && (
                      <a
                        href={`${portalUrl()}/i/${i.codigo}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`${classeAcao} ml-1 text-marca underline`}
                      >
                        QR
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {pedidos?.length === 0 && (
            <Vazio titulo="Nenhum pedido ainda">
              Aparecem aqui tanto a venda pela internet quanto a do balcão,
              assim que a primeira acontecer.
            </Vazio>
          )}
        </div>
      </Cartao>

      {/* ------------------------------------------------ dados do evento */}
      {podeMexer && (
        <Cartao
          titulo="Dados do evento"
          acao={
            <Botao variante="neutro" onClick={() => setEditando((v) => !v)}>
              {editando ? 'Cancelar' : 'Editar'}
            </Botao>
          }
        >
          {editando && (
            <form
              className="p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (ocupado || !cadastro.nome.trim()) return;
                void agir(async () => {
                  await api.eventos.atualizar(eventoId, {
                    nome: cadastro.nome,
                    descricao: cadastro.descricao || null,
                    localNome: cadastro.localNome || null,
                    estado: cadastro.estado || null,
                    cidade: cadastro.cidade || null,
                  });
                  setEditando(false);
                }, 'Dados salvos.');
              }}
            >
              <Campo rotulo="Nome" obrigatorio>
                <input
                  className={classeEntrada}
                  value={cadastro.nome}
                  onChange={(e) => setCadastro({ ...cadastro, nome: e.target.value })}
                />
              </Campo>
              <Campo rotulo="Local">
                <input
                  className={classeEntrada}
                  value={cadastro.localNome}
                  onChange={(e) =>
                    setCadastro({ ...cadastro, localNome: e.target.value })
                  }
                />
              </Campo>
              <div className="grid sm:grid-cols-2 gap-3">
                <Campo
                  rotulo="Estado"
                  dica="Define o fuso em que o portão decide que dia é hoje."
                >
                  <select
                    className={classeEntrada}
                    value={cadastro.estado}
                    onChange={(e) =>
                      setCadastro({ ...cadastro, estado: e.target.value, cidade: '' })
                    }
                  >
                    <option value="">Selecione…</option>
                    {estados.map((u) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Cidade">
                  <SeletorDeCidade
                    uf={cadastro.estado}
                    valor={cadastro.cidade}
                    aoMudar={(c) => setCadastro({ ...cadastro, cidade: c })}
                  />
                </Campo>
              </div>
              <Campo rotulo="Descrição">
                <textarea
                  rows={3}
                  className={classeEntrada}
                  value={cadastro.descricao}
                  onChange={(e) =>
                    setCadastro({ ...cadastro, descricao: e.target.value })
                  }
                />
              </Campo>
              <Botao type="submit" disabled={ocupado || !cadastro.nome.trim()}>
                Salvar
              </Botao>
            </form>
          )}
          {!editando && (
            <p className="px-5 py-4 text-sm text-slate-500">
              {evento.descricao || 'Sem descrição.'}
            </p>
          )}
        </Cartao>
      )}
    </div>
  );
}

/* ------------------------------------------- venda de produtos (RF035) */

/**
 * Liga a ficha de consumo no evento e escolhe o cardápio.
 *
 * ── POR QUE A APLICAÇÃO APARECE NA TELA ──────────────────────────────
 * Aplicar um cardápio não é só gravar um vínculo: cria, atualiza e
 * desativa lotes de ficha. O organizador precisa ver o que aconteceu —
 * e principalmente ver os **preservados**, que são os itens já vendidos
 * e que por isso NÃO receberam o preço novo. Sem esse número, quem sobe
 * a cerveja de R$ 8 para R$ 12 acha que subiu para todos.
 *
 * ── CARDÁPIO EM BRANCO NÃO É ERRO ────────────────────────────────────
 * É a cascata do banco: o padrão da conta, e na falta dele o catálogo
 * ativo inteiro. A tela diz isso com todas as letras, senão a opção
 * "nenhum" parece desligar a venda.
 */
function VendaDeProdutos({
  evento,
  aoAplicar,
  aoFalhar,
}: {
  evento: DetalheDoEvento;
  aoAplicar: () => Promise<void>;
  aoFalhar: (m: string) => void;
}) {
  const [salvando, setSalvando] = useState(false);
  const [conta, setConta] = useState<AplicacaoDoCardapio | null>(null);

  const fichas = evento.lotes.filter((l) => l.especie === 'ficha');

  const gravar = async (dados: {
    vendeProdutos?: boolean;
    cardapioId?: string | null;
  }) => {
    setSalvando(true);
    setConta(null);
    try {
      const r = await api.eventos.atualizar(evento.id, dados);
      setConta(r.cardapio);
      await aoAplicar();
    } catch (e) {
      aoFalhar(e instanceof Error ? e.message : 'Falha ao salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao
      titulo="🍺 Venda de produtos"
      sub="A ficha de consumo deste evento: o que o balcão entrega."
    >
      <div className="p-5 space-y-4">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={evento.vendeProdutos}
            disabled={salvando}
            onChange={(e) => void gravar({ vendeProdutos: e.target.checked })}
          />
          <span className="text-sm">
            <b>Vender produtos neste evento</b>
            <span className="block text-slate-500">
              Desligar não apaga nada: as fichas deixam de ser oferecidas na
              página pública e de ser vendidas, e voltam quando você religar.
            </span>
          </span>
        </label>

        {evento.vendeProdutos && (
          <>
            <label className="block text-sm">
              <span className="block mb-1 font-medium">Cardápio</span>
              <select
                className={`${classeEntrada} sm:max-w-80`}
                value={evento.cardapio?.id ?? ''}
                disabled={salvando}
                onChange={(e) =>
                  void gravar({ cardapioId: e.target.value || null })
                }
              >
                <option value="">
                  Usar o padrão da conta
                </option>
                {evento.cardapiosDaConta.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                    {c.padrao ? ' (padrão)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-xs text-slate-500">
              {evento.cardapio
                ? `Os itens de "${evento.cardapio.nome}" viram os lotes de ficha deste evento.`
                : 'Sem cardápio escolhido vale o padrão da conta — e, se não houver nenhum cadastrado, o catálogo de produtos inteiro.'}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Botao
                variante="neutro"
                disabled={salvando}
                onClick={async () => {
                  setSalvando(true);
                  setConta(null);
                  try {
                    setConta(await api.eventos.reaplicarCardapio(evento.id));
                    await aoAplicar();
                  } catch (e) {
                    aoFalhar(
                      e instanceof Error ? e.message : 'Falha ao aplicar.',
                    );
                  } finally {
                    setSalvando(false);
                  }
                }}
              >
                {salvando ? 'Aplicando…' : '⟳ Aplicar o cardápio de novo'}
              </Botao>
              <span className="text-xs text-slate-500">
                {fichas.length} ficha(s) à venda neste evento
              </span>
            </div>

            {conta && <ContaDaAplicacao conta={conta} />}
          </>
        )}
      </div>
    </Cartao>
  );
}

/** O que a aplicação do cardápio fez com os lotes. */
function ContaDaAplicacao({ conta }: { conta: AplicacaoDoCardapio }) {
  const linhas = [
    [conta.criados, 'criado(s)'],
    [conta.atualizados, 'com preço atualizado'],
    [conta.desativados, 'desativado(s) — saíram do cardápio depois de vendidos'],
    [conta.removidos, 'removido(s) — saíram do cardápio sem ter vendido'],
  ].filter(([n]) => Number(n) > 0) as [number, string][];

  if (!linhas.length && !conta.preservados) {
    return <Alerta tom="info">O evento já estava igual ao cardápio.</Alerta>;
  }

  return (
    <div className="space-y-2">
      {linhas.length > 0 && (
        <Alerta tom="info">
          {linhas.map(([n, texto]) => (
            <span key={texto} className="block">
              {n} item {texto}
            </span>
          ))}
        </Alerta>
      )}

      {/* o número que mais importa: preço de item já vendido não muda, e
          quem subiu o preço precisa saber que não valeu para esses */}
      {conta.preservados > 0 && (
        <Alerta tom="aviso">
          {conta.preservados} item com venda já feita <b>manteve o preço antigo</b>.
          Quem comprou pagou aquele valor, e o relatório deste evento precisa
          continuar dizendo isso.
        </Alerta>
      )}
    </div>
  );
}
