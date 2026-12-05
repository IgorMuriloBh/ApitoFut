/**
 * Vocabulário do domínio, espelhando o protótipo (STATUS, MODALIDADES,
 * FORMATOS, FASES, CORES, UFS). O painel apenas rotula — as regras que
 * importam vivem no banco e na API.
 */

export const STATUS: Record<string, { rotulo: string; descricao: string; cor: string }> = {
  em_criacao: {
    rotulo: 'Em criação',
    descricao: 'Ambiente privado. Nada aparece no portal público.',
    cor: 'bg-slate-100 text-slate-700',
  },
  publicada: {
    rotulo: 'Publicada',
    descricao:
      'Tabela de jogos e classificação ficam visíveis. Nenhum nome de atleta é exibido.',
    cor: 'bg-blue-100 text-blue-700',
  },
  em_andamento: {
    rotulo: 'Em andamento',
    descricao:
      'Todos os dados ficam visíveis, inclusive escalações e súmula ao vivo.',
    cor: 'bg-green-100 text-green-700',
  },
  encerrada: {
    rotulo: 'Encerrada',
    descricao: 'Competição finalizada; o histórico permanece público.',
    cor: 'bg-amber-100 text-amber-700',
  },
};

export const CORES = [
  '#16A34A', '#2563EB', '#DC2626', '#7C3AED', '#EA580C',
  '#0891B2', '#DB2777', '#CA8A04', '#0F172A', '#059669',
];

export const UFS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB',
  'PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
];

export const PAISES = ['Brasil', 'Portugal', 'Espanha', 'Argentina', 'Estados Unidos'];

export const MODALIDADES: [string, string][] = [
  ['fut7', 'Fut7'], ['fut9', 'Fut9'], ['futsal', 'Futsal'], ['fut11', 'Fut11'],
];

export const TIPOS: [string, string][] = [
  ['infanto_juvenil', 'Infanto-juvenil'], ['adulto', 'Adulto'],
];

export const GENEROS: [string, string][] = [
  ['masculino', 'Masculino'], ['feminino', 'Feminino'],
];

export const FORMATOS: [string, string][] = [
  ['grupos_mata', 'Grupos e Mata-mata'],
  ['pontos_mata', 'Pontos corridos e Mata-mata'],
];

export const FASES: [string, string, number][] = [
  ['oitavas', 'Oitavas de final', 16],
  ['quartas', 'Quartas de final', 8],
  ['semi', 'Semifinal', 4],
  ['final', 'Final', 2],
];

/** Defaults de novaCategoriaObj no protótipo. */
export function categoriaPadrao(nome = '', base?: Partial<CategoriaBase>): CategoriaBase {
  return {
    nome,
    tipo: base?.tipo ?? 'adulto',
    genero: base?.genero ?? 'masculino',
    modalidade: base?.modalidade ?? 'fut7',
    formato: base?.formato ?? 'grupos_mata',
    numTimes: base?.numTimes ?? 8,
    numGrupos: base?.numGrupos ?? 2,
    faseMataMata: base?.faseMataMata ?? 'semi',
    turnoReturno: base?.turnoReturno ?? false,
  };
}

export interface CategoriaBase {
  nome: string;
  tipo: string;
  genero: string;
  modalidade: string;
  formato: string;
  numTimes: number;
  numGrupos: number;
  faseMataMata: string;
  turnoReturno: boolean;
}

export function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function formataData(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/**
 * Status do evento (RF035). Mapa próprio, separado do `STATUS` da
 * competição: as palavras são parecidas ("publicado" / "publicada") e os
 * significados não são — evento tem bilheteria, competição não.
 */
export const STATUS_DO_EVENTO: Record<
  string,
  { rotulo: string; descricao: string; cor: string }
> = {
  rascunho: {
    rotulo: 'Rascunho',
    descricao: 'Invisível ao público. Dá para vender no balcão e testar o portão.',
    cor: 'bg-slate-100 text-slate-700',
  },
  publicado: {
    rotulo: 'Publicado',
    descricao: 'A página do evento está no ar com os lotes ativos.',
    cor: 'bg-green-100 text-green-700',
  },
  encerrado: {
    rotulo: 'Encerrado',
    descricao: 'Evento realizado. A página continua no ar; a venda, não.',
    cor: 'bg-amber-100 text-amber-700',
  },
  cancelado: {
    rotulo: 'Cancelado',
    descricao: 'Fora do ar e fora do portão: nenhum ingresso entra.',
    cor: 'bg-red-100 text-red-700',
  },
};

/**
 * Dinheiro — sempre centavos inteiros do lado de dentro.
 *
 * Nada aqui converte para número de ponto flutuante: `19,90` vira 1990 por
 * contagem de dígitos, não por `parseFloat(…) * 100`, que devolve
 * 1989.9999999999998 e arredonda o preço de um lote para baixo.
 */
export function moeda(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

/** `R$ 19,90`, `19.90`, `1990` com dois decimais → 1990 centavos. */
export function centavosDeTexto(texto: string): number | null {
  const limpo = texto.trim().replace(/[R$\s]/gi, '');
  if (!limpo) return null;
  // vírgula e ponto são ambos separador decimal aqui: quem digita no
  // teclado numérico do celular produz "19.90", quem digita no teclado
  // brasileiro produz "19,90", e as duas coisas querem dizer o mesmo
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(limpo);
  if (!m) return null;
  const reais = Number(m[1]);
  const cents = Number((m[2] ?? '0').padEnd(2, '0'));
  return reais * 100 + cents;
}

/** O inverso, para preencher o campo de edição sem símbolo de moeda. */
export function textoDeCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',');
}

// ------------------------------------------------ os lances da súmula

/**
 * O vocabulário dos lances — um lugar só.
 *
 * Estava em TRÊS tabelas parciais e divergentes: `LANCES` (6, com ícone)
 * na tela de operação, `APARENCIA` (9, com ícone e cor) na cronologia e
 * `ROTULO_SUMULA` (17, sem ícone) na configuração. Um lance habilitado
 * fora dos nove conhecidos aparecia na cronologia como `• desarme`, em
 * minúsculas, e não tinha botão nenhum para ser lançado.
 *
 * `curto` existe pelo mesmo motivo de `ItemDoMenu.curto`: no modo de
 * campo o bloco tem ~130 px, e "Cartão amarelo" não cabe sem virar três
 * linhas.
 */
export interface Lance {
  icone: string;
  rotulo: string;
  /** Para o bloco do modo de campo, onde o slot é estreito. */
  curto: string;
  /** A pílula da cronologia. */
  cor: string;
}

const VERDE = 'bg-green-100 text-green-800';
const AZUL = 'bg-blue-100 text-blue-800';
const CINZA = 'bg-slate-100 text-slate-700';

/**
 * Dois lances nunca repetem o ícone.
 *
 * No modo de campo o ícone é o que o polegar mira — o rótulo é pequeno e
 * fica abaixo. Com 🎯 em "pênalti" e em "finalização certa", e 🥅 em
 * "defesa de pênalti" e em "finalização na trave", a grade tinha dois
 * pares de botões idênticos a um palmo de distância. Lance novo escolhe
 * ícone que ainda não esteja aqui.
 */
export const LANCES: Record<string, Lance> = {
  gol: { icone: '⚽', rotulo: 'Gol', curto: 'Gol', cor: VERDE },
  penalti: { icone: '🎯', rotulo: 'Pênalti', curto: 'Pênalti', cor: VERDE },
  assistencia: { icone: '🅰️', rotulo: 'Assistência', curto: 'Assist.', cor: AZUL },
  cartao_amarelo: {
    icone: '🟨',
    rotulo: 'Cartão amarelo',
    curto: 'Amarelo',
    cor: 'bg-amber-100 text-amber-800',
  },
  cartao_vermelho: {
    icone: '🟥',
    rotulo: 'Cartão vermelho',
    curto: 'Vermelho',
    cor: 'bg-red-100 text-red-800',
  },
  cartao_azul: { icone: '🟦', rotulo: 'Cartão azul', curto: 'Azul', cor: AZUL },
  substituicao: {
    icone: '🔄',
    rotulo: 'Substituição',
    curto: 'Substituir',
    cor: CINZA,
  },
  falta: { icone: '✋', rotulo: 'Falta cometida', curto: 'Falta', cor: CINZA },
  falta_recebida: {
    icone: '🆘',
    rotulo: 'Falta recebida',
    curto: 'Falta sofrida',
    cor: CINZA,
  },
  escanteio: { icone: '🚩', rotulo: 'Escanteio', curto: 'Escanteio', cor: CINZA },
  defesa_dificil: {
    icone: '🧤',
    rotulo: 'Defesa difícil',
    curto: 'Defesa',
    cor: AZUL,
  },
  defesa_penalti: {
    icone: '🛡️',
    rotulo: 'Defesa de pênalti',
    curto: 'Defesa pên.',
    cor: AZUL,
  },
  desarme: { icone: '🛑', rotulo: 'Desarme', curto: 'Desarme', cor: CINZA },
  passe_correto: {
    icone: '✅',
    rotulo: 'Passe certo',
    curto: 'Passe certo',
    cor: CINZA,
  },
  passe_errado: {
    icone: '❌',
    rotulo: 'Passe errado',
    curto: 'Passe errado',
    cor: CINZA,
  },
  finalizacao_certa: {
    icone: '🥅',
    rotulo: 'Finalização certa',
    curto: 'Final. certa',
    cor: CINZA,
  },
  finalizacao_errada: {
    icone: '↗️',
    rotulo: 'Finalização errada',
    curto: 'Final. errada',
    cor: CINZA,
  },
  finalizacao_trave: {
    icone: '🪵',
    rotulo: 'Finalização na trave',
    curto: 'Na trave',
    cor: CINZA,
  },
  jogador_destaque: {
    icone: '⭐',
    rotulo: 'Jogador destaque',
    curto: 'Destaque',
    cor: 'bg-amber-100 text-amber-800',
  },
};

/** Um tipo desconhecido não some da cronologia — aparece legível. */
export function lance(tipo: string): Lance {
  const rotulo = tipo.replace(/_/g, ' ');
  return (
    LANCES[tipo] ?? { icone: '•', rotulo, curto: rotulo, cor: CINZA }
  );
}

/**
 * Sempre disponíveis, qualquer que seja a configuração da categoria.
 *
 * Espelha `TIPOS_NUCLEO` de `apps/api/src/painel/sumula.service.ts` — sem
 * gol e pênalti não há placar, e substituição e escanteio a API também
 * aceita sem perguntar. O resto depende de `categoria_campo_sumula`.
 */
export const LANCES_NUCLEO = ['gol', 'penalti', 'escanteio', 'substituicao'];

/** Escanteio é o único lance sem atleta (CLAUDE.md). */
export const SEM_ATLETA = ['escanteio'];

/**
 * Que botões a tela de operação mostra nesta categoria.
 *
 * Antes era uma lista de seis fixa no código, e o organizador tinha 17
 * interruptores em "Campos da súmula" que não mudavam nada: lance
 * habilitado sem botão para lançar, e cartão desligado com botão que a
 * API recusa. O protótipo já filtrava assim (`VIEWS.operar`).
 *
 * `assistencia` fica de fora: ela é lançada JUNTO com o gol, nunca
 * sozinha, então não é um botão — é um campo do formulário do gol.
 */
export function lancesDaCategoria(
  campoSumula: Record<string, boolean> | null | undefined,
): string[] {
  return Object.keys(LANCES).filter(
    (t) =>
      t !== 'assistencia' &&
      (LANCES_NUCLEO.includes(t) || Boolean(campoSumula?.[t])),
  );
}
