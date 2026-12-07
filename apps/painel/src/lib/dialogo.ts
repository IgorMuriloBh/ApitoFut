import { useEffect, useRef } from 'react';

/**
 * O comportamento de teclado de um diálogo — a folha do rodapé e o modal
 * centrado, que por fora não têm nada em comum e por dentro precisam das
 * mesmas cinco coisas.
 *
 * POR QUE ISTO EXISTE (fase 6 da auditoria). Medido antes de escrever:
 * ao abrir "Configurar fases" o foco ficava no `<body>`, e quem usa
 * teclado começava a tabular do topo da PÁGINA — **19 Tabs** pelos
 * dezoito itens do menu, que estão atrás do véu, escurecidos e
 * inalcançáveis pelo mouse, antes de chegar ao primeiro controle do
 * modal. Depois do modal ainda havia nove controles, também atrás do
 * véu. Nenhum dos três modais fechava com Esc, embora o protótipo —
 * a especificação executável — feche desde sempre
 * (`ApitoFut.html:4575`).
 *
 * `Folha` já trazia Esc e o travamento da rolagem; eles saíram de lá
 * para cá em vez de virarem uma terceira cópia, do mesmo jeito que a
 * `Folha` saiu do `MenuLateral` quando o modo de campo precisou dela.
 */

/** O que o navegador leva num Tab, na ordem em que ele leva. */
function focaveis(raiz: HTMLElement): HTMLElement[] {
  // `summary` entra na lista: um `<details>` é operado pelo teclado por
  // ele, e deixá-lo de fora fazia o foco cair no conteúdo FECHADO lá
  // dentro — que não aceita foco.
  const selecao =
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),' +
    'textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
  return [...raiz.querySelectorAll<HTMLElement>(selecao)].filter((e) => {
    // `checkVisibility` e não `getComputedStyle`: o conteúdo de um
    // `<details>` fechado tem `display` e `visibility` normais, e até
    // `getBoundingClientRect` devolve 491×44 — mas `focus()` nele é um
    // no-op silencioso. Medido na ficha do atleta do portal, cujo
    // primeiro campo mora dentro de "Buscar na base": o foco não
    // entrava no diálogo e a prisão do Tab apontava para um elemento
    // inalcançável. Nenhum dos dois dava erro; simplesmente não
    // acontecia.
    if (!e.checkVisibility({ checkVisibilityCSS: true })) return false;
    // o tamanho ainda é conferido: `checkVisibility` aceita elemento
    // de área zero, que o Tab não alcança
    const r = e.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  });
}

export function useDialogo(aoFechar: () => void) {
  const painel = useRef<HTMLDivElement>(null);

  // Quem tinha o foco quando o diálogo abriu. Guardado na montagem, e
  // não na hora de fechar: ao fechar, o foco já está dentro do diálogo
  // que está saindo do DOM.
  const quemAbriu = useRef<HTMLElement | null>(null);

  // `aoFechar` vive numa ref, e o efeito não depende dela. Quase todo
  // chamador passa uma arrow inline (`aoFechar={() => setX(null)}`), que
  // é função nova a cada render do PAI: com ela na lista de dependências
  // o efeito se desmontava e remontava a cada render, e a limpeza
  // devolve o foco a quem abriu — ou seja, o foco era ARRANCADO de
  // dentro do diálogo e o quadro seguinte o punha de volta no primeiro
  // campo. Medido na ficha do atleta do portal, que busca na base ao
  // abrir: a resposta chegava, o componente renderizava, e quem estava
  // digitando o nome voltava para o campo de busca.
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    quemAbriu.current = document.activeElement as HTMLElement | null;

    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // O foco entra no primeiro controle. Se o diálogo não tiver nenhum
    // (um aviso só de leitura), vai para o próprio painel, que leva
    // `tabIndex={-1}` — sem isso o foco ficaria no `<body>` e o Tab
    // seguinte voltaria para o topo da página.
    const entrar = () => {
      const alvo = painel.current && focaveis(painel.current)[0];
      (alvo ?? painel.current)?.focus();
    };
    // Síncrono, e não `requestAnimationFrame`: o efeito do React já
    // roda DEPOIS do commit, então o painel e seus controles estão no
    // DOM aqui, e `getBoundingClientRect` força o cálculo de layout que
    // `focaveis` precisa. O quadro à frente só adiava — e numa aba em
    // segundo plano o navegador engasga o rAF, então o foco entrava
    // tarde ou não entrava. Apareceu na medição, como intermitência que
    // só dava na primeira abertura depois de recarregar.
    entrar();

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        fechar.current();
        return;
      }
      if (e.key !== 'Tab' || !painel.current) return;

      // A prisão: Tab no último volta ao primeiro, Shift+Tab no
      // primeiro vai ao último. É isto que desfaz os 19 Tabs — sem
      // prisão, sair do diálogo pelo teclado leva para trás do véu.
      const lista = focaveis(painel.current);
      if (!lista.length) {
        e.preventDefault();
        return;
      }
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const atual = document.activeElement;

      if (!painel.current.contains(atual)) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primeiro).focus();
      } else if (e.shiftKey && atual === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && atual === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    };

    window.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener('keydown', aoTeclar);
      // o foco volta para quem abriu; sem isto ele cai no `<body>` e o
      // próximo Tab recomeça do topo da página
      quemAbriu.current?.focus?.();
    };
  }, []); // sem dependências de propósito: ver a ref `fechar`, acima

  return painel;
}
