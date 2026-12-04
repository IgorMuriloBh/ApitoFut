import type { Metadata } from 'next';
import Link from 'next/link';
import { TabelaDeClassificacao } from '@/componentes/Classificacao';
import { LinhaDoJogo } from '@/componentes/LinhaDoJogo';
import { Vazio } from '@/componentes/Vazio';
import { api, type Competicao, type JogoPublico } from '@/lib/api';
import { variaveisDaCor } from '@/lib/cor';

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ aba?: string; cat?: string; sub?: string }>;
}

/**
 * Portal público — **uma página com abas**, como o protótipo
 * (`PORTAL_ABAS`, linha 3465). Antes era drill-down: escolher a categoria
 * numa tela para só então ver classificação e jogos misturados na outra.
 *
 * A aba é `?aba=` e a categoria `?cat=`, não estado de cliente: cada
 * combinação é uma URL que o organizador cola no grupo da competição, e
 * cada uma é renderizada no servidor — que é a razão de o portal ser Next.
 */

/** `nivel` é o status mínimo: 1 = publicada, 2 = em andamento/encerrada. */
const ABAS: { chave: string; rotulo: string; nivel: 1 | 2 }[] = [
  { chave: 'tabela', rotulo: 'Tabela', nivel: 1 },
  { chave: 'classificacao', rotulo: 'Classificação', nivel: 1 },
  { chave: 'resultados', rotulo: 'Resultados', nivel: 2 },
  { chave: 'estatisticas', rotulo: 'Estatísticas', nivel: 2 },
  { chave: 'escalacoes', rotulo: 'Escalações', nivel: 2 },
  { chave: 'aovivo', rotulo: 'Tempo real', nivel: 2 },
];

const nivelDoStatus = (status: string) =>
  status === 'em_andamento' || status === 'encerrada' ? 2 : 1;

/**
 * Sub-abas de Estatísticas (`?sub=`).
 *
 * As quatro listas empilhadas davam uma página de rolagem longa em que a
 * artilharia — que é o que quase todo mundo abre para ver — empurrava o
 * resto para fora da tela. Uma por vez, e a artilharia primeiro.
 *
 * Mesma disciplina das abas: a escolha é URL, não estado de cliente, para
 * o link continuar servindo quando alguém o colar no grupo da competição.
 */
const SUB_ESTATISTICAS: {
  chave: string;
  rotulo: string;
  campo: 'gols' | 'assistencias' | 'defesas' | 'cartoesAmarelos';
  /** cabeçalho da coluna do número: sem ele, "5" ao lado do nome não diz nada */
  metrica: string;
  /** o título do vazio: o que não há */
  vazio: string;
  /** e por que — todo ranking do portal enche do mesmo lugar, a súmula */
  porque: string;
}[] = [
  { chave: 'artilharia', rotulo: '🥇 Artilharia', campo: 'gols',
    metrica: 'Gols', vazio: 'Nenhum gol registrado ainda',
    porque: 'A artilharia é somada dos gols lançados na súmula das partidas.' },
  { chave: 'assistencias', rotulo: '🅰️ Assistências', campo: 'assistencias',
    metrica: 'Assistências', vazio: 'Nenhuma assistência registrada ainda',
    porque: 'A assistência é lançada junto com o gol, na súmula da partida.' },
  { chave: 'goleiros', rotulo: '🧤 Goleiros', campo: 'defesas',
    metrica: 'Defesas', vazio: 'Nenhuma defesa difícil registrada ainda',
    porque: 'A defesa difícil é um lance da súmula, como o gol e o cartão.' },
  { chave: 'disciplina', rotulo: '🟨 Disciplina', campo: 'cartoesAmarelos',
    metrica: 'Amarelos', vazio: 'Nenhum cartão registrado ainda',
    porque: 'Os cartões vêm da súmula das partidas desta categoria.' },
];

/**
 * O endereço de uma combinação aba/categoria/sub-aba.
 *
 * Uma função só, usada pela barra de abas e pelas sub-abas: duas versões
 * disto sairiam de sincronia na primeira vez que um parâmetro mudasse.
 * Trocar de aba ou de categoria NÃO leva a sub-aba junto — ela só faz
 * sentido dentro de Estatísticas, e voltar para a artilharia é o esperado.
 */
function montarHref(
  slug: string,
  varias: boolean,
  aba: string,
  categoriaId?: string,
  sub?: string,
) {
  const p = new URLSearchParams();
  if (aba !== 'tabela') p.set('aba', aba);
  if (categoriaId && varias) p.set('cat', categoriaId);
  if (sub && sub !== SUB_ESTATISTICAS[0].chave) p.set('sub', sub);
  const q = p.toString();
  return `/${slug}${q ? `?${q}` : ''}`;
}

/** SEO por competição — a razão de o portal ser SSR (CLAUDE.md). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await api.competicao(slug);
  return {
    title: c.nome,
    description: `${c.nome} — ${c.local.cidade}/${c.local.estado}. Tabela de jogos, classificação e resultados.`,
    openGraph: {
      title: c.nome,
      type: 'website',
      images: c.logoUrl ? [c.logoUrl] : undefined,
    },
  };
}

const STATUS_ROTULO: Record<string, string> = {
  publicada: 'Inscrições e tabela',
  em_andamento: 'Em andamento',
  encerrada: 'Encerrada',
};

export default async function PaginaCompeticao({ params, searchParams }: Props) {
  const { slug } = await params;
  const { aba: abaPedida, cat, sub: subPedida } = await searchParams;
  const c = await api.competicao(slug);

  const nivel = nivelDoStatus(c.status);
  const categoria =
    c.categorias.find((k) => k.id === cat) ?? c.categorias[0] ?? null;

  // aba inexistente, ou que o status ainda não libera, cai na tabela: um
  // link antigo compartilhado não pode virar página em branco
  const aba =
    ABAS.find((a) => a.chave === abaPedida && a.nivel <= nivel)?.chave ??
    'tabela';

  // sub-aba desconhecida cai na primeira, como a aba cai na tabela
  const sub =
    SUB_ESTATISTICAS.find((x) => x.chave === subPedida)?.chave ??
    SUB_ESTATISTICAS[0].chave;

  /**
   * Trocar de ABA descarta a sub-aba (ela só existe dentro de
   * Estatísticas); trocar de CATEGORIA a mantém — quem está comparando a
   * disciplina da Sub-13 quer ver a disciplina da Sub-15, não voltar para
   * a artilharia.
   */
  const href = (novaAba: string, novaCat?: string) =>
    montarHref(
      c.slug,
      c.categorias.length > 1,
      novaAba,
      novaCat ?? categoria?.id,
      novaAba === aba && aba === 'estatisticas' ? sub : undefined,
    );

  return (
    <main style={variaveisDaCor(c.corPrimaria)}>
      <header className="faixa">
        <div className="miolo" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          {c.logoUrl && (
            <img
              src={c.logoUrl}
              alt=""
              width={64}
              height={64}
              style={{
                width: 64,
                height: 64,
                objectFit: 'contain',
                background: '#fff',
                borderRadius: 12,
                padding: 4,
                flexShrink: 0,
              }}
            />
          )}
          <div>
            <span className="pill">{STATUS_ROTULO[c.status] ?? c.status}</span>
            <h1 style={{ fontSize: 26, marginTop: 6 }}>{c.nome}</h1>
            <p style={{ fontSize: 14 }}>
              {c.local.cidade} / {c.local.estado}
              {c.dataInicio ? ` · ${formata(c.dataInicio)}` : ''}
              {c.dataFim ? ` → ${formata(c.dataFim)}` : ''}
            </p>
          </div>
        </div>
      </header>

      {/* A CATEGORIA VEM ANTES DAS ABAS, e não encostada nelas do lado
          direito. Ela é o recorte de tudo que aparece embaixo — tabela,
          classificação, artilharia — e no canto passava por filtro
          secundário. Aqui fica na linha de leitura: competição → categoria
          → o que você quer ver dela. */}
      {c.categorias.length > 1 && categoria && (
        <nav className="barra-cats" aria-label="Categoria">
          <div className="miolo cats-linha">
            <span className="cats-rotulo">Categoria</span>
            {c.categorias.map((k) => (
              <Link
                key={k.id}
                href={href(aba, k.id)}
                className={k.id === categoria.id ? 'cat ativa' : 'cat'}
                aria-current={k.id === categoria.id ? 'page' : undefined}
              >
                {k.nome}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* Abas. A bloqueada aparece com cadeado em vez de sumir: o visitante
          vê que existe mais conteúdo a caminho, e sabe o que esperar quando
          a competição começar. */}
      {/* `<nav>` com rótulo e `aria-current`: esta é a navegação principal
          do portal, e sem isso o leitor de tela não anuncia nem que é
          navegação nem qual aba está aberta. As subabas de estatística já
          faziam assim — o padrão existia no arquivo e não tinha sido
          aplicado à navegação maior. */}
      <nav className="barra-abas" aria-label="Seções da competição">
        <div className="miolo abas">
          {ABAS.map((a) =>
            a.nivel <= nivel ? (
              <Link
                key={a.chave}
                href={href(a.chave)}
                className={a.chave === aba ? 'aba ativa' : 'aba'}
                aria-current={a.chave === aba ? 'page' : undefined}
              >
                {a.rotulo}
              </Link>
            ) : (
              <span
                key={a.chave}
                className="aba travada"
                title="Disponível quando a competição entrar em andamento"
              >
                {a.rotulo} 🔒
              </span>
            ),
          )}
        </div>
      </nav>

      <div className="miolo" style={{ paddingBottom: 40 }}>
        {!categoria ? (
          <div className="cartao">
            <Vazio titulo="Competição sem categorias">
              Toda tabela, classificação e estatística do portal é de uma
              categoria. Esta competição ainda não tem nenhuma cadastrada — a
              página enche assim que o organizador criar a primeira.
            </Vazio>
          </div>
        ) : (
          <Conteudo
            aba={aba}
            sub={sub}
            competicao={c}
            categoriaId={categoria.id}
          />
        )}

        {aba === 'tabela' && c.regulamento && (
          <div className="cartao">
            <h2>Regulamento</h2>
            <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{c.regulamento}</p>
          </div>
        )}
      </div>
    </main>
  );
}

async function Conteudo({
  aba,
  sub,
  competicao,
  categoriaId,
}: {
  aba: string;
  sub: string;
  competicao: Competicao;
  categoriaId: string;
}) {
  const slug = competicao.slug;

  if (aba === 'classificacao') {
    const cls = await api.classificacao(slug, categoriaId);
    /*
     * As dez colunas eram FIXAS aqui, e a configuração da categoria
     * (`colunasVisiveis`) vinha na resposta e era descartada: liga que
     * escondia "gols contra" via a coluna no portal, e liga que
     * habilitava cartões, aproveitamento ou coluna extra não via nenhum
     * deles. Quem monta a tabela agora é o componente, compartilhado com
     * a página da categoria — eram duas montagens da mesma tabela, e foi
     * assim que uma delas divergiu.
     */
    return <TabelaDeClassificacao dados={cls} />;
  }

  if (aba === 'estatisticas') {
    const est = await api.estatisticas(slug, categoriaId);
    if (!est) return <Travado />;

    const atual =
      SUB_ESTATISTICAS.find((x) => x.chave === sub) ?? SUB_ESTATISTICAS[0];

    /**
     * Sem `<h2>`: a sub-aba ativa logo acima já nomeia a lista, e repetir
     * "🥇 Artilharia" duas vezes seguidas é ruído. Quem nomeia a coluna do
     * número é o cabeçalho da tabela — antes não havia nenhum, e um "5" ao
     * lado do nome podia ser gol, defesa ou cartão.
     */
    const ranking = (
      campo: 'gols' | 'assistencias' | 'defesas' | 'cartoesAmarelos',
      metrica: string,
      vazio: string,
      porque: string,
    ) => {
      const lista = est.atletas
        .filter((a) => a[campo] > 0)
        .sort((x, y) => y[campo] - x[campo])
        .slice(0, 10);
      return (
        <div className="cartao">
          {lista.length === 0 ? (
            <Vazio titulo={vazio}>{porque}</Vazio>
          ) : (
            <table>
              <thead>
                <tr>
                  <th style={{ width: 28 }}>#</th>
                  <th style={{ textAlign: 'left' }}>Atleta</th>
                  <th style={{ textAlign: 'right' }}>{metrica}</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((a, i) => (
                  <tr key={a.atletaId}>
                    <td style={{ width: 28 }}>{i + 1}</td>
                    {/* a regra global centraliza td; o nome acompanha o
                        cabeçalho "Atleta", que é alinhado à esquerda */}
                    <td style={{ textAlign: 'left' }}>
                      <b>{a.nome}</b>
                      <span
                        style={{
                          display: 'block',
                          fontSize: 12,
                          color: 'var(--tinta2)',
                        }}
                      >
                        {a.equipe}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>
                      {a[campo]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      );
    };

    return (
      <>
        {/* uma lista por vez: as quatro empilhadas viravam rolagem longa,
            com a artilharia empurrando o resto para fora da tela */}
        <nav className="subabas" aria-label="Estatísticas">
          {SUB_ESTATISTICAS.map((x) => (
            <Link
              key={x.chave}
              href={montarHref(
                slug,
                competicao.categorias.length > 1,
                aba,
                categoriaId,
                x.chave,
              )}
              className={x.chave === atual.chave ? 'subaba ativa' : 'subaba'}
              aria-current={x.chave === atual.chave ? 'page' : undefined}
            >
              {x.rotulo}
            </Link>
          ))}
        </nav>
        {ranking(atual.campo, atual.metrica, atual.vazio, atual.porque)}
      </>
    );
  }

  if (aba === 'escalacoes') {
    const elencos = await api.elencos(slug, categoriaId);
    if (!elencos) return <Travado />;

    if (elencos.equipes.length === 0) {
      return (
        <div className="cartao">
          <Vazio titulo="Nenhuma equipe inscrita">
            As escalações saem do elenco de cada equipe desta categoria, e ela
            ainda não tem equipes inscritas.
          </Vazio>
        </div>
      );
    }

    return (
      <>
        {elencos.equipes.map((e) => (
          <div className="cartao" key={e.id}>
            <h2>{e.nome}</h2>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 40 }}>Nº</th>
                  <th>Atleta</th>
                  <th>Posição</th>
                </tr>
              </thead>
              <tbody>
                {e.atletas.map((a, i) => (
                  <tr key={`${e.id}-${i}`}>
                    <td>{a.numero ?? '—'}</td>
                    <td>
                      <b>{a.nome}</b>
                      {a.apelido && (
                        <span style={{ color: 'var(--tinta2)' }}> “{a.apelido}”</span>
                      )}
                    </td>
                    <td>{a.posicao ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </>
    );
  }

  // tabela, resultados e tempo real saem da mesma consulta: o que muda é o
  // recorte por status do jogo
  const tabela = await api.jogos(slug, categoriaId);
  const todos: JogoPublico[] = [
    ...tabela.faseGrupos.flatMap((g) => g.rodadas.flatMap((r) => r.jogos)),
    ...tabela.mataMata.flatMap((f) => f.jogos),
  ];

  if (aba === 'aovivo') {
    const vivos = todos.filter((j) => j.status === 'ao_vivo');
    return (
      <div className="cartao">
        <h2>🔴 Partidas em tempo real</h2>
        {vivos.length === 0 ? (
          <Vazio titulo="Nenhuma partida ao vivo agora">
            Quando o organizador iniciar um jogo desta categoria, o placar e a
            cronologia aparecem aqui e atualizam sozinhos.
          </Vazio>
        ) : (
          vivos.map((j) => (
            <LinhaDoJogo key={j.id} jogo={j} slug={slug} categoriaId={categoriaId} />
          ))
        )}
      </div>
    );
  }

  if (aba === 'resultados') {
    const encerrados = todos.filter((j) => j.status === 'encerrado').reverse();
    return (
      <div className="cartao">
        <h2>Resultados — {encerrados.length} jogo(s)</h2>
        {encerrados.length === 0 ? (
          <Vazio titulo="Nenhum resultado ainda">
            Os placares aparecem aqui assim que as partidas forem encerradas na
            súmula. Até lá, a aba Tabela mostra data, hora e local de cada jogo.
          </Vazio>
        ) : (
          encerrados.map((j) => (
            <LinhaDoJogo key={j.id} jogo={j} slug={slug} categoriaId={categoriaId} />
          ))
        )}
      </div>
    );
  }

  return (
    <>
      {tabela.faseGrupos.map((g) => (
        <div className="cartao" key={g.grupo ?? 'unico'}>
          <h2>{g.grupo ? `Grupo ${g.grupo}` : 'Fase de grupos'}</h2>
          {g.rodadas.map((r) => (
            <div key={r.rodada}>
              <div className="rodada">{r.rodada}ª rodada</div>
              {r.jogos.map((j) => (
                <LinhaDoJogo key={j.id} jogo={j} slug={slug} categoriaId={categoriaId} />
              ))}
            </div>
          ))}
        </div>
      ))}

      {tabela.mataMata.map((f) => (
        <div className="cartao" key={f.chave}>
          <h2>{f.nome}</h2>
          {f.jogos.map((j) => (
            <LinhaDoJogo key={j.id} jogo={j} slug={slug} categoriaId={categoriaId} />
          ))}
        </div>
      ))}

      {tabela.totalJogos === 0 && (
        <div className="cartao">
          <Vazio titulo="Tabela ainda não gerada">
            O organizador ainda não sorteou os jogos desta categoria. A
            classificação também só começa a contar depois do primeiro jogo
            encerrado.
          </Vazio>
        </div>
      )}
    </>
  );
}

/** Aba que existe, mas cujo conteúdo o status ainda não libera. */
function Travado() {
  return (
    <div className="cartao">
      <Vazio titulo="🔒 Conteúdo ainda não liberado">
        Escalações, estatísticas individuais e cronologia de lances ficam
        disponíveis quando a competição entrar em andamento. Até lá o portal
        mostra tabela de jogos e classificação, sem nome de atleta.
      </Vazio>
    </div>
  );
}

function formata(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
