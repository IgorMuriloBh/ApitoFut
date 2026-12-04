import type { Metadata } from 'next';
import Link from 'next/link';
import { TabelaDeClassificacao } from '@/componentes/Classificacao';
import { LinhaDoJogo } from '@/componentes/LinhaDoJogo';
import { Vazio } from '@/componentes/Vazio';
import { api } from '@/lib/api';
import { variaveisDaCor } from '@/lib/cor';

interface Props {
  params: Promise<{ slug: string; categoriaId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, categoriaId } = await params;
  const c = await api.classificacao(slug, categoriaId);
  return {
    title: `${c.categoria.nome} — ${c.competicao.nome}`,
    description: `Classificação e tabela de jogos da categoria ${c.categoria.nome}.`,
  };
}

export default async function PaginaCategoria({ params }: Props) {
  const { slug, categoriaId } = await params;
  const [comp, classificacao, tabela] = await Promise.all([
    api.competicao(slug),
    api.classificacao(slug, categoriaId),
    api.jogos(slug, categoriaId),
  ]);

  return (
    <main style={variaveisDaCor(comp.corPrimaria)}>
      <header className="faixa">
        <div className="miolo">
          {/* mesmo link de 15 px que a fase 1 corrigiu na página do jogo.
              Esta página não foi medida naquela rodada e ficou com a
              versão antiga — é o único jeito de sair daqui. */}
          <Link href={`/${slug}`} className="voltar">
            ← {comp.nome}
          </Link>
          <h1 style={{ fontSize: 24, marginTop: 4 }}>{classificacao.categoria.nome}</h1>
        </div>
      </header>

      <div className="miolo">
        {/* a mesma tabela da página de abas, do mesmo componente: antes
            eram duas montagens com código próprio, e a outra já havia
            divergido ao fixar dez colunas e ignorar a configuração */}
        <TabelaDeClassificacao
          dados={classificacao}
          tituloDoGrupo={(g) =>
            g ? `Classificação — Grupo ${g}` : 'Classificação'
          }
        />

        {tabela.faseGrupos.map((g) => (
          <div className="cartao" key={g.grupo ?? 'unico'}>
            <h2>{g.grupo ? `Jogos — Grupo ${g.grupo}` : 'Jogos'}</h2>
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

        {tabela.totalJogos === 0 && (
          <div className="cartao">
            <Vazio titulo="Tabela ainda não gerada">
              O organizador ainda não sorteou os jogos desta categoria. A
              classificação acima já lista as equipes inscritas, todas com
              zero.
            </Vazio>
          </div>
        )}

        {tabela.mataMata.length > 0 && (
          <div className="cartao">
            <h2>Fase eliminatória</h2>
            {tabela.mataMata.map((f) => (
              <div key={f.chave}>
                <div className="rodada">{f.nome}</div>
                {f.jogos.map((j) => (
                  <LinhaDoJogo key={j.id} jogo={j} slug={slug} categoriaId={categoriaId} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
