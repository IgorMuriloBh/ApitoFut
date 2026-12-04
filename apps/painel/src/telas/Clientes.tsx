import { useCallback, useEffect, useState } from 'react';
import { Alerta, Botao, Cartao, classeEntrada } from '../componentes/ui';
import { api, type ClienteDoEvento, type EventoDoPainel } from '../lib/api';
import { moeda } from '../lib/dominio';
import { podeEscrever } from '../lib/permissoes';
import { Esqueleto } from '../componentes/Esqueleto';
import { Vazio } from '../componentes/Vazio';
import {
  ListaOuTabela,
  type ColunaDaLista,
} from '../componentes/ListaOuTabela';

/**
 * A base de clientes dos eventos (RF035).
 *
 * ── DE ONDE VEM ESTA LISTA ───────────────────────────────────────────
 * Não há cadastro de cliente no sistema: quem compra é gravado no
 * pedido, e esta tela agrega o que já existe. Uma linha por pessoa em
 * cada evento, somando os pedidos dela ali.
 *
 * ── SÓ QUEM PAGOU ────────────────────────────────────────────────────
 * Carrinho abandonado e reserva vencida ficam no banco, mas não
 * aparecem aqui: quem desistiu no meio não comprou, e contá-lo
 * estragaria o número de ingressos — que é a pergunta que esta tela
 * responde.
 */

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export function Clientes() {
  const [eventos, setEventos] = useState<EventoDoPainel[]>([]);
  const [eventoId, setEventoId] = useState('');
  const [linhas, setLinhas] = useState<ClienteDoEvento[] | null>(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);

  const podeMexer = podeEscrever('evento');

  useEffect(() => {
    void api.eventos
      .listar()
      .then(setEventos)
      .catch(() => setEventos([]));
  }, []);

  const carregar = useCallback(async () => {
    setErro(null);
    setLinhas(null);
    try {
      setLinhas(await api.eventos.clientes(eventoId || undefined));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar a base.');
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // filtro local: a base já está na tela, e ir ao servidor a cada letra
  // seria esperar a rede para procurar o que já está na mão
  const termo = busca.trim().toLowerCase();
  const visiveis = (linhas ?? []).filter(
    (c) =>
      !termo ||
      c.nome.toLowerCase().includes(termo) ||
      c.email.toLowerCase().includes(termo) ||
      (c.telefone ?? '').toLowerCase().includes(termo),
  );

  const totais = visiveis.reduce(
    (a, c) => ({
      ingressos: a.ingressos + c.ingressos,
      valor: a.valor + c.totalCentavos,
    }),
    { ingressos: 0, valor: 0 },
  );

  const colunas: ColunaDaLista<ClienteDoEvento>[] = [
    {
      chave: 'nome',
      titulo: 'Nome',
      papel: 'principal',
      celula: (c) => (
        <>
          {c.nome}
          {c.documento && (
            <span className="block text-xs font-normal text-slate-500">
              {c.documento}
            </span>
          )}
        </>
      ),
    },
    {
      // sem rótulo: e-mail e telefone se anunciam sozinhos
      chave: 'contato',
      titulo: 'Contato',
      rotuloCurto: '',
      papel: 'apoio',
      celula: (c) => (
        /* `inline-block`, não `inline-flex`: caixa de flex não parte
           palavra, e um e-mail é um token sem espaço — em 320 px ele
           atravessava a coluna do valor em vez de quebrar. `min-h-11`
           continua valendo, que é o piso de toque da fase 1. */
        <a
          href={`mailto:${c.email}`}
          className="inline-block min-h-11 py-3 break-all text-marca hover:underline"
        >
          {c.email}
        </a>
      ),
    },
    ...(eventoId
      ? []
      : [
          {
            chave: 'evento',
            titulo: 'Evento',
            rotuloCurto: '',
            papel: 'apoio' as const,
            celula: (c: ClienteDoEvento) => c.evento,
          },
        ]),
    {
      chave: 'ingressos',
      titulo: 'Ingressos',
      rotuloCurto: 'ingresso(s)',
      papel: 'apoio',
      alinhamento: 'direita',
      celula: (c) => (
        <>
          {c.ingressos}
          {c.pedidos > 1 && (
            <span className="font-normal text-slate-500">
              {' '}
              em {c.pedidos} compras
            </span>
          )}
        </>
      ),
    },
    {
      chave: 'ultima',
      titulo: 'Última compra',
      rotuloCurto: '',
      papel: 'apoio',
      alinhamento: 'direita',
      celula: (c) => data(c.ultimaCompra),
    },
    {
      // o que decide numa base de clientes é quanto a pessoa já gastou
      chave: 'total',
      titulo: 'Total',
      papel: 'fim',
      alinhamento: 'direita',
      celula: (c) => <span className="text-sm">{moeda(c.totalCentavos)}</span>,
    },
  ];

  async function baixar() {
    setErro(null);
    setBaixando(true);
    try {
      await api.eventos.clientesCsv(eventoId || undefined);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível exportar.');
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto p-5 space-y-4">
      <header className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
        <div className="flex-1">
          <h1 className="text-xl font-bold">👥 Clientes dos eventos</h1>
          <p className="text-sm text-slate-500">
            Quem comprou ingresso, com quantos levou. Uma linha por pessoa em
            cada evento.
          </p>
        </div>
        {podeMexer && (
          <Botao
            variante="neutro"
            onClick={baixar}
            disabled={baixando || !visiveis.length}
          >
            {baixando ? 'Gerando…' : '⤓ Exportar CSV'}
          </Botao>
        )}
      </header>

      {erro && <Alerta tom="erro">{erro}</Alerta>}

      <Cartao>
        <div className="p-5 grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-sm font-medium mb-1.5">Evento</span>
            <select
              className={classeEntrada}
              value={eventoId}
              onChange={(e) => setEventoId(e.target.value)}
            >
              <option value="">Todos os eventos</option>
              {eventos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-sm font-medium mb-1.5">
              Procurar por nome, e-mail ou telefone
            </span>
            <input
              className={classeEntrada}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Ex.: Maria, @gmail, 31 9"
            />
          </label>
        </div>
      </Cartao>

      {linhas === null && (
        <Esqueleto linhas={6} />
      )}

      {linhas?.length === 0 && (
        <Cartao>
          <Vazio titulo="Nenhum cliente ainda" icone="👥">
            A base se forma sozinha: cada ingresso vendido ou emitido no
            balcão registra quem comprou. Quem abandonou a compra no meio não
            entra aqui.
          </Vazio>
        </Cartao>
      )}

      {linhas !== null && linhas.length > 0 && (
        <Cartao
          titulo={`${visiveis.length} cliente(s)`}
          sub={`${totais.ingressos} ingresso(s) · ${moeda(totais.valor)} no total`}
        >
          {/* seis colunas num celular de 320 px: "Maria Aparecida de
              Souza Albuquerque" caía numa coluna de 70 px e o resto da
              linha ficava fora da vista. Rolar de lado não responde
              "quanto esta pessoa já gastou" — exige ver as duas pontas.
              Mesma régua da classificação, na fase 3. */}
          <ListaOuTabela
            linhas={visiveis}
            chave={(c) => `${c.eventoId}-${c.email}`}
            colunas={colunas}
            vazio={
              <Vazio titulo="Nenhum cliente com esse termo">
                A busca olha nome, e-mail e telefone de quem comprou. Tente
                parte do nome, ou só o começo do e-mail.
              </Vazio>
            }
          />
        </Cartao>
      )}
    </div>
  );
}
