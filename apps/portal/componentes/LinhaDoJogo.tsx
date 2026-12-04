import Link from 'next/link';
import type { JogoPublico } from '@/lib/api';

/**
 * A linha do jogo na tabela do portal (fase 4 da auditoria).
 *
 * **Era duas.** A página de abas tinha a sua, com escudo e com a linha de
 * data/hora/campo; `/{slug}/{categoriaId}` tinha uma cópia antiga, sem
 * nenhum dos dois — e essa página não é órfã, é onde cai o "voltar" do
 * detalhe do jogo. O mesmo tipo de divergência que a fase 2 encontrou na
 * classificação, no mesmo par de páginas: um ajuste feito num lugar não
 * chegava ao outro, e o leitor via duas tabelas diferentes da mesma
 * competição. Passaram a ser este componente.
 *
 * **O marcador empilhado abaixo de 360 px** é o segundo motivo. Em 320 px
 * o cartão tem 286 px para uma linha que pede 300: o nome do visitante
 * perdia os últimos caracteres. A troca é CSS (`globals.css`), não
 * JavaScript — o portal é SSR, uma resposta só serve as duas larguras.
 *
 * Divergência consciente em relação ao `Confronto` do painel: lá os gols
 * ficam na linha de cada equipe, porque no painel eles são dois números
 * separados no markup. Aqui o placar é UMA pílula ("2 × 1"), e separá-la
 * exigiria emitir a linha do jogo duas vezes no HTML — dobrar o DOM de
 * cada jogo de uma tabela de 50. A pílula fica à direita, centrada entre
 * os dois nomes empilhados; o mandante é a linha de cima, como é o lado
 * esquerdo acima de 360 px.
 */
export function LinhaDoJogo({
  jogo,
  slug,
  categoriaId,
}: {
  jogo: JogoPublico;
  slug: string;
  categoriaId: string;
}) {
  /**
   * Onde e quando, sempre visível na lista.
   *
   * O placar do meio já mostrava a hora enquanto o jogo não tinha
   * resultado, mas era só isso: encerrado o jogo, a hora sumia junto, e a
   * data e o campo nunca apareciam — quem abria a tabela para saber onde
   * jogar tinha de entrar jogo a jogo.
   *
   * Peça faltando é omitida em vez de virar travessão: uma linha cheia de
   * "—" não informa nada. Sem nada marcado, a linha diz isso com todas as
   * letras, que é a informação útil para quem espera a definição.
   */
  const quando = [
    jogo.data ? formata(jogo.data) : null,
    jogo.hora,
    jogo.campo?.nome,
  ].filter(Boolean);

  return (
    <Link href={`/${slug}/${categoriaId}/${jogo.id}`} className="jogo">
      <span className="lado">
        {jogo.mandante.nome}
        {jogo.mandante.escudoUrl && (
          <img src={jogo.mandante.escudoUrl} alt="" className="escudo" />
        )}
      </span>
      <span
        className={`placar ${jogo.placar ? '' : 'pendente'} ${
          jogo.status === 'ao_vivo' ? 'vivo' : ''
        }`}
      >
        {jogo.placar
          ? `${jogo.placar.mandante} × ${jogo.placar.visitante}`
          : (jogo.hora ?? '—')}
      </span>
      <span className="lado fora">
        {jogo.visitante.escudoUrl && (
          <img src={jogo.visitante.escudoUrl} alt="" className="escudo" />
        )}
        {jogo.visitante.nome}
      </span>
      <span className="quando">
        {quando.length > 0 ? quando.join(' · ') : 'Data e local a definir'}
      </span>
    </Link>
  );
}

function formata(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
