import { useEffect, useState } from 'react';
import { Alerta, Botao, Cartao, Selo } from '../componentes/ui';
import { api, type CompeticaoDoPainel } from '../lib/api';
import { STATUS, formataData, iniciais } from '../lib/dominio';
import { podeEscrever } from '../lib/permissoes';
import { Esqueleto } from '../componentes/Esqueleto';
import { Vazio } from '../componentes/Vazio';

interface Props {
  aoCriar: () => void;
  aoAbrir: (c: CompeticaoDoPainel) => void;
  recarregarEm?: number;
}

export function Painel({ aoCriar, aoAbrir, recarregarEm }: Props) {
  const [lista, setLista] = useState<CompeticaoDoPainel[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    api
      .competicoes()
      .then((d) => ativo && setLista(d))
      .catch((e) => ativo && setErro(e.message));
    return () => {
      ativo = false;
    };
  }, [recarregarEm]);

  const totais = (lista ?? []).reduce(
    (acc, c) => ({
      equipes: acc.equipes + c.totais.equipes,
      atletas: acc.atletas + c.totais.atletas,
      jogos: acc.jogos + c.totais.jogos,
    }),
    { equipes: 0, atletas: 0, jogos: 0 },
  );

  return (
    <div className="max-w-5xl mx-auto p-6">
      <header className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mb-6">
        <div className="flex-1">
          <h1 className="text-xl font-bold">Painel do Organizador</h1>
          <p className="text-sm text-slate-500">Visão consolidada da sua conta</p>
        </div>
        {/* mesário e secretaria não criam competição: o botão sumiria
            em 403 de qualquer jeito, e oferecer o que não se pode é pior
            que não oferecer */}
        {podeEscrever('competicao') && (
          <Botao onClick={aoCriar}>+ Criar novo campeonato</Botao>
        )}
      </header>

      {erro && <Alerta tom="erro">{erro}</Alerta>}

      {/* os quatro cartões de número: a 768 px eles cabiam em quatro
          colunas de 166 px e estavam em duas de 352 — um dígito num cartão
          de 352 px. O degrau é `md:` porque a área de conteúdo do tablet em
          retrato (720 px) é a mesma do computador a 1024 px (753 px): a
          lateral de 240 px consome ali o que o tablet perde de janela. */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Estatistica rotulo="Campeonatos" valor={lista?.length} nota="total" icone="🏆" />
        <Estatistica
          rotulo="Equipes"
          valor={lista && totais.equipes}
          nota="em todas as competições"
          icone="🛡"
        />
        <Estatistica
          rotulo="Atletas"
          valor={lista && totais.atletas}
          nota="inscritos"
          icone="👥"
        />
        <Estatistica
          rotulo="Jogos"
          valor={lista && totais.jogos}
          nota="gerados na plataforma"
          icone="⚽"
        />
      </div>

      <Cartao
        titulo="Meus campeonatos"
        sub={
          lista
            ? `${lista.length} competição(ões) vinculada(s) à conta`
            : 'carregando…'
        }
      >
        {lista === null ? (
          <Esqueleto formato="cartoes" linhas={3} />
        ) : lista.length === 0 ? (
          <Vazio
            titulo="Nenhum campeonato ainda"
            icone="🏆"
            acao={
              podeEscrever('competicao') ? (
                <Botao onClick={aoCriar}>+ Criar campeonato</Botao>
              ) : undefined
            }
          >
            Crie o primeiro para começar a montar as categorias.
          </Vazio>
        ) : (
          /* FICA SEM `md:`, de propósito. A fase 5 desceu para 768 px todas
             as grades cujas células são NÚMERO; esta não é: cada cartão traz
             nome da competição (texto livre do organizador), cidade e selo de
             status. A 768 px duas colunas dão 331 px por cartão e três dariam
             220 — aqui mais largura lê melhor que mais colunas, pelo mesmo
             motivo que a fase 4 não adotou `ListaOuTabela` em tabela com
             botão por linha. */
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
            {lista.map((c) => (
              <button
                key={c.id}
                onClick={() => aoAbrir(c)}
                className="text-left border border-slate-200 rounded-xl overflow-hidden hover:border-marca hover:shadow-sm transition"
              >
                <div
                  className="h-16 flex items-end p-3"
                  style={{
                    background: `linear-gradient(120deg, ${c.cor}, ${c.cor}cc)`,
                  }}
                >
                  {/* a logo entra no lugar das iniciais: elas eram o
                      substituto de quem não tinha imagem, não o padrão */}
                  {c.logoUrl ? (
                    <img
                      src={c.logoUrl}
                      alt=""
                      className="bg-white rounded-lg w-10 h-10 object-contain p-1 shadow"
                    />
                  ) : (
                    <span className="bg-white text-sm font-bold rounded-lg w-10 h-10 grid place-items-center shadow">
                      {iniciais(c.nome)}
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <p className="font-semibold text-sm">{c.nome}</p>
                  <p className="text-xs text-slate-500">
                    {c.cidade} · {c.estado} · {formataData(c.dataInicio)}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {c.categorias.length} categoria(s)
                    </span>
                    <Selo status={c.status} />
                  </div>
                  <dl className="flex gap-4 mt-3 text-xs text-slate-500">
                    <div>
                      <dt className="sr-only">Equipes</dt>
                      <dd className="font-bold text-slate-800 text-sm">
                        {c.totais.equipes}
                      </dd>
                      equipes
                    </div>
                    <div>
                      <dt className="sr-only">Atletas</dt>
                      <dd className="font-bold text-slate-800 text-sm">
                        {c.totais.atletas}
                      </dd>
                      atletas
                    </div>
                    <div>
                      <dt className="sr-only">Jogos</dt>
                      <dd className="font-bold text-slate-800 text-sm">
                        {c.totais.jogos}
                      </dd>
                      jogos
                    </div>
                  </dl>
                </div>
              </button>
            ))}
          </div>
        )}
      </Cartao>

      <p className="text-xs text-slate-500 mt-4">
        Competições <b>{STATUS.em_criacao.rotulo.toLowerCase()}</b> aparecem aqui
        mas continuam invisíveis no portal público.
      </p>
    </div>
  );
}

function Estatistica({
  rotulo,
  valor,
  nota,
  icone,
}: {
  rotulo: string;
  valor: number | null | undefined;
  nota: string;
  icone: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4">
      {/* em 320 px os cartões são dois por linha, com ~103 px de miolo:
          "CAMPEONATOS" em 12 px com `tracking-wide` passava da borda e o
          emoji saía por cima. Encolher o rótulo, tirar o espaçamento entre
          letras e apertar o respiro do cartão devolvem os 6 px que
          faltavam. Truncar não servia: "CAMPEONATO…" não é rótulo, é
          adivinhação — e a palavra é uma só, então também não quebra. */}
      <div className="flex items-start justify-between gap-1">
        <span className="text-[10px] sm:text-xs uppercase sm:tracking-wide text-slate-500">
          {rotulo}
        </span>
        <span aria-hidden className="shrink-0">
          {icone}
        </span>
      </div>
      <p className="text-3xl font-bold mt-1">{valor ?? '—'}</p>
      <p className="text-xs text-slate-500">{nota}</p>
    </div>
  );
}
