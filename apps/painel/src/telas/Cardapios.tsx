import { useCallback, useEffect, useState } from 'react';
import { Alerta, Botao, Cartao, classeEntrada, LARGURA_DO_CAMPO } from '../componentes/ui';
import {
  api,
  type CardapioCompleto,
  type CardapioDaLista,
} from '../lib/api';
import { centavosDeTexto, moeda } from '../lib/dominio';
import { Esqueleto } from '../componentes/Esqueleto';
import { Vazio } from '../componentes/Vazio';

/**
 * Cardápios da conta (RF035).
 *
 * ── O CARDÁPIO É UM MOLDE, NÃO UMA VENDA ─────────────────────────────
 * Produtos é o CATÁLOGO: tudo que a conta vende, alguma vez. Cardápio é
 * um recorte nomeado desse catálogo, com preço próprio quando for o
 * caso — "Bar da final", "Cantina do sub-11". Ele não vende nada
 * sozinho; serve para montar o evento de uma vez em vez de criar um
 * lote de ficha por produto, à mão, toda edição.
 *
 * ── O PREÇO EM BRANCO SEGUE O CATÁLOGO ───────────────────────────────
 * E a tela mostra o preço do catálogo ao lado, sempre. Sem isso, quem
 * deixa o campo vazio não sabe por quanto vai vender — e quem preenche
 * não sabe de quanto está mudando.
 */

export function Cardapios() {
  const [lista, setLista] = useState<CardapioDaLista[] | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      setLista(await api.cardapios());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar.');
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <div className="max-w-4xl mx-auto p-5 space-y-4">
      {/* esta tela era a única da conta sem cabeçalho de página: o
          título vinha do `Cartao`, que emite `<h2>`, e o documento
          começava no segundo nível. Também não tinha o `p-5 max-w-4xl`
          das irmãs — encostava na borda da tela. */}
      <header className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3">
        <div className="flex-1">
          <h1 className="text-xl font-bold">📋 Cardápios</h1>
          <p className="text-sm text-slate-500">
            Recortes do catálogo, prontos para usar no evento.
          </p>
        </div>
        <Botao onClick={() => setCriando(true)} disabled={criando}>
          + Novo cardápio
        </Botao>
      </header>

      <Cartao>
        <div className="p-5">
          <p className="text-xs text-slate-500">
            O cardápio junta produtos do <b>catálogo</b> e pode redefinir o
            preço deles. Um deles pode ser o <b>padrão</b> da conta: é o que
            os eventos usam quando não escolhem nenhum. Sem cardápio nenhum,
            vale o catálogo inteiro.
          </p>
        </div>
      </Cartao>

      {erro && <Alerta tom="erro">{erro}</Alerta>}

      {criando && (
        <FormularioDoCardapio
          aoFechar={() => setCriando(false)}
          aoSalvar={async (dados) => {
            const novo = await api.salvarCardapio(dados);
            setCriando(false);
            await carregar();
            setAbertoId(novo.id);
          }}
        />
      )}

      {lista === null && !erro && (
        <Esqueleto linhas={3} />
      )}

      {lista?.length === 0 && !criando && (
        <Cartao>
          <Vazio titulo="Nenhum cardápio ainda" icone="📋">
            Enquanto não houver nenhum, os eventos vendem o catálogo inteiro.
            Crie um para escolher o que entra e por quanto.
          </Vazio>
        </Cartao>
      )}

      {lista?.map((c) =>
        abertoId === c.id ? (
          <EditorDoCardapio
            key={c.id}
            cardapioId={c.id}
            aoFechar={() => setAbertoId(null)}
            aoMudar={carregar}
            aoFalhar={setErro}
          />
        ) : (
          <Cartao key={c.id}>
            <div className="p-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-48">
                <p className="font-medium">
                  {c.nome}
                  {c.padrao && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                      padrão da conta
                    </span>
                  )}
                  {!c.ativo && (
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      inativo
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {c.descricao ? `${c.descricao} · ` : ''}
                  {c.itens} item(ns)
                </p>
              </div>
              <Botao variante="neutro" onClick={() => setAbertoId(c.id)}>
                Abrir
              </Botao>
            </div>
          </Cartao>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------- cadastro do cardápio */

function FormularioDoCardapio({
  inicial,
  aoFechar,
  aoSalvar,
}: {
  inicial?: { id: string; nome: string; descricao: string | null; padrao: boolean; ativo: boolean };
  aoFechar: () => void;
  aoSalvar: (dados: Record<string, unknown>) => Promise<void>;
}) {
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [padrao, setPadrao] = useState(inicial?.padrao ?? false);
  const [ativo, setAtivo] = useState(inicial?.ativo ?? true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <Cartao titulo={inicial ? 'Editar cardápio' : 'Novo cardápio'}>
      <form
        className="p-5 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (salvando || !nome.trim()) return;
          setErro(null);
          setSalvando(true);
          try {
            await aoSalvar({
              ...(inicial && { id: inicial.id }),
              nome: nome.trim(),
              descricao: descricao.trim() || null,
              padrao,
              ...(inicial && { ativo }),
            });
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Falha ao salvar.');
          } finally {
            setSalvando(false);
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="block mb-1 font-medium">Nome</span>
            <input
              className={classeEntrada}
              value={nome}
              placeholder="Bar da final"
              onChange={(e) => setNome(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="block mb-1 font-medium">Descrição (opcional)</span>
            <input
              className={classeEntrada}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={padrao}
            onChange={(e) => setPadrao(e.target.checked)}
          />
          <span>
            É o <b>padrão da conta</b>
            <span className="text-slate-500">
              {' '}
              — usado pelos eventos que não escolhem nenhum
            </span>
          </span>
        </label>

        {inicial && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
            />
            <span>Ativo</span>
          </label>
        )}

        {erro && <Alerta tom="erro">{erro}</Alerta>}

        <div className="flex gap-2">
          <Botao type="submit" disabled={salvando || !nome.trim()}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Botao>
          <Botao variante="neutro" onClick={aoFechar}>
            Cancelar
          </Botao>
        </div>
      </form>
    </Cartao>
  );
}

/* ------------------------------------------------------ itens do cardápio */

function EditorDoCardapio({
  cardapioId,
  aoFechar,
  aoMudar,
  aoFalhar,
}: {
  cardapioId: string;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
  aoFalhar: (m: string) => void;
}) {
  const [dados, setDados] = useState<CardapioCompleto | null>(null);
  /** produtoId → texto do preço; string vazia significa "siga o catálogo". */
  const [precos, setPrecos] = useState<Record<string, string>>({});
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState(false);
  const [editandoCabecalho, setEditandoCabecalho] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const c = await api.cardapio(cardapioId);
    setDados(c);
    setEscolhidos(new Set(c.itens.map((i) => i.produtoId)));
    setPrecos(
      Object.fromEntries(
        c.itens.map((i) => [
          i.produtoId,
          i.precoCentavos == null
            ? ''
            : (i.precoCentavos / 100).toFixed(2).replace('.', ','),
        ]),
      ),
    );
  }, [cardapioId]);

  useEffect(() => {
    carregar().catch((e) =>
      aoFalhar(e instanceof Error ? e.message : 'Falha ao abrir o cardápio.'),
    );
  }, [carregar, aoFalhar]);

  if (!dados) {
    return (
      <Cartao>
        <Esqueleto linhas={5} />
      </Cartao>
    );
  }

  const porGrupo = new Map<string, typeof dados.catalogo>();
  for (const p of dados.catalogo) {
    const lista = porGrupo.get(p.grupo) ?? [];
    lista.push(p);
    porGrupo.set(p.grupo, lista);
  }

  async function salvarItens() {
    setSalvando(true);
    try {
      const itens = [...escolhidos].map((produtoId, ordem) => {
        const texto = (precos[produtoId] ?? '').trim();
        const centavos = texto ? centavosDeTexto(texto) : null;
        if (texto && centavos === null) {
          throw new Error(
            `Preço inválido em um dos itens: "${texto}". Use algo como 12,00.`,
          );
        }
        return { produtoId, precoCentavos: centavos, ordem };
      });

      await api.salvarItensDoCardapio(cardapioId, itens);
      setAviso(`${itens.length} item(ns) salvo(s) neste cardápio.`);
      await carregar();
      await aoMudar();
    } catch (e) {
      aoFalhar(e instanceof Error ? e.message : 'Falha ao salvar.');
    } finally {
      setSalvando(false);
    }
  }

  const alternar = (produtoId: string) => {
    const copia = new Set(escolhidos);
    if (copia.has(produtoId)) copia.delete(produtoId);
    else copia.add(produtoId);
    setEscolhidos(copia);
  };

  return (
    <Cartao
      titulo={`📋 ${dados.nome}`}
      sub={
        dados.padrao
          ? 'Padrão da conta — os eventos usam este quando não escolhem outro'
          : dados.descricao ?? undefined
      }
      acao={
        <div className="flex gap-2">
          <Botao variante="neutro" onClick={() => setEditandoCabecalho(true)}>
            Editar
          </Botao>
          <Botao variante="neutro" onClick={aoFechar}>
            Fechar
          </Botao>
        </div>
      }
    >
      <div className="p-5 space-y-4">
        {aviso && <Alerta tom="info">{aviso}</Alerta>}

        {editandoCabecalho && (
          <FormularioDoCardapio
            inicial={dados}
            aoFechar={() => setEditandoCabecalho(false)}
            aoSalvar={async (d) => {
              await api.salvarCardapio(d);
              setEditandoCabecalho(false);
              await carregar();
              await aoMudar();
            }}
          />
        )}

        {/* o form começa DEPOIS do cabeçalho: ele também é um form, e
            `<form>` dentro de `<form>` é HTML inválido. O `space-y-4`
            vem junto para a lista e o rodapé continuarem espaçados como
            quando eram filhos diretos do corpo. */}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!salvando) void salvarItens();
          }}
        >
        {dados.catalogo.length === 0 ? (
          <p className="text-sm text-slate-500">
            O catálogo está vazio. Cadastre produtos em <b>Produtos</b> antes de
            montar o cardápio.
          </p>
        ) : (
          [...porGrupo.entries()].map(([grupo, produtos]) => (
            <div key={grupo}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                {grupo}
              </p>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {produtos.map((p) => {
                  const dentro = escolhidos.has(p.id);
                  return (
                    <li
                      key={p.id}
                      className={`p-3 flex flex-wrap items-center gap-3 ${
                        dentro ? 'bg-white' : 'bg-slate-50/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={dentro}
                        onChange={() => alternar(p.id)}
                      />
                      {p.imagemUrl && (
                        <img
                          src={p.imagemUrl}
                          alt=""
                          className="w-8 h-8 rounded object-cover"
                        />
                      )}
                      <span className="flex-1 min-w-32 text-sm">{p.nome}</span>

                      {/* o preço do catálogo fica SEMPRE à vista: sem ele,
                          quem deixa o campo vazio não sabe por quanto vai
                          vender, e quem preenche não sabe de quanto mudou */}
                      <span className="text-xs text-slate-500 w-24 text-right">
                        catálogo {moeda(p.precoCentavos)}
                      </span>

                      <input
                        className={`${classeEntrada} ${LARGURA_DO_CAMPO.estreito} text-sm`}
                        placeholder="seguir"
                        disabled={!dentro}
                        value={precos[p.id] ?? ''}
                        onChange={(e) =>
                          setPrecos({ ...precos, [p.id]: e.target.value })
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}

        <p className="text-xs text-slate-500">
          Deixe o preço em branco para <b>seguir o catálogo</b>. Preencha só
          quando o produto custar outra coisa neste cardápio.
        </p>

        <div className="flex flex-wrap gap-2">
          <Botao type="submit" disabled={salvando}>
            {salvando ? 'Salvando…' : `Salvar ${escolhidos.size} item(ns)`}
          </Botao>

          <span className="flex-1" />

          <Botao
            variante="perigo"
            onClick={async () => {
              await api.removerCardapio(cardapioId);
              aoFechar();
              await aoMudar();
            }}
          >
            Apagar cardápio
          </Botao>
        </div>
        </form>
      </div>
    </Cartao>
  );
}
