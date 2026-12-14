import { useState } from 'react';
import { EnvioDeImagem } from '../componentes/EnvioDeImagem';
import { MenuLateral, type SecaoDoMenu } from '../componentes/MenuLateral';
import { Ajuda } from './Ajuda';
import { Alerta, Botao, Cartao, classeAcao, classeEntrada, Selo } from '../componentes/ui';
import { api, type CompeticaoDoPainel, type JogoDaTabela, portalUrl } from '../lib/api';
import { STATUS, formataData } from '../lib/dominio';
import { Atletas } from './Atletas';
import { Configuracao } from './Configuracao';
import { Estatisticas } from './Estatisticas';
import { Estrutura } from './Estrutura';
import { AoVivo } from './AoVivo';
import { Categorias } from './Categorias';
import { Classificacao } from './Classificacao';
import { Suspensoes } from './Suspensoes';
import { Inscricoes } from './Inscricoes';
import { Equipes } from './Equipes';
import { Sumula } from './Sumula';
import { Tabela } from './Tabela';
import { SOMENTE_LEITURA, podeEscrever } from '../lib/permissoes';

type Aba =
  | 'visao'
  | 'categorias'
  | 'equipes'
  | 'atletas'
  | 'inscricoes'
  | 'tabela'
  | 'aovivo'
  | 'classificacao'
  | 'estatisticas'
  | 'suspensoes'
  | 'estrutura'
  | 'config' | 'ajuda';

/**
 * Seções do menu lateral, iguais às do protótipo (`NAV_COMP`, linha 797).
 *
 * O agrupamento é o que a fila de abas não dava: cadastro, operação e
 * estrutura são três momentos diferentes do trabalho, e misturá-los em
 * nove itens iguais obrigava a ler todos para achar um.
 */
const SECOES: SecaoDoMenu[] = [
  {
    titulo: 'Competição',
    itens: [
      { chave: 'visao', icone: '◎', rotulo: 'Visão geral' },
      { chave: 'categorias', icone: '🗂', rotulo: 'Categorias' },
      { chave: 'equipes', icone: '🛡', rotulo: 'Equipes' },
      { chave: 'atletas', icone: '🎽', rotulo: 'Atletas' },
      { chave: 'inscricoes', icone: '💳', rotulo: 'Inscrições' },
    ],
  },
  {
    titulo: 'Operação',
    itens: [
      { chave: 'tabela', icone: '📅', rotulo: 'Tabela de jogos', curto: 'Tabela' },
      { chave: 'aovivo', icone: '🔴', rotulo: 'Central ao vivo', curto: 'Ao vivo' },
      { chave: 'classificacao', icone: '📈', rotulo: 'Classificação' },
      { chave: 'estatisticas', icone: '🥇', rotulo: 'Estatísticas' },
      { chave: 'suspensoes', icone: '🚫', rotulo: 'Suspensões' },
    ],
  },
  {
    titulo: 'Estrutura',
    itens: [
      // 88 px é o único rótulo deste menu que não cabe nos 76 px de
      // rótulo do slot da barra do tablet (fase 5) — todos os outros
      // ficam abaixo de 76, "Tabela de jogos" e "Central ao vivo"
      // inclusive, que já tinham `curto` por causa do telefone
      { chave: 'estrutura', icone: '📍', rotulo: 'Campos e árbitros', curto: 'Campos' },
      { chave: 'config', icone: '⚙️', rotulo: 'Configurações' },
      { chave: 'ajuda', icone: '❓', rotulo: 'Ajuda' },
    ],
  },
];

/**
 * Eventos e Portão (RF035) **também** dentro da competição.
 *
 * São telas da conta, não da competição — mas a lateral global some
 * enquanto uma competição está aberta, e quem está trabalhando passa o
 * dia aí dentro. Sem estes dois itens, chegar ao portão exigia sair da
 * competição por "← Meus campeonatos" primeiro: um caminho que ninguém
 * adivinha, e que deixaria o mesário preso justamente no dia do evento.
 *
 * O prefixo `conta:` é o que diz ao `aoEscolher` que isto não é uma aba
 * da competição: sai para a tela da conta, como o "← Meus campeonatos".
 */
const SECAO_DA_CONTA: SecaoDoMenu = {
  titulo: 'Eventos e ingressos',
  itens: [
    { chave: 'conta:eventos', icone: '🎟', rotulo: 'Eventos' },
    { chave: 'conta:portao', icone: '🚪', rotulo: 'Portão' },
  ],
};

/** O menu da competição, mais o que o perfil alcança fora dela. */
function menuDaCompeticao(): SecaoDoMenu[] {
  const daConta = SECAO_DA_CONTA.itens.filter((i) =>
    i.chave === 'conta:eventos'
      ? podeEscrever('evento')
      : podeEscrever('portaria'),
  );
  return daConta.length
    ? [...SECOES, { ...SECAO_DA_CONTA, itens: daConta }]
    : SECOES;
}


export function Competicao({
  competicao,
  aoVoltar,
  aoMudar,
}: {
  competicao: CompeticaoDoPainel;
  /**
   * Sai da competição. Com `tela`, sai para uma tela global da conta —
   * é como a ajuda leva a Eventos, Portão ou Base de atletas a partir
   * daqui dentro. Sem isso o botão do tópico não fazia nada.
   */
  aoVoltar: (tela?: string) => void;
  aoMudar: () => void;
}) {
  const [status, setStatus] = useState(competicao.status);
  const [escolhido, setEscolhido] = useState(competicao.status);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>('visao');
  const [operando, setOperando] = useState<{
    jogo: JogoDaTabela;
    categoriaId: string;
  } | null>(null);
  const [dominio, setDominio] = useState(competicao.dominioPersonalizado ?? '');
  const [salvandoDominio, setSalvandoDominio] = useState(false);
  const [dominioSalvo, setDominioSalvo] = useState(false);
  const [erroDominio, setErroDominio] = useState<string | null>(null);
  const [erroLogo, setErroLogo] = useState<string | null>(null);
  const [regulamento, setRegulamento] = useState(competicao.regulamento ?? '');
  /**
   * O que está gravado, para o botão saber se há o que salvar.
   *
   * Não dá para comparar com a prop: `aoMudar()` recarrega a LISTA de
   * competições, e o objeto que chega aqui só é trocado ao reabrir a
   * tela — o botão continuaria aceso depois de salvar, convidando a
   * salvar de novo o mesmo texto.
   */
  const [gravado, setGravado] = useState(competicao.regulamento ?? '');
  const [salvandoRegulamento, setSalvandoRegulamento] = useState(false);
  const [regulamentoSalvo, setRegulamentoSalvo] = useState(false);
  const [erroRegulamento, setErroRegulamento] = useState<string | null>(null);

  const publico = status !== 'em_criacao';

  async function salvarStatus() {
    setErro(null);
    setSalvando(true);
    try {
      const r = await api.mudarStatus(competicao.id, escolhido);
      setStatus(r.status);
      aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao alterar o status.');
    } finally {
      setSalvando(false);
    }
  }

  async function salvarDominio() {
    setErroDominio(null);
    setDominioSalvo(false);
    setSalvandoDominio(true);
    try {
      const r = await api.definirDominio(competicao.id, dominio.trim() || null);
      // a API normaliza (tira porta, www. e maiúsculas): mostrar o que foi
      // de fato gravado evita o organizador achar que salvou outra coisa
      setDominio(r.dominioPersonalizado ?? '');
      setDominioSalvo(true);
      aoMudar();
    } catch (e) {
      setErroDominio(
        e instanceof Error ? e.message : 'Falha ao salvar o domínio.',
      );
    } finally {
      setSalvandoDominio(false);
    }
  }

  async function salvarRegulamento() {
    setErroRegulamento(null);
    setRegulamentoSalvo(false);
    setSalvandoRegulamento(true);
    try {
      const r = await api.definirRegulamento(
        competicao.id,
        regulamento.trim() || null,
      );
      // a API devolve o que de fato gravou (texto em branco vira nulo):
      // mostrar isso evita o organizador achar que salvou espaços
      setRegulamento(r.regulamento ?? '');
      setGravado(r.regulamento ?? '');
      setRegulamentoSalvo(true);
      aoMudar();
    } catch (e) {
      setErroRegulamento(
        e instanceof Error ? e.message : 'Falha ao salvar o regulamento.',
      );
    } finally {
      setSalvandoRegulamento(false);
    }
  }

  async function salvarLogo(caminho: string | null) {
    setErroLogo(null);
    try {
      await api.definirImagens(competicao.id, { logoUrl: caminho });
      aoMudar();
    } catch (e) {
      setErroLogo(e instanceof Error ? e.message : 'Falha ao salvar o logo.');
    }
  }

  // a súmula ocupa a tela inteira — o operador precisa de foco
  if (operando) {
    return (
      <Sumula
        jogo={operando.jogo}
        categoriaId={operando.categoriaId}
        aoVoltar={() => setOperando(null)}
      />
    );
  }

  return (
    <div className="flex flex-col lg:flex-row">
      <MenuLateral
        secoes={menuDaCompeticao()}
        atual={aba}
        /* O dia de jogo: abrir a competição, ver os confrontos, operar a
           partida, conferir a tabela. O resto fica em "Mais". */
        destaques={['visao', 'tabela', 'aovivo', 'classificacao']}
        aoEscolher={(chave) => {
          // `conta:` sai da competição; o resto é aba daqui de dentro
          if (chave.startsWith('conta:')) aoVoltar(chave.slice(6));
          else setAba(chave as Aba);
        }}
        topo={
          <>
            <button
              /* sem a seta, o evento de clique entraria como `tela` */
              onClick={() => aoVoltar()}
              className={`${classeAcao} text-xs text-slate-500 hover:text-slate-800`}
            >
              ← Meus campeonatos
            </button>
            <p className="text-[10px] uppercase tracking-wider text-slate-400 mt-2">
              Competição ativa
            </p>
            <span className="flex items-center gap-2">
              {competicao.logoUrl && (
                <img
                  src={competicao.logoUrl}
                  alt=""
                  className="w-8 h-8 object-contain shrink-0"
                />
              )}
              <span className="font-bold leading-tight">{competicao.nome}</span>
            </span>
            <p className="text-xs text-slate-500 mt-0.5">
              {competicao.cidade} / {competicao.estado}
            </p>
          </>
        }
      />

      {/* `pb-24` dá lugar à barra inferior fixa do celular */}
      {/* alvo do "pular para o conteúdo" do `App` — ver lá o porquê do
          `tabIndex={-1}`. Só um `<main>` existe por vez. */}
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex-1 min-w-0 p-5 lg:p-6 pb-24 lg:pb-6 max-w-6xl outline-none"
      >
        <header className="flex flex-wrap items-end gap-3 mb-5">
          <div className="flex-1 min-w-60">
            <h1 className="text-xl font-bold">
              {SECOES.flatMap((s) => s.itens).find((i) => i.chave === aba)
                ?.rotulo ?? competicao.nome}
            </h1>
            {/* período e estado do portal são contexto da COMPETIÇÃO. Na
                ajuda viravam ruído: "Ajuda · 15/08 → 22/08 · o portal só
                abre depois de publicar" não responde a pergunta nenhuma. */}
            {aba !== 'ajuda' && (
              <p className="text-sm text-slate-500">
                {formataData(competicao.dataInicio)} →{' '}
                {formataData(competicao.dataFim)}
              </p>
            )}
            {aba === 'ajuda' && (
              <p className="text-sm text-slate-500">
                Manual do sistema — busque pela sua dúvida
              </p>
            )}
          </div>
          {aba === 'ajuda' ? null : publico ? (
            <a
              href={`${portalUrl()}/${competicao.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg text-sm font-medium bg-white border border-slate-300 hover:bg-slate-50"
            >
              🌐 Ver portal
            </a>
          ) : (
            <span className="text-xs text-slate-500 max-w-56">
              O portal só abre depois de publicar.
            </span>
          )}
        </header>

        {/* os números ficam só na visão geral: repeti-los em toda tela
            empurraria o conteúdo real para baixo da dobra */}
        {aba === 'visao' && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            <Numero rotulo="Categorias" valor={competicao.categorias.length} />
            <Numero rotulo="Equipes" valor={competicao.totais.equipes} />
            <Numero rotulo="Atletas" valor={competicao.totais.atletas} />
            <Numero rotulo="Jogos" valor={competicao.totais.jogos} />
          </div>
        )}

        {aba === 'categorias' && (
          <Categorias competicao={competicao} aoMudar={aoMudar} />
        )}
        {aba === 'aovivo' && (
          <AoVivo
            competicao={competicao}
            aoOperar={(jogo, categoriaId) => setOperando({ jogo, categoriaId })}
          />
        )}
        {aba === 'ajuda' && (
          <Ajuda
            // dentro de uma competição a ajuda alcança as seções direto:
            // é aqui que a maioria dos tópicos aponta
            temCompeticaoAberta
            aoNavegar={(d) => {
              if (d.secao) setAba(d.secao as Aba);
              else if (d.tela === 'painel' || d.tela === 'competicao') aoVoltar();
              else aoVoltar(d.tela);
            }}
          />
        )}

        {aba === 'equipes' && <Equipes competicao={competicao} />}
        {aba === 'atletas' && <Atletas competicao={competicao} />}
        {aba === 'estrutura' && <Estrutura competicao={competicao} />}
        {aba === 'estatisticas' && <Estatisticas competicao={competicao} />}
        {aba === 'classificacao' && <Classificacao competicao={competicao} />}
        {aba === 'suspensoes' && <Suspensoes competicao={competicao} />}
        {aba === 'inscricoes' && <Inscricoes competicao={competicao} />}
        {aba === 'config' && <Configuracao competicao={competicao} />}
        {aba === 'tabela' && (
          <Tabela
            competicao={competicao}
            aoOperar={(jogo, categoriaId) => setOperando({ jogo, categoriaId })}
          />
        )}

        <div
          className="grid md:grid-cols-[1fr_340px] gap-5"
          hidden={aba !== 'visao'}
        >
          <Cartao
            titulo="Categorias"
            sub="Cada categoria tem sua própria tabela, classificação e configuração"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase text-slate-500 border-b border-slate-200">
                  <th className="text-left px-5 py-2">Categoria</th>
                  <th className="px-5 py-2">Endereço público</th>
                </tr>
              </thead>
              <tbody>
                {competicao.categorias.map((k) => (
                  <tr
                    key={k.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="px-5 py-3 font-medium">{k.nome}</td>
                    <td className="px-5 py-3 text-center">
                      {publico ? (
                        <a
                          className="inline-flex items-center min-h-11 text-marca hover:underline"
                          href={`${portalUrl()}/${competicao.slug}/${k.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          abrir ↗
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </Cartao>

          <Cartao titulo="Status" sub="RF025 — publicação controlada">
            <div className="p-5">
              <div className="mb-3">
                <Selo status={status} />
              </div>

              {erro && (
                <div className="mb-3">
                  <Alerta tom="erro">{erro}</Alerta>
                </div>
              )}

              <div className="space-y-2">
                {Object.entries(STATUS).map(([chave, s]) => (
                  <label
                    key={chave}
                    className={`flex gap-3 items-start p-3 border rounded-xl cursor-pointer ${
                      escolhido === chave
                        ? 'border-marca bg-green-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="status"
                      className="mt-1"
                      checked={escolhido === chave}
                      onChange={() => setEscolhido(chave)}
                    />
                    <span>
                      <span className="block text-sm font-medium">
                        {s.rotulo}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {s.descricao}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              {/* publicar é decisão do responsável ou do gestor: muda o
                  que o público inteiro enxerga */}
              <Botao
                onClick={salvarStatus}
                disabled={
                  salvando || escolhido === status || !podeEscrever('competicao')
                }
                className="w-full mt-4"
              >
                {salvando ? 'Salvando…' : 'Salvar status'}
              </Botao>
              {!podeEscrever('competicao') && (
                <p className="text-xs text-slate-500 mt-2">{SOMENTE_LEITURA}</p>
              )}
            </div>
          </Cartao>

          <Cartao titulo="Logo" sub="Aparece no portal e na súmula">
            <div className="p-5">
              {erroLogo && (
                <div className="mb-3">
                  <Alerta tom="erro">{erroLogo}</Alerta>
                </div>
              )}
              {/* grava na hora: um botão "salvar" a mais para um campo só
                seria cerimônia sem ganho */}
              <EnvioDeImagem
                valor={competicao.logoUrl}
                aoMudar={(c) => void salvarLogo(c)}
                rotulo="Logo da competição"
              />
            </div>
          </Cartao>

          <Cartao titulo="Domínio próprio" sub="RF002 — white-label por CNAME">
            {/* um form por BLOCO de ação, não por tela: esta é uma das
                três seções independentes da Visão geral, e o Enter aqui
                não pode salvar o status nem o regulamento. Os outros dois
                blocos não viraram form porque não têm campo de texto —
                rádio não dispara envio implícito, e Enter dentro de
                `<textarea>` é quebra de linha. */}
            <form
              className="p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!salvandoDominio) void salvarDominio();
              }}
            >
              <p className="text-xs text-slate-500 mb-3">
                Aponte um <b>CNAME</b> do seu domínio para o portal e a
                competição passa a responder no endereço da sua federação, sem{' '}
                <code>/{competicao.slug}</code> na URL.
              </p>

              {erroDominio && (
                <div className="mb-3">
                  <Alerta tom="erro">{erroDominio}</Alerta>
                </div>
              )}
              {dominioSalvo && (
                <div className="mb-3">
                  <Alerta tom="info">
                    {dominio
                      ? `Portal respondendo em ${dominio}.`
                      : 'Domínio removido — vale só o endereço da plataforma.'}
                  </Alerta>
                </div>
              )}

              <input
                className={classeEntrada}
                value={dominio}
                onChange={(e) => {
                  setDominio(e.target.value);
                  setDominioSalvo(false);
                }}
                placeholder="copa.suafederacao.com.br"
                autoComplete="off"
                spellCheck={false}
              />

              <Botao
                type="submit"
                disabled={salvandoDominio}
                variante="neutro"
                className="w-full mt-3"
              >
                {salvandoDominio ? 'Salvando…' : 'Salvar domínio'}
              </Botao>

              {/* o domínio só resolve depois de publicar: a API aplica ao CNAME
                a mesma regra de visibilidade do slug */}
              {status === 'em_criacao' && dominio && (
                <p className="text-xs text-amber-700 mt-3">
                  Enquanto a competição estiver <b>em criação</b>, o domínio não
                  abre o portal.
                </p>
              )}
            </form>
          </Cartao>

          {/* Ocupa a largura inteira: regulamento é texto corrido, e numa
              coluna de 340 px cada artigo viraria seis linhas. Fica por
              último porque é o que menos se consulta no dia a dia — mas
              existe, que é o que faltava: o wizard perguntava na criação
              e não havia por onde corrigir depois. */}
          <Cartao
            titulo="Regulamento"
            sub="Aparece no portal público, na aba Tabela de jogos"
            className="lg:col-span-2"
          >
            <div className="p-5">
              {erroRegulamento && (
                <div className="mb-3">
                  <Alerta tom="erro">{erroRegulamento}</Alerta>
                </div>
              )}
              {regulamentoSalvo && (
                <div className="mb-3">
                  <Alerta tom="info">
                    {regulamento
                      ? 'Regulamento salvo — já vale no portal.'
                      : 'Regulamento removido; a seção some do portal.'}
                  </Alerta>
                </div>
              )}

              <textarea
                className={`${classeEntrada} min-h-56 font-normal`}
                value={regulamento}
                onChange={(e) => {
                  setRegulamento(e.target.value);
                  setRegulamentoSalvo(false);
                }}
                disabled={!podeEscrever('competicao')}
                placeholder="Cole aqui o regulamento da competição…"
                spellCheck
              />

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-3">
                <Botao
                  onClick={salvarRegulamento}
                  disabled={
                    salvandoRegulamento ||
                    regulamento.trim() === gravado ||
                    !podeEscrever('competicao')
                  }
                  variante="neutro"
                >
                  {salvandoRegulamento ? 'Salvando…' : 'Salvar regulamento'}
                </Botao>
                <p className="text-xs text-slate-500">
                  {podeEscrever('competicao')
                    ? 'As quebras de linha são preservadas no portal.'
                    : SOMENTE_LEITURA}
                </p>
              </div>
            </div>
          </Cartao>
        </div>
      </main>
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className="text-3xl font-bold mt-1">{valor}</p>
    </div>
  );
}
