import { useCallback, useEffect, useState } from 'react';
import { Alerta, Cartao, classeEntrada } from '../componentes/ui';
import { api, type CompeticaoDoPainel, type SituacaoDisciplinar } from '../lib/api';
import { Esqueleto } from '../componentes/Esqueleto';
import { Vazio } from '../componentes/Vazio';
import {
  ListaOuTabela,
  type ColunaDaLista,
} from '../componentes/ListaOuTabela';

/**
 * Situação disciplinar (`VIEWS.suspensoes` do protótipo, RF032).
 *
 * O endpoint existia desde a migration 14 e nenhuma tela o consumia — o
 * organizador só descobria a suspensão quando a escalação era recusada.
 *
 * A tela responde duas perguntas, nesta ordem de urgência:
 * **quem não pode jogar** e **quem está pendurado**. O resto do elenco
 * disciplinado não precisa aparecer.
 */

export function Suspensoes({ competicao }: { competicao: CompeticaoDoPainel }) {
  const [categoriaId, setCategoriaId] = useState(competicao.categorias[0]?.id ?? '');
  const [dados, setDados] = useState<SituacaoDisciplinar | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!categoriaId) return;
    setErro(null);
    setDados(null);
    try {
      setDados(await api.disciplina(categoriaId));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao carregar.');
    }
  }, [categoriaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!competicao.categorias.length) {
    return (
      <Cartao titulo="Suspensões">
        <p className="p-8 text-center text-sm text-slate-500">
          Crie uma categoria primeiro.
        </p>
      </Cartao>
    );
  }

  const suspensos = dados?.atletas.filter((a) => a.suspenso) ?? [];
  const pendurados = dados?.atletas.filter((a) => !a.suspenso && a.pendurado) ?? [];
  const demais = dados?.atletas.filter((a) => !a.suspenso && !a.pendurado) ?? [];

  return (
    <div className="space-y-4">
      <Cartao>
        <div className="p-4 flex flex-wrap gap-3 items-center">
          <label className="text-sm font-medium">Categoria:</label>
          <select
            className={`${classeEntrada} max-w-64`}
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
          >
            {competicao.categorias.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nome}
              </option>
            ))}
          </select>
          <span className="flex-1" />
          {dados?.regra && (
            <span className="text-xs text-slate-500">
              {dados.regra.ativa
                ? `${dados.regra.numAmarelos} amarelos = ${dados.regra.jogosPorAmarelo} jogo(s) · vermelho = ${dados.regra.jogosPorVermelho}`
                : 'Suspensão automática desligada nesta categoria'}
            </span>
          )}
        </div>
      </Cartao>

      {erro && <Alerta tom="erro">{erro}</Alerta>}
      {!dados && !erro && (
        <Esqueleto linhas={4} />
      )}

      {dados && dados.atletas.length === 0 && (
        <Cartao>
          <Vazio titulo="Nenhum cartão registrado nesta categoria">
            Os cartões entram pela súmula das partidas. A suspensão automática
            só começa a contar depois que o primeiro for lançado.
          </Vazio>
        </Cartao>
      )}

      {suspensos.length > 0 && (
        <Cartao
          titulo="⛔ Não podem jogar"
          sub="Suspensão em vigor — a escalação é recusada pelo sistema"
        >
          <Tabela atletas={suspensos} destaque="vermelho" />
        </Cartao>
      )}

      {pendurados.length > 0 && (
        <Cartao
          titulo="⚠️ Pendurados"
          sub="A um cartão de cumprir suspensão"
        >
          <Tabela atletas={pendurados} destaque="amarelo" />
        </Cartao>
      )}

      {demais.length > 0 && (
        <Cartao titulo="Demais atletas com cartão" sub="Sem risco imediato">
          <Tabela atletas={demais} />
        </Cartao>
      )}
    </div>
  );
}

/**
 * A situação disciplinar: tabela no computador, lista no celular.
 *
 * É a tabela do painel que mais pede isso depois da classificação —
 * seis colunas, cinco delas número, lida no celular à beira do campo
 * minutos antes de escalar. "Quantos amarelos faltam?" exige ver o
 * nome e o ciclo ao mesmo tempo, e rolar de lado perde um dos dois.
 */
function Tabela({
  atletas,
  destaque,
}: {
  atletas: SituacaoDisciplinar['atletas'];
  destaque?: 'vermelho' | 'amarelo';
}) {
  const cor =
    destaque === 'vermelho'
      ? 'text-red-700'
      : destaque === 'amarelo'
        ? 'text-amber-700'
        : '';

  type Linha = SituacaoDisciplinar['atletas'][number];

  const colunas: ColunaDaLista<Linha>[] = [
    {
      chave: 'nome',
      titulo: 'Atleta',
      papel: 'principal',
      celula: (a) => a.nome,
    },
    {
      // sem rótulo: o nome da equipe se explica sozinho ao lado do atleta
      chave: 'equipe',
      titulo: 'Equipe',
      rotuloCurto: '',
      papel: 'apoio',
      celula: (a) => a.timeNome,
    },
    {
      chave: 'amarelos',
      titulo: 'CA',
      titulolongo: 'Cartões amarelos',
      papel: 'apoio',
      alinhamento: 'centro',
      largura: 'w-14',
      celula: (a) => a.amarelos,
    },
    {
      chave: 'vermelhos',
      titulo: 'CV',
      titulolongo: 'Cartões vermelhos',
      papel: 'apoio',
      alinhamento: 'centro',
      largura: 'w-14',
      celula: (a) => a.vermelhos,
    },
    {
      chave: 'ciclo',
      titulo: 'Ciclo',
      titulolongo: 'Ciclo de amarelos',
      papel: 'apoio',
      alinhamento: 'centro',
      largura: 'w-24',
      // quantos amarelos faltam para fechar o ciclo: é o número que o
      // técnico pergunta antes de escalar
      celula: (a) => (a.numAmarelos ? `${a.ciclo} / ${a.numAmarelos}` : '—'),
    },
    {
      // o que decide: pode jogar ou não. Vai à ponta direita, e o
      // `text-sm` desfaz o `text-lg` que o componente dá ao número do
      // fim — aqui a ponta é frase, não placar
      chave: 'situacao',
      titulo: 'Situação',
      papel: 'fim',
      alinhamento: 'direita',
      largura: 'w-32',
      celula: (a) => (
        <span className={`text-sm font-medium ${cor}`}>
          {a.suspenso
            ? `${a.jogosACumprir} jogo(s)`
            : a.pendurado
              ? 'Pendurado'
              : '—'}
        </span>
      ),
    },
  ];

  return (
    <ListaOuTabela
      colunas={colunas}
      linhas={atletas}
      chave={(a) => a.atletaId}
    />
  );
}
