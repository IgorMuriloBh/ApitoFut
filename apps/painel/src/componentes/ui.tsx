import type { ReactNode } from 'react';
import { STATUS, STATUS_DO_EVENTO } from '../lib/dominio';

export function Cartao({
  titulo,
  sub,
  acao,
  children,
  className = '',
}: {
  titulo?: string;
  sub?: string;
  acao?: ReactNode;
  children: ReactNode;
  /** Como o cartão se encaixa na grade de quem o usa — `lg:col-span-2`. */
  className?: string;
}) {
  return (
    <section
      className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${className}`}
    >
      {/*
        `flex-col sm:flex-row`: no celular o título caía numa coluna de
        60 px ao dividir a linha com dois botões — "Tabela de jogos"
        virava "Tabela / de / jogos". Empilhar devolve a largura ao
        título e põe as ações embaixo, onde o polegar as alcança.
      */}
      {titulo && (
        <header className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-5 py-3 border-b border-slate-200">
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold">{titulo}</h2>
            {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
          </div>
          {acao && <div className="flex flex-wrap items-center gap-2">{acao}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Botao({
  variante = 'primario',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: 'primario' | 'neutro' | 'perigo';
}) {
  const estilos = {
    primario: 'bg-marca text-white hover:bg-marca-escura',
    neutro: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
    perigo: 'bg-red-600 text-white hover:bg-red-700',
  }[variante];

  return (
    <button
      /*
       * `type="button"` por padrão, e ANTES do spread para quem precisar
       * de `submit` sobrescrever.
       *
       * No HTML, `<button>` sem `type` dentro de um `<form>` **é
       * submit**. São 213 botões no painel e quinze declaravam `type`:
       * sem este padrão, envolver qualquer tela num `<form>` faria
       * "Cancelar", "editar" e "✕" enviarem o formulário. É o
       * pré-requisito da fase 6 — e é retrocompatível, porque os dois
       * submits que existiam (Login e Base de atletas) sempre foram
       * explícitos.
       */
      type="button"
      {...props}
      /*
       * `min-h-11` são 44 px — o mínimo de alvo de toque das diretrizes
       * da Apple, e o piso abaixo do qual o dedo erra a linha. O padding
       * continua o mesmo: em telas largas nada muda visualmente, porque
       * o texto já ocupava essa altura com a borda.
       */
      className={`inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${estilos} ${props.className ?? ''}`}
    >
      {children}
    </button>
  );
}

export function Campo({
  rotulo,
  obrigatorio,
  dica,
  children,
}: {
  rotulo: string;
  obrigatorio?: boolean;
  dica?: string;
  children: ReactNode;
}) {
  return (
    <label className="block mb-4">
      <span className="block text-sm font-medium mb-1.5">
        {rotulo}
        {obrigatorio && <span className="text-red-600 ml-0.5">*</span>}
      </span>
      {children}
      {dica && <span className="block text-xs text-slate-500 mt-1">{dica}</span>}
    </label>
  );
}

/**
 * Comando discreto — o "programar", "súmula", "remover" que vivem dentro
 * de uma linha ou de um cabeçalho.
 *
 * Eles eram texto puro, com 16 px de altura: metade do mínimo que um
 * dedo acerta. A aparência continua a mesma — texto, sem moldura —, o
 * que muda é a área clicável, que passa a ter 44 px e um respiro
 * lateral. `-mx-2` devolve esse respiro ao layout, para o comando não
 * empurrar os vizinhos agora que é maior por dentro.
 */
/**
 * Campo estreito — seletor de categoria, preço, quantidade.
 *
 * Existe porque `classeEntrada` começa com `w-full`, e no Tailwind a
 * ordem das classes não decide quem vence: `w-32` depois dela era
 * ignorado, e as telas passaram a escrever `!w-32` para forçar. A
 * exclamação é sinal de que o componente não previu o caso — então o
 * caso passou a ser previsto aqui.
 *
 * No celular o campo volta a ocupar a linha inteira, porque lá a largura
 * é o que não falta.
 *
 * As classes são LITERAIS de propósito: o Tailwind lê o código-fonte
 * para saber que CSS gerar, e uma classe montada por interpolação
 * (`sm:w-${n}`) ele não enxerga — a regra simplesmente não existiria.
 */
export const LARGURA_DO_CAMPO = {
  estreito: 'sm:w-28',
  medio: 'sm:w-32',
  largo: 'sm:w-52',
} as const;

/**
 * O comando discreto — o "programar", "súmula", "remover" que vivem
 * dentro de uma linha.
 *
 * O piso de 44 px é nas DUAS medidas. A fase 1 pôs só `min-h-11`, e a
 * altura é de fato o que falta na maioria dos casos: um texto de uma
 * linha tem 16 px de alto e largura de sobra. Mas rótulo curto não tem
 * — "✕", "QR", "Sair" ficavam com 26 a 41 px de largura, e o dedo erra
 * de lado tão bem quanto erra para cima. `justify-center` só aparece
 * quando a largura mínima é maior que o conteúdo; no rótulo comprido
 * não muda nada.
 */
export const classeAcao =
  'inline-flex items-center justify-center gap-1 min-h-11 min-w-11 px-2 -mx-2 rounded-lg ' +
  'transition hover:bg-slate-100 disabled:opacity-50 disabled:hover:bg-transparent';

export const classeEntrada =
  // `min-h-11` são os mesmos 44 px do botão: campo e comando precisam
  // do mesmo piso, senão o formulário fica com dois tamanhos de alvo
  'w-full min-h-11 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-marca/30 focus:border-marca';

export function Selo({ status }: { status: string }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${s?.cor ?? 'bg-slate-100 text-slate-700'}`}
    >
      {s?.rotulo ?? status}
    </span>
  );
}

/** Igual ao `Selo`, com o vocabulário do evento (RF035). */
export function SeloDoEvento({ status }: { status: string }) {
  const s = STATUS_DO_EVENTO[status];
  return (
    <span
      className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${s?.cor ?? 'bg-slate-100 text-slate-700'}`}
      title={s?.descricao}
    >
      {s?.rotulo ?? status}
    </span>
  );
}

export function Alerta({
  tom = 'info',
  children,
}: {
  tom?: 'info' | 'erro' | 'aviso';
  children: ReactNode;
}) {
  const estilos = {
    info: 'bg-blue-50 border-blue-200 text-blue-800',
    erro: 'bg-red-50 border-red-200 text-red-800',
    aviso: 'bg-amber-50 border-amber-200 text-amber-800',
  }[tom];
  return (
    <div className={`border rounded-lg px-4 py-3 text-sm ${estilos}`} role={tom === 'erro' ? 'alert' : undefined}>
      {children}
    </div>
  );
}
