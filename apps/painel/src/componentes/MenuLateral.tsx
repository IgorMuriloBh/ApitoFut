import { useEffect, useState, type ReactNode } from 'react';

/**
 * Menu lateral da competição — o `renderSidebar` do protótipo (linha 816).
 *
 * POR QUE TROCAR AS ABAS DE TOPO POR ISTO. A fila de abas funcionava com
 * quatro itens; com onze ela transborda e some no scroll horizontal, e
 * perde o que a lateral dá de graça: **agrupamento**. "Equipes" e
 * "Atletas" são cadastro; "Tabela" e "Súmulas" são operação; "Campos" e
 * "Configurações" são estrutura. Numa fila reta esses três blocos viram
 * onze itens iguais, e o organizador tem que ler todos para achar um.
 *
 * As seções são exatamente as do protótipo — `NAV_COMP`, linha 797.
 *
 * ── DUAS FORMAS, A MESMA NAVEGAÇÃO (fase 2 da auditoria) ─────────────
 * No computador, a lateral de sempre.
 *
 * No celular ela era uma grade no topo — todo item visível, mas 420 px
 * de parede **antes** do conteúdo, em toda navegação, o que empurrava o
 * primeiro botão de ação para 531 px de rolagem. Quebrar linha resolveu
 * o problema de esconder item e criou o de enterrar a tela.
 *
 * Agora o celular ganha uma **barra inferior fixa** com os destinos do
 * dia a dia e um "Mais" que abre o menu inteiro numa folha. O conteúdo
 * começa em 0 px, nenhum destino sumiu, e a barra fica onde o polegar
 * alcança sem reposicionar a mão.
 */

export interface ItemDoMenu {
  chave: string;
  icone: string;
  rotulo: string;
  /**
   * Rótulo para a barra inferior, onde cada slot tem ~75 px.
   * "Meus campeonatos" não cabe e vira "Meus camp…", que não ajuda
   * ninguém; "Campeonatos" cabe e diz a mesma coisa.
   */
  curto?: string;
  /** Contador ao lado do rótulo: pendências que pedem ação. */
  aviso?: number;
}

export interface SecaoDoMenu {
  titulo: string;
  itens: ItemDoMenu[];
}

export function MenuLateral({
  secoes,
  atual,
  aoEscolher,
  topo,
  destaques,
}: {
  secoes: SecaoDoMenu[];
  atual: string;
  aoEscolher: (chave: string) => void;
  /** Cabeçalho do menu — no painel, a competição ativa. */
  topo?: ReactNode;
  /**
   * Até quatro destinos que ficam na barra inferior do celular.
   *
   * É uma declaração do produto, não um palpite do componente: quem
   * monta o menu sabe o que se usa em dia de jogo. Sem isso, a barra
   * cai nos quatro primeiros da lista, que é a ordem que o próprio
   * menu já declara.
   */
  destaques?: string[];
}) {
  const [folhaAberta, setFolhaAberta] = useState(false);

  const todos = secoes.flatMap((s) => s.itens);
  const naBarra = (destaques ?? [])
    .map((c) => todos.find((i) => i.chave === c))
    .filter((i): i is ItemDoMenu => Boolean(i))
    .slice(0, 4);
  const barra = naBarra.length ? naBarra : todos.slice(0, 4);

  // o destino atual pode não estar na barra; aí "Mais" é que fica aceso
  const atualNaBarra = barra.some((i) => i.chave === atual);

  // Esc fecha a folha, como qualquer caixa de diálogo
  useEffect(() => {
    if (!folhaAberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFolhaAberta(false);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [folhaAberta]);

  // a folha some sozinha ao trocar de tela: sem isto ela ficaria aberta
  // sobre o destino recém-escolhido
  useEffect(() => setFolhaAberta(false), [atual]);

  const escolher = (chave: string) => {
    setFolhaAberta(false);
    aoEscolher(chave);
  };

  const listaCompleta = (
    <div className="p-2">
      {secoes.map((secao) => (
        <div key={secao.titulo} className="mb-2 lg:mb-3">
          <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {secao.titulo}
          </p>
          <div className="lg:block">
            {secao.itens.map((item) => (
              <button
                key={item.chave}
                onClick={() => escolher(item.chave)}
                aria-current={atual === item.chave ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 min-h-11 px-3 py-2 rounded-lg text-sm transition ${
                  atual === item.chave
                    ? 'bg-green-50 text-marca font-semibold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="text-base leading-none">{item.icone}</span>
                <span className="flex-1 text-left">{item.rotulo}</span>
                {item.aviso ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {item.aviso}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* ---------------------------------------------- computador */}
      <nav
        className="hidden lg:block lg:w-60 shrink-0 lg:border-r border-slate-200 lg:min-h-[calc(100vh-3.5rem)] bg-white"
        aria-label="Seções"
      >
        {topo && <div className="p-4 border-b border-slate-200">{topo}</div>}
        {listaCompleta}
      </nav>

      {/* ------------------------------------------------- celular */}
      {/* o cabeçalho continua visível: no painel ele diz qual competição
          está aberta, e perder isso ao trocar de tela desorienta */}
      {topo && (
        <div className="lg:hidden px-4 py-3 bg-white border-b border-slate-200">
          {topo}
        </div>
      )}

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegação principal"
      >
        {barra.map((item) => {
          const aceso = atual === item.chave;
          return (
            <button
              key={item.chave}
              onClick={() => escolher(item.chave)}
              aria-current={aceso ? 'page' : undefined}
              className={`relative flex-1 min-w-0 min-h-14 flex flex-col items-center justify-center gap-0.5 px-1 transition ${
                aceso ? 'text-marca' : 'text-slate-500'
              }`}
            >
              {aceso && (
                <span className="absolute inset-x-3 top-0 h-0.5 rounded-b bg-marca" />
              )}
              <span className="text-lg leading-none">{item.icone}</span>
              <span
                className={`w-full truncate text-[10px] leading-tight ${
                  aceso ? 'font-semibold' : ''
                }`}
              >
                {item.curto ?? item.rotulo}
              </span>
              {item.aviso ? (
                <span className="absolute top-1.5 right-1/4 min-w-4 px-1 rounded-full bg-amber-500 text-[9px] font-bold leading-4 text-white">
                  {item.aviso}
                </span>
              ) : null}
            </button>
          );
        })}

        <button
          onClick={() => setFolhaAberta(true)}
          aria-expanded={folhaAberta}
          aria-haspopup="dialog"
          className={`relative flex-1 min-w-0 min-h-14 flex flex-col items-center justify-center gap-0.5 px-1 transition ${
            !atualNaBarra ? 'text-marca' : 'text-slate-500'
          }`}
        >
          {!atualNaBarra && (
            <span className="absolute inset-x-3 top-0 h-0.5 rounded-b bg-marca" />
          )}
          <span className="text-lg leading-none">☰</span>
          <span
            className={`w-full truncate text-[10px] leading-tight ${
              !atualNaBarra ? 'font-semibold' : ''
            }`}
          >
            Mais
          </span>
        </button>
      </nav>

      {/* a folha com o menu inteiro: nenhum destino some da barra */}
      {folhaAberta && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <button
            aria-label="Fechar o menu"
            onClick={() => setFolhaAberta(false)}
            className="absolute inset-0 bg-slate-900/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Todas as seções"
            className="relative max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl"
          >
            <div className="sticky top-0 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
              <span className="font-semibold">Ir para</span>
              <span className="flex-1" />
              <button
                onClick={() => setFolhaAberta(false)}
                className="inline-flex items-center min-h-11 -mr-2 px-2 rounded-lg text-sm text-slate-500 transition hover:bg-slate-100"
              >
                Fechar
              </button>
            </div>
            {listaCompleta}
          </div>
        </div>
      )}
    </>
  );
}
