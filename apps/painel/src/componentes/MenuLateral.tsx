import { useEffect, useState, type ReactNode } from 'react';
import { Folha } from './Folha';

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
 *
 * ── A BARRA TEM DOIS TAMANHOS (fase 5 — tablet) ──────────────────────
 * A troca de forma acontece em `lg:` (1024 px), e em RETRATO todo iPad
 * fica abaixo disso — 768, 810, 820, 834 px. O tablet recebia então a
 * barra do telefone: quatro destinos visíveis de treze, e nove
 * enterrados sob "Mais".
 *
 * A lateral **não** volta em retrato, de propósito: é a ausência dela
 * que dá ao tablet a mesma largura de conteúdo que o computador tem a
 * 1024 px (720 px contra 753 px — os 240 px da lateral consomem lá o
 * que o tablet perde de janela). Trazê-la de volta pagaria a navegação
 * com a largura da tabela de jogos e da classificação, que é o que o
 * organizador lê no tablet.
 *
 * O que muda é o TAMANHO da barra: 4 slots no telefone, 8 no tablet.
 * Com o "Mais", são 9 slots: a 768 px cada um fica com 84 px, e **76 px
 * de rótulo** depois do `px-1`. Os cinco que não cabiam nessa medida —
 * "Campos e árbitros" (88), "Meus campeonatos" (94), "Visão da
 * plataforma" (96), "Todas as competições" (107), "Ranking da
 * plataforma" (108) — e "Equipe da conta" (78) têm `curto`. Medidos no
 * próprio `<span>` da barra: estimar a largura por canvas errou por
 * 2 px e deixou passar justamente o de 78.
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

/**
 * `true` da largura do tablet para cima (768 px), o breakpoint `md:` do
 * Tailwind.
 *
 * POR QUE NÃO RESOLVE SÓ COM CSS. Dava para emitir os oito slots e
 * esconder os quatro últimos com `hidden md:flex` — mas `atualNaBarra`
 * decide se "Mais" acende, e a resposta é DIFERENTE nas duas larguras:
 * um destino no sexto slot está na barra no tablet e sob o "Mais" no
 * telefone. Com CSS só, o tablet mostraria dois itens acesos ao mesmo
 * tempo.
 *
 * O painel é SPA (Vite, sem SSR), então não há hidratação para
 * desencontrar. Mesmo padrão de `matchMedia` que `lib/tela-acesa.ts`
 * usa para decidir o modo de campo.
 */
function useTablet(): boolean {
  const [tablet, setTablet] = useState(
    () => window.matchMedia('(min-width: 768px)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const aoMudar = (e: MediaQueryListEvent) => setTablet(e.matches);
    mq.addEventListener('change', aoMudar);
    return () => mq.removeEventListener('change', aoMudar);
  }, []);
  return tablet;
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
   * Até quatro destinos que ficam na barra inferior do celular — e os
   * primeiros da barra de 8 do tablet.
   *
   * É uma declaração do produto, não um palpite do componente: quem
   * monta o menu sabe o que se usa em dia de jogo. Sem isso, a barra
   * cai nos quatro primeiros da lista, que é a ordem que o próprio
   * menu já declara.
   */
  destaques?: string[];
}) {
  const [folhaAberta, setFolhaAberta] = useState(false);
  const tablet = useTablet();

  const todos = secoes.flatMap((s) => s.itens);
  const declarados = (destaques ?? [])
    .map((c) => todos.find((i) => i.chave === c))
    .filter((i): i is ItemDoMenu => Boolean(i));
  const preferidos = declarados.length ? declarados : todos;

  // No tablet a barra leva 8: os `destaques` primeiro e, depois deles, a
  // ordem do próprio menu — que o componente já trata como ordem de
  // prioridade. É assim que "Estatísticas" e "Configurações" saem de
  // baixo do "Mais" sem ninguém ter de declarar oito chaves por tela.
  const limite = tablet ? 8 : 4;
  const barra = [
    ...preferidos,
    ...todos.filter((i) => !preferidos.includes(i)),
  ].slice(0, limite);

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

      {/* a folha com o menu inteiro: nenhum destino some da barra.
          O invólucro saiu daqui para `Folha` quando o modo de campo
          precisou da mesma coisa — e trouxe de volta Esc para fechar e o
          travamento da rolagem de trás, que faltavam aqui. */}
      {folhaAberta && (
        <Folha
          titulo="Ir para"
          aoFechar={() => setFolhaAberta(false)}
          className="lg:hidden"
        >
          {listaCompleta}
        </Folha>
      )}
    </>
  );
}
