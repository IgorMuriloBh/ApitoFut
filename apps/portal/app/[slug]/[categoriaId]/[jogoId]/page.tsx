import type { Metadata } from 'next';
import Link from 'next/link';
import { api, type Escalado, type Lance } from '@/lib/api';
import { Vazio } from '@/componentes/Vazio';
import AoVivo from './AoVivo';
import { variaveisDaCor } from '@/lib/cor';

interface Props {
  params: Promise<{ slug: string; categoriaId: string; jogoId: string }>;
}

const ICONE: Record<string, string> = {
  gol: '⚽', penalti: '🎯', cartao_amarelo: '🟨', cartao_vermelho: '🟥',
  cartao_azul: '🟦', substituicao: '🔁', escanteio: '🚩',
  defesa_dificil: '🧤', defesa_penalti: '🧤', jogador_destaque: '⭐',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, categoriaId, jogoId } = await params;
  const d = await api.jogo(slug, categoriaId, jogoId);
  const titulo = `${d.jogo.mandante.nome} × ${d.jogo.visitante.nome}`;
  return {
    title: `${titulo} — ${d.competicao.nome}`,
    description: `${titulo} pela ${d.categoria.nome} da ${d.competicao.nome}.`,
  };
}

export default async function PaginaJogo({ params }: Props) {
  const { slug, categoriaId, jogoId } = await params;
  const [comp, d] = await Promise.all([
    api.competicao(slug),
    api.jogo(slug, categoriaId, jogoId),
  ]);
  const j = d.jogo;

  return (
    <main style={variaveisDaCor(comp.corPrimaria)}>
      <header className="faixa">
        <div className="miolo" style={{ textAlign: 'center' }}>
          {/* O caminho de volta, fase 4.
              Era um link só, "← Categoria · Competição", que levava à
              categoria: o nome da competição estava ali como texto, sem
              ser clicável, e sair daqui para a página da competição exigia
              dois passos. A trilha torna os dois níveis alcançáveis e diz
              onde a página fica — e os destinos não mudaram, então a
              página da categoria continua tendo quem a alcance. */}
          <nav aria-label="Trilha de navegação" className="trilha">
            <Link href={`/${slug}`}>{comp.nome}</Link>
            <span aria-hidden="true">›</span>
            <Link href={`/${slug}/${categoriaId}`}>{d.categoria.nome}</Link>
          </nav>
          {/* O <h1> que faltava: esta era a única página do portal sem
              nenhum. O título de uma página de jogo é o confronto, e ele
              já estava desenhado aqui — era <strong> de 18 px, que não
              entra no sumário de quem navega por cabeçalhos. */}
          <h1 className="confronto">
            <span className="confronto-lado">{j.mandante.nome}</span>
            {j.aoVivo ? (
              <AoVivo
                slug={slug}
                categoriaId={categoriaId}
                jogoId={jogoId}
                placarInicial={j.placar ?? { mandante: 0, visitante: 0 }}
              />
            ) : (
              <span className="placar" style={{ fontSize: 22, padding: '6px 16px' }}>
                {j.placar ? `${j.placar.mandante} × ${j.placar.visitante}` : j.hora ?? '—'}
              </span>
            )}
            <span className="confronto-lado fora">{j.visitante.nome}</span>
          </h1>
          {j.penaltis && (
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Pênaltis: {j.penaltis.mandante} × {j.penaltis.visitante}
            </p>
          )}
          <p style={{ fontSize: 13, marginTop: 8 }}>
            {j.fase?.nome}
            {j.grupo ? ` · Grupo ${j.grupo}` : ''}
            {j.rodada ? ` · ${j.rodada}ª rodada` : ''}
            {/* a data faltava aqui: o placar do meio troca a hora pelo
                resultado quando o jogo acaba, e o dia não aparecia em
                lugar nenhum da página */}
            {j.data ? ` · ${formataData(j.data)}` : ''}
            {j.hora ? ` · ${j.hora}` : ''}
            {j.campo ? ` · ${j.campo.nome}` : ''}
            {j.arbitro ? ` · Árbitro: ${j.arbitro.nome}` : ''}
          </p>
        </div>
      </header>

      <div className="miolo">
        {d.motivoBloqueio && <p className="aviso">🔒 {d.motivoBloqueio}</p>}

        {d.lances && (
          <div className="cartao">
            <h2>Cronologia</h2>
            {d.lances.length === 0 ? (
              <CronologiaVazia status={j.status} />
            ) : (
              <ul className="timeline">
                {d.lances.map((l) => (
                  <LinhaLance key={l.id} lance={l} />
                ))}
              </ul>
            )}
          </div>
        )}

        {d.escalacoes && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            <Elenco
              titulo={j.mandante.nome}
              atletas={d.escalacoes.mandante}
              status={j.status}
            />
            <Elenco
              titulo={j.visitante.nome}
              atletas={d.escalacoes.visitante}
              status={j.status}
            />
          </div>
        )}
      </div>
    </main>
  );
}

function LinhaLance({ lance: l }: { lance: Lance }) {
  return (
    <li>
      <span className="min">
        {l.minuto}&apos; {l.periodo <= 2 ? `${l.periodo}T` : ''}
      </span>
      <span>
        {ICONE[l.tipo] ?? '•'} <b>{rotulo(l)}</b>
        {l.atleta ? ` — ${l.atleta.nome}` : ''}
        {l.assistencia ? ` (assistência: ${l.assistencia.nome})` : ''}
        {l.substituido ? ` (sai: ${l.substituido.nome})` : ''}
        <small style={{ color: 'var(--tinta2)' }}> · {l.time.nome}</small>
      </span>
    </li>
  );
}

function rotulo(l: Lance): string {
  if (l.tipo === 'gol') return l.golContra ? 'Gol contra' : 'Gol';
  if (l.tipo === 'penalti') return l.convertido === false ? 'Pênalti perdido' : 'Gol de pênalti';
  return l.tipo.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

function Elenco({
  titulo,
  atletas,
  status,
}: {
  titulo: string;
  atletas: Escalado[];
  status: string;
}) {
  return (
    <div className="cartao" style={{ margin: 0, marginBottom: 16 }}>
      <h2>{titulo}</h2>
      {atletas.length === 0 ? (
        <EscalacaoVazia equipe={titulo} status={status} />
      ) : (
        <table>
          <tbody>
            {atletas.map((a) => (
              <tr key={a.atletaId}>
                <td style={{ width: 34, color: 'var(--tinta2)' }}>
                  <b>{a.numero ?? '—'}</b>
                </td>
                <td style={{ textAlign: 'left' }}>{a.nome}</td>
                <td style={{ color: 'var(--tinta2)' }}>{a.posicao ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * Por que a cronologia está vazia (fase 4 da auditoria).
 *
 * Era "Nenhum lance registrado." para qualquer jogo — e a frase servia
 * para situações opostas: jogo que ainda não começou (vai encher), jogo
 * encerrado em súmula branca (não vai), e jogo decidido fora de campo,
 * que tem placar SEM nenhum lance. Quem lê não tem como distinguir, e a
 * terceira é a que mais confunde: um 3 × 0 de W.O. com cronologia vazia
 * parece erro do portal.
 *
 * O caso da privacidade (competição `publicada`, que retém nomes de
 * atleta) não passa por aqui: a API devolve `lances: null`, o cartão
 * inteiro não é desenhado e o aviso de 🔒 explica no lugar dele.
 */
function CronologiaVazia({ status }: { status: string }) {
  if (status === 'wo') {
    return (
      <Vazio titulo="Partida decidida por W.O.">
        Não houve jogo em campo, então não existe lance para mostrar. O
        resultado do W.O. é decidido pela organização, fora da súmula.
      </Vazio>
    );
  }
  if (status === 'cancelado') {
    return (
      <Vazio titulo="Partida cancelada">
        O jogo não aconteceu. Se for remarcado, a cronologia aparece aqui.
      </Vazio>
    );
  }
  if (status === 'ao_vivo') {
    return (
      <Vazio titulo="A partida começou agora">
        Nenhum lance foi registrado até este momento. Esta página atualiza
        sozinha a cada lance — não precisa recarregar.
      </Vazio>
    );
  }
  if (status === 'encerrado') {
    return (
      <Vazio titulo="Nenhum lance registrado nesta partida">
        A súmula foi encerrada sem lances. O placar do portal é somado dos
        gols da súmula, e é por isso que ele ficou em 0 × 0.
      </Vazio>
    );
  }
  return (
    <Vazio titulo="A partida ainda não começou">
      Gols, cartões e substituições aparecem aqui conforme o jogo acontece,
      lançados pela mesa na súmula.
    </Vazio>
  );
}

/**
 * Por que o elenco está vazio, e de qual equipe (fase 4).
 *
 * "Escalação não divulgada." não dizia nem de quem nem por quê, e o
 * cartão aparece duas vezes na tela, uma por equipe. Antes da partida a
 * ausência é normal; depois dela é uma lacuna da súmula daquela equipe —
 * e é informação diferente para quem procura se o filho entrou em campo.
 */
function EscalacaoVazia({ equipe, status }: { equipe: string; status: string }) {
  if (status === 'cancelado') {
    return (
      <Vazio titulo="Partida cancelada">
        Não houve jogo, então não houve escalação.
      </Vazio>
    );
  }
  if (status === 'wo') {
    return (
      <Vazio titulo="Decidida por W.O.">
        A partida não foi disputada em campo e não teve escalação.
      </Vazio>
    );
  }
  // O nome da equipe vem em posição de sujeito, sem artigo antes: "do
  // {equipe}" sai errado metade das vezes — "do União FC" e "do
  // Associação Atlética" não levam o mesmo artigo, e o nome é texto
  // livre do organizador.
  if (status === 'ao_vivo' || status === 'encerrado') {
    return (
      <Vazio titulo="Escalação não lançada">
        {equipe} não teve escalação registrada na súmula desta partida. Os
        gols e cartões da cronologia continuam valendo — a escalação é um
        lançamento à parte.
      </Vazio>
    );
  }
  return (
    <Vazio titulo="Escalação ainda não publicada">
      {equipe} costuma lançar os titulares no início da partida.
    </Vazio>
  );
}

function formataData(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
