import { ListaOuTabela, type ColunaDaLista } from './ListaOuTabela';
import { Vazio } from './Vazio';
import type { Classificacao, LinhaClassificacao } from '@/lib/api';

/**
 * A classificação do portal, em UM lugar (fase 2 da auditoria).
 *
 * Existiam duas: a da página de abas (`/{slug}?aba=classificacao`) e a da
 * página da categoria (`/{slug}/{categoriaId}`, onde o "voltar" do jogo
 * cai). As duas montavam a mesma tabela com código próprio, e já tinham
 * divergido no pior ponto possível: a das abas **ignorava a configuração
 * da categoria** e desenhava dez colunas fixas.
 *
 * Consequência, antes desta fase: liga que escondia "gols contra" via
 * dela aparecendo no portal, e liga que habilitava cartões, aproveitamento
 * ou coluna extra não via nenhum deles. Pior ainda com a regra de que
 * **só desempata por coluna visível** — o portal exibia como critério de
 * ordenação uma coluna que a categoria tinha tirado da conta.
 */

/** Sigla da coluna, como no `COL_DEFS` do protótipo. */
const ROTULO: Record<string, string> = {
  pontos: 'P',
  jogos: 'J',
  vitorias: 'V',
  empates: 'E',
  derrotas: 'D',
  gols_pro: 'GP',
  gols_contra: 'GC',
  saldo_gols: 'SG',
  porcentagem: '%',
  cartao_amarelo: 'CA',
  cartao_vermelho: 'CV',
  cartao_azul: 'CAz',
  coluna_extra: 'EX',
};

/** O nome por extenso — dica do cabeçalho e texto da ordem da tabela. */
const TITULO: Record<string, string> = {
  pontos: 'Pontos',
  jogos: 'Jogos',
  vitorias: 'Vitórias',
  empates: 'Empates',
  derrotas: 'Derrotas',
  gols_pro: 'Gols pró',
  gols_contra: 'Gols contra',
  saldo_gols: 'Saldo de gols',
  porcentagem: 'Aproveitamento',
  cartao_amarelo: 'Cartões amarelos',
  cartao_vermelho: 'Cartões vermelhos',
  cartao_azul: 'Cartões azuis',
  coluna_extra: 'Coluna extra',
};

/** Mantém a ordem canônica da tabela, não a ordem que o banco devolveu. */
const ORDEM_DAS_COLUNAS = [
  'pontos',
  'jogos',
  'vitorias',
  'empates',
  'derrotas',
  'gols_pro',
  'gols_contra',
  'saldo_gols',
  'porcentagem',
  'coluna_extra',
  'cartao_amarelo',
  'cartao_vermelho',
  'cartao_azul',
];

/** A API entrega camelCase; a configuração fala em snake_case do enum. */
const CAMPO_DA_COLUNA: Record<string, keyof LinhaClassificacao> = {
  pontos: 'pontos',
  jogos: 'jogos',
  vitorias: 'vitorias',
  empates: 'empates',
  derrotas: 'derrotas',
  gols_pro: 'golsPro',
  gols_contra: 'golsContra',
  saldo_gols: 'saldoGols',
  porcentagem: 'porcentagem',
  cartao_amarelo: 'cartaoAmarelo',
  cartao_vermelho: 'cartaoVermelho',
  cartao_azul: 'cartaoAzul',
  coluna_extra: 'colunaExtra',
};

export function TabelaDeClassificacao({
  dados,
  tituloDoGrupo = (g) => (g ? `Grupo ${g}` : 'Classificação'),
}: {
  dados: Classificacao;
  tituloDoGrupo?: (grupo: string | null) => string;
}) {
  const colunas = ORDEM_DAS_COLUNAS.filter((c) =>
    dados.colunasVisiveis.includes(c),
  );

  const rotulo = (c: string) =>
    c === 'coluna_extra' ? dados.colunaExtraRotulo : (ROTULO[c] ?? c);

  const definicoes: ColunaDaLista<LinhaClassificacao>[] = [
    {
      chave: 'posicao',
      titulo: '#',
      papel: 'inicio',
      largura: 34,
      celula: (t) => `${t.posicao}º`,
    },
    {
      chave: 'equipe',
      titulo: 'Equipe',
      papel: 'principal',
      celula: (t) => (
        <span className="equipe-linha">
          {t.escudoUrl && (
            <img src={t.escudoUrl} alt="" className="escudo-linha" />
          )}
          <span className="nome-corta">{t.nome}</span>
        </span>
      ),
    },
    /*
     * As colunas vêm da configuração da categoria, então o papel é
     * decidido aqui: `pontos` é o número que decide a classificação e vai
     * para a ponta direita; o resto desce para a linha de apoio. Se o
     * organizador esconder os pontos — ele pode —, simplesmente não há
     * ponta direita, e tudo vira apoio.
     */
    ...colunas.map((c) => ({
      chave: c,
      titulo: rotulo(c),
      /*
       * Na linha de apoio o rótulo vem COLADO no número ("3V", "5SG"), e
       * é sempre a sigla — inclusive para a coluna extra, cujo nome é
       * escolhido pelo organizador e viraria "3Bônus de confronto". O
       * nome por extenso fica no cabeçalho da tabela, que tem largura.
       *
       * O aproveitamento depende disso para não sair errado: a sigla É o
       * "%", então a célula devolve "66,7" e o rótulo fecha o número. Pôr
       * o símbolo na célula daria "66,7%%".
       */
      rotuloCurto: ROTULO[c] ?? c,
      tituloLongo:
        c === 'coluna_extra' ? dados.colunaExtraRotulo : (TITULO[c] ?? c),
      papel: (c === 'pontos' ? 'fim' : 'apoio') as 'fim' | 'apoio',
      alinhamento: 'centro' as const,
      largura: 40,
      celula: (t: LinhaClassificacao) =>
        c === 'porcentagem'
          ? Number(t.porcentagem ?? 0).toFixed(1).replace('.', ',')
          : (t[CAMPO_DA_COLUNA[c]] ?? 0),
    })),
  ];

  return (
    <>
      {dados.grupos.map((g) => (
        <div className="cartao" key={g.grupo ?? 'unico'}>
          <h2>{tituloDoGrupo(g.grupo)}</h2>
          <ListaOuTabela
            linhas={g.times}
            chave={(t) => t.timeId}
            colunas={definicoes}
            vazio={
              <Vazio titulo="Nenhuma equipe inscrita nesta categoria">
                A classificação lista toda equipe inscrita, mesmo sem ter
                jogado — então esta tabela enche no momento da inscrição, não
                no do primeiro jogo.
              </Vazio>
            }
          />
        </div>
      ))}
      <OrdemDaTabela dados={dados} />
    </>
  );
}

/**
 * Por que a tabela está nesta ordem.
 *
 * O achado que motivou esta fase é que o SG sumia no celular — e o SG
 * importa porque é critério de desempate. Devolver o número sem dizer
 * que ele é o critério resolve metade: quem abre a classificação para
 * entender por que o 2º está à frente do 3º passa a ter o dado, mas
 * continua sem saber qual deles olhar.
 *
 * `criteriosDesempate` já vinha na resposta da API — com os critérios
 * **ativos**, isto é, filtrados pelas colunas visíveis — e o portal
 * descartava. É um critério por coluna, na ordem de precedência.
 *
 * `ASC` significa que menos é melhor (gols contra, cartões): sem essa
 * marca a lista diria que a equipe com mais cartões fica na frente.
 */
function OrdemDaTabela({ dados }: { dados: Classificacao }) {
  const criterios = dados.criteriosDesempate ?? [];
  if (criterios.length === 0) return null;

  return (
    <p className="legenda">
      <b>Ordem da tabela:</b>{' '}
      {criterios
        .map((c) => {
          const nome =
            c.criterio === 'coluna_extra'
              ? dados.colunaExtraRotulo
              : (TITULO[c.criterio] ?? c.criterio);
          return c.direcao === 'ASC' ? `${nome} (menor)` : nome;
        })
        .join(' → ')}
    </p>
  );
}
