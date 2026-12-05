/**
 * Cliente da API autenticada. O token vive em `sessionStorage`, não em
 * `localStorage`: some ao fechar a aba, o que é o comportamento certo para
 * um painel administrativo compartilhado (mesa da secretaria, notebook da
 * federação). Enquanto não houver refresh token, expirar é sair.
 */
const BASE = import.meta.env.DEV ? '/api' : (import.meta.env.VITE_API_URL ?? '');
const CHAVE = 'apitofut.sessao';

/**
 * Endereço do portal público, vindo da API em runtime.
 *
 * NÃO é variável do Vite. `import.meta.env.VITE_*` é substituída por texto
 * durante o BUILD: trocar o domínio exigia reconstruir a imagem, e quem
 * apenas trocava a variável do serviço via o link antigo continuar
 * aparecendo, sem erro nenhum. Aconteceu — os links de convite saíam com
 * `localhost:3001` para as equipes.
 *
 * O valor é buscado uma vez, no início, e guardado aqui. O `?? ''` do
 * fallback é deliberado: link vazio quebra visivelmente, enquanto um
 * `localhost` volta a enganar quem estiver testando em produção.
 */
let portalUrlCache: string | null = null;

export async function carregarConfiguracao(): Promise<void> {
  if (portalUrlCache !== null) return;
  try {
    const r = await fetch(`${BASE}/configuracao`);
    if (!r.ok) return;
    const { portalUrl } = (await r.json()) as { portalUrl?: string };
    if (portalUrl) portalUrlCache = portalUrl.replace(/\/+$/, '');
  } catch {
    // rede fora: as telas mostram link vazio, que é honesto
  }
}

/** Um tópico do manual, servido pela API (ver apps/api/src/manual). */
export interface TopicoDoManual {
  id: string;
  titulo: string;
  resumo: string;
  corpo: string[];
  onde: ('painel' | 'portal')[];
  destino?: {
    painel?: { tela: string; secao?: string };
    portal?: string;
  };
  acao?: string;
}

/** Endereço do portal. Vazio até `carregarConfiguracao()` responder. */
export function portalUrl(): string {
  return portalUrlCache ?? '';
}

export interface Sessao {
  token: string;
  usuario: {
    id: string;
    nome: string;
    perfil: string;
    organizacaoId: string;
    /**
     * Convite recém-aceito: a senha ainda é a que o responsável gerou e
     * entregou. Enquanto for `true`, o painel não abre outra tela — o dono
     * conhece essa senha, e enquanto ela valer não há autoria de
     * lançamento que se sustente.
     */
    senhaProvisoria?: boolean;
  };
  /**
   * Preenchido quando o ADM assumiu a organização de outro organizador.
   * É o que acende a tarja de aviso e o botão de voltar — o token também
   * carrega essa informação, mas a tela precisa do nome para exibir.
   */
  assumida?: { competicaoId: string; organizacao: string } | null;
}

/** Um usuário da conta, como `GET /equipe` devolve. */
export interface UsuarioDaEquipe {
  id: string;
  nome: string;
  email: string;
  perfil: string;
  situacao: string;
  senhaProvisoria: boolean;
  ultimoAcesso: string | null;
  criadoEm: string;
  ehDono: boolean;
}

export interface PerfilOferecido {
  chave: string;
  rotulo: string;
  descricao: string;
  podeEscrever: string[];
}

export const sessao = {
  ler(): Sessao | null {
    const cru = sessionStorage.getItem(CHAVE);
    if (!cru) return null;
    try {
      return JSON.parse(cru) as Sessao;
    } catch {
      sessionStorage.removeItem(CHAVE);
      return null;
    }
  },
  gravar(s: Sessao) {
    sessionStorage.setItem(CHAVE, JSON.stringify(s));
  },
  limpar() {
    sessionStorage.removeItem(CHAVE);
  },
};

/**
 * Erro com a mensagem que a API devolveu — é ela que a tela mostra. O
 * corpo inteiro vem junto porque alguns 409 carregam dados que a tela
 * usa, como os avisos de faixa etária.
 */
export class ErroDaApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
    readonly dados?: Record<string, unknown>,
  ) {
    super(mensagem);
  }

  /** 409 de faixa etária: aviso que o organizador pode confirmar. */
  get ehAvisoDeFaixaEtaria(): boolean {
    return this.status === 409 && this.dados?.erro === 'faixa_etaria';
  }
}

async function requisitar<T>(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown; autenticado?: boolean } = {},
): Promise<T> {
  const { metodo = 'GET', corpo, autenticado = true } = opcoes;
  const cabecalhos: Record<string, string> = {};

  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  if (autenticado) {
    const s = sessao.ler();
    if (s) cabecalhos.Authorization = `Bearer ${s.token}`;
  }

  const r = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

  if (r.status === 401 && autenticado) {
    // token expirado ou inválido: derruba a sessão e deixa o app redirecionar
    sessao.limpar();
    window.dispatchEvent(new Event('apitofut:sessao-expirada'));
  }

  const dados = await r.json().catch(() => null);
  if (!r.ok) {
    const msg =
      (dados as { message?: string | string[] })?.message ??
      `Erro ${r.status} na requisição.`;
    throw new ErroDaApi(
      r.status,
      Array.isArray(msg) ? msg.join(', ') : msg,
      (dados ?? undefined) as Record<string, unknown> | undefined,
    );
  }
  return dados as T;
}

/**
 * Envio de imagem: o corpo são os bytes do arquivo, com o Content-Type
 * dele. Não passa por `requisitar` porque aquele serializa JSON — e não há
 * multipart aqui, é um arquivo e nada mais.
 */
async function enviarArquivo(arquivo: File) {
  const s = sessao.ler();
  const r = await fetch(`${BASE}/painel/uploads`, {
    method: 'POST',
    headers: {
      'Content-Type': arquivo.type || 'application/octet-stream',
      ...(s ? { Authorization: `Bearer ${s.token}` } : {}),
    },
    body: arquivo,
  });

  const dados = await r.json().catch(() => null);
  if (!r.ok) {
    const msg =
      (dados as { message?: string })?.message ?? 'Falha ao enviar a imagem.';
    throw new ErroDaApi(r.status, msg);
  }
  return dados as { caminho: string; url: string; tipo: string; bytes: number };
}

// ---------------------------------------------------------------- tipos

export interface CompeticaoDoPainel {
  id: string;
  nome: string;
  slug: string;
  status: string;
  dataInicio: string;
  dataFim: string | null;
  cidade: string;
  estado: string;
  cor: string;
  dominioPersonalizado: string | null;
  logoUrl: string | null;
  /** O texto do RF003, editável na Visão geral. `null` = não há. */
  regulamento: string | null;
  categorias: {
    id: string;
    nome: string;
    /** `pontos_corridos`, `grupos`, `pontos_mata`… */
    formato: string;
    /** Quantos grupos a categoria terá ao gerar a tabela. */
    numGrupos: number;
  }[];
  totais: { equipes: number; jogos: number; atletas: number };
}

export interface CategoriaDoWizard {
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

export interface NovaCompeticao {
  nome: string;
  logoUrl?: string | null;
  pais: string;
  estado: string;
  cidade: string;
  dataInicio: string;
  dataFim?: string | null;
  regulamento?: string | null;
  cor: string;
  possuiCategorias: boolean;
  categorias: CategoriaDoWizard[];
}


export interface EquipeDoPainel {
  id: string;
  nome: string;
  escudoUrl: string | null;
  uniformePrimario: string | null;
  uniformeSecundario: string | null;
  cidade: string | null;
  estado: string | null;
  contato: string | null;
  email: string | null;
  responsavel: string | null;
  origem: string;
  codigoAcesso: string | null;
  comissao: number;
  categorias: { id: string; nome: string; grupo: { id: string; nome: string } | null }[];
}

export interface AtletaDaBase {
  id: string;
  nome: string;
  apelido: string | null;
  dataNascimento: string | null;
  posicao: string | null;
  fotoUrl: string | null;
}

export interface AtletaInscrito {
  inscricaoId: string;
  atletaId: string;
  nome: string;
  apelido: string | null;
  posicao: string | null;
  numero: number | null;
  dataNascimento: string | null;
  fotoUrl: string | null;
  /** Aviso de faixa etária — nunca esconde nem impede o atleta. */
  foraDaFaixa: boolean;
}

export interface Elenco {
  categoria: { id: string; nome: string; maxAtletas: number | null };
  equipes: {
    id: string;
    nome: string;
    escudoUrl: string | null;
    vagas: number | null;
    atletas: AtletaInscrito[];
  }[];
}

export interface PedidoDeInscricao {
  timeId: string;
  categoriaIds: string[];
  atletaId?: string;
  atleta?: {
    nome: string;
    dataNascimento?: string | null;
    posicao?: string | null;
    apelido?: string | null;
    fotoUrl?: string | null;
  };
  numeroCamisa?: number | null;
  confirmarFaixaEtaria?: boolean;
}

/** Avisos que a API devolve no 409 de faixa etária. */
export interface AvisoDeFaixa {
  categoria: string;
  anoEsperado: number;
  anoDoAtleta: number;
}


/** Equipe do jogo, ou a vaga ainda por preencher ("Vencedor Semifinal 1"). */
export interface LadoDoJogo {
  id: string | null;
  nome: string;
  /**
   * O texto CRU da vaga, só nas rotas do painel. `nome` já traz "A
   * definir" quando não há rótulo — essa é legenda nossa, e preenchê-la
   * no formulário de renomear faria salvá-la como se fosse o nome.
   */
  rotulo?: string | null;
  escudoUrl?: string | null;
}

export interface JogoDaTabela {
  id: string;
  fase: { id: string; chave: string; nome: string; tipo: string; ordem: number } | null;
  grupo: string | null;
  rodada: number | null;
  ordem: number;
  data: string | null;
  hora: string | null;
  campo: { id: string; nome: string } | null;
  status: string;
  mandante: LadoDoJogo;
  visitante: LadoDoJogo;
  placar: { mandante: number; visitante: number } | null;
}

export interface OpcoesDeGeracao {
  simples?: boolean;
  dataInicio?: string;
  intervaloDias?: number;
  primeiroHorario?: string;
  intervaloMinutos?: number;
  substituir?: boolean;
}

export interface ResumoDaGeracao {
  categoria: { id: string; nome: string };
  grupos: { id: string; nome: string; equipes: string[] }[];
  jogos: { total: number; faseDeGrupos: number; mataMata: number; semProgramacao: number };
}


/** Resposta de `definirClassificados`. */
export interface ResultadoDosClassificados {
  definidos: { jogoId: string; lado: string; rotulo: string; nome: string }[];
  pendencias: {
    jogoId: string;
    lado: string;
    rotulo: string;
    motivo: 'grupo_inexistente' | 'posicao_inexistente' | 'empate';
    empatados?: string[];
  }[];
  bloqueados: { jogoId: string; motivo: string }[];
}


export interface EstadoDoJogo {
  id: string;
  status: string;
  periodo: number;
  cronoRodando: boolean;
  cronoBaseSeg: number;
  placar: { mandante: number; visitante: number };
  penaltis: { mandante: number; visitante: number } | null;
}

export interface LanceDaCronologia {
  id: string;
  tipo: string;
  minuto: number;
  periodo: number;
  timeId: string | null;
  equipe: string | null;
  atletaId: string | null;
  atleta: string | null;
  assistenciaAtletaId: string | null;
  assistencia: string | null;
  golContra: boolean | null;
  penaltiConvertido: boolean | null;
}

export interface Cronologia {
  jogo: {
    id: string;
    status: string;
    periodo: number;
    placar: { mandante: number; visitante: number };
    /** Fase eliminatória: aqui o empate precisa de decisão ao encerrar. */
    mataMata: boolean;
  };
  lances: LanceDaCronologia[];
}

export interface LanceRegistrado {
  lance: {
    id: string;
    tipo: string;
    minuto: number;
    periodo: number;
    timeId: string;
    atletaId: string | null;
    assistenciaAtletaId: string | null;
  };
  placar: { mandante: number; visitante: number };
  status: string;
}

/**
 * Abre uma página de impressão numa aba nova.
 *
 * Não dá para usar um `<a href>` simples: a rota é autenticada e o token
 * vive em `sessionStorage`, fora do alcance de uma navegação comum. Então
 * buscamos com o cabeçalho, viramos Blob e abrimos — a aba recebe o HTML
 * já pronto para o Ctrl+P.
 */
async function abrirImpressao(caminho: string) {
  const s = sessao.ler();
  const r = await fetch(`${BASE}${caminho}`, {
    headers: s ? { Authorization: `Bearer ${s.token}` } : {},
  });

  if (!r.ok) {
    const dados = await r.json().catch(() => null);
    throw new ErroDaApi(
      r.status,
      (dados as { message?: string })?.message ?? 'Não foi possível gerar a súmula.',
    );
  }

  const url = URL.createObjectURL(
    new Blob([await r.text()], { type: 'text/html' }),
  );
  const aba = window.open(url, '_blank');
  if (!aba) {
    URL.revokeObjectURL(url);
    throw new Error('Permita pop-ups para imprimir a súmula.');
  }
  // o Blob fica vivo enquanto a aba carrega; soltar na hora quebraria
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Baixa um arquivo autenticado, disparando o download no navegador. */
async function baixarArquivo(caminho: string) {
  const s = sessao.ler();
  const r = await fetch(`${BASE}${caminho}`, {
    headers: s ? { Authorization: `Bearer ${s.token}` } : {},
  });

  if (!r.ok) {
    const dados = await r.json().catch(() => null);
    throw new ErroDaApi(
      r.status,
      (dados as { message?: string })?.message ?? 'Não foi possível exportar.',
    );
  }

  // o nome vem do Content-Disposition: é ele que diz de qual competição é
  // o arquivo, e a secretaria baixa vários de uma vez
  const disposicao = r.headers.get('content-disposition') ?? '';
  const nome = /filename="([^"]+)"/.exec(disposicao)?.[1] ?? 'exportacao.csv';

  const url = URL.createObjectURL(await r.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------------------- catálogo: categorias, base de atletas, ao vivo

export interface DadosDaCategoria {
  nome?: string;
  tipo?: string;
  genero?: string;
  modalidade?: string;
  formato?: string;
  numTimes?: number;
  numGrupos?: number;
  faseMataMata?: string;
  turnoReturno?: boolean;
}

export interface AtletaDaBase2 {
  id: string;
  nome: string;
  apelido: string | null;
  dataNascimento: string | null;
  posicao: string | null;
  fotoUrl: string | null;
  /** Em quantas competições da conta ele já jogou (RF008). */
  competicoes: number;
  equipes: string | null;
}

export interface PaginaDaBase {
  pagina: number;
  porPagina: number;
  total: number;
  atletas: AtletaDaBase2[];
}

export interface HistoricoDoAtleta {
  atleta: {
    id: string;
    nome: string;
    apelido: string | null;
    dataNascimento: string | null;
    posicao: string | null;
    fotoUrl: string | null;
  };
  participacoes: {
    competicao: string;
    temporada: number | null;
    categoria: string;
    equipe: string;
    numero: number | null;
    jogos: number;
    gols: number;
    assistencias: number;
    cartoesAmarelos: number;
    cartoesVermelhos: number;
  }[];
}

export interface JogoDaCentral {
  id: string;
  categoriaId: string;
  categoria: string;
  fase: string | null;
  rodada: number | null;
  data: string | null;
  hora: string | null;
  campo: string | null;
  status: string;
  periodo: number;
  mandante: LadoDoJogo;
  visitante: LadoDoJogo;
  placar: { mandante: number; visitante: number };
}

// ------------------------------------------- estados e municípios (IBGE)

export interface Estado {
  sigla: string;
  nome: string;
  regiao: string;
}

export interface Municipio {
  /** Código IBGE de 7 dígitos. */
  codigo: number;
  nome: string;
}

// --------------------------------------------------------- fases (RF017)

export interface FaseDaCategoria {
  chave: string;
  nome: string;
  tipo: string;
  numJogos: number | null;
  /** Quantos jogos ela tem na tabela hoje. */
  jogos: number;
  /** Destes, quantos já foram disputados — o que se perde ao excluir. */
  jogosDisputados: number;
}

export interface FaseParaSalvar {
  /** Ausente = fase nova. */
  chave?: string;
  nome: string;
  tipo: string;
  numJogos?: number;
}

// ------------------------------------------------- cardápios (RF035)

export interface CardapioDaLista {
  id: string;
  nome: string;
  descricao: string | null;
  padrao: boolean;
  ativo: boolean;
  itens: number;
}

export interface ItemDoCardapio {
  produtoId: string;
  grupo: string;
  nome: string;
  imagemUrl: string | null;
  /** O preço do catálogo — a referência ao lado do redefinido. */
  precoDoCatalogo: number;
  /** Nulo quando o cardápio não redefine. */
  precoCentavos: number | null;
  /** O que de fato será cobrado. */
  precoEfetivo: number;
  ordem: number;
  ativo: boolean;
}

export interface CardapioCompleto {
  id: string;
  nome: string;
  descricao: string | null;
  padrao: boolean;
  ativo: boolean;
  itens: ItemDoCardapio[];
  catalogo: {
    id: string;
    grupo: string;
    nome: string;
    precoCentavos: number;
    imagemUrl: string | null;
  }[];
}

// ------------------------------------------------- inscrição paga (RF035)

export interface EquipeDaInscricao {
  timeId: string;
  nome: string;
  escudoUrl: string | null;
  situacao: 'pendente' | 'confirmada';
  liberadoEm: string | null;
  liberadoPor: string | null;
  liberacaoMotivo: string | null;
  atletas: number;
  pedido: {
    id: string;
    status: string;
    totalCentavos: number;
    metodo: string | null;
    linkPagamento: string | null;
    pixCopiaECola: string | null;
    criadoEm: string;
  } | null;
}

export interface InscricaoDaCategoria {
  categoria: { id: string; nome: string };
  cobranca: {
    precoCentavos: number;
    por: 'equipe' | 'atleta';
    minimoCentavos: number;
    gatewayDisponivel: boolean;
  };
  equipes: EquipeDaInscricao[];
  pendentes: number;
}

export interface PreviaDaInscricao {
  unitarioCentavos: number;
  quantidade: number;
  por: string;
  subtotalCentavos: number;
  taxaCentavos: number;
  totalCentavos: number;
  minimoCentavos: number;
}

export interface CobrancaDaInscricao {
  pedidoId: string;
  totalCentavos: number;
  taxaCentavos: number;
  metodo: string;
  linkPagamento: string | null;
  pix: { copiaECola: string; imagemBase64: string } | null;
}

// ------------------------------------------- classificação e disciplina

export interface LinhaDaClassificacao {
  posicao: number;
  timeId: string;
  nome: string;
  escudoUrl: string | null;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  golsPro: number;
  golsContra: number;
  saldoGols: number;
  pontos: number;
  porcentagem: number;
  colunaExtra: number;
  cartaoAmarelo: number;
  cartaoVermelho: number;
  cartaoAzul: number;
}

export interface ClassificacaoDoPainel {
  competicao: { slug: string; nome: string };
  categoria: { id: string; nome: string };
  /** Só as colunas ligadas na configuração da categoria. */
  colunasVisiveis: string[];
  colunaExtraRotulo: string;
  criteriosDesempate: { ordem: number; criterio: string; direcao: string }[];
  grupos: { grupo: string | null; times: LinhaDaClassificacao[] }[];
}

export interface SituacaoDisciplinar {
  categoria: { id: string; nome: string };
  regra: {
    ativa: boolean;
    numAmarelos: number;
    jogosPorAmarelo: number;
    jogosPorVermelho: number;
    acumulaDoisAmarelos: boolean;
  } | null;
  atletas: {
    atletaId: string;
    nome: string;
    timeNome: string;
    amarelos: number;
    vermelhos: number;
    ciclo: number;
    numAmarelos: number;
    jogosACumprir: number;
    suspenso: boolean;
    /** A um cartão de ser suspenso — o aviso que o técnico precisa. */
    pendurado: boolean;
  }[];
}

// ------------------------- campos, árbitros e estatísticas (RF013/14/22/23)

export interface CampoDoPainel {
  id: string;
  nome: string;
  endereco: string | null;
  tipoPiso: string | null;
  capacidade: number | null;
  observacoes: string | null;
  fotos: { id: string; url: string | null }[];
  jogos: number;
}

export interface ArbitroDoPainel {
  id: string;
  nome: string;
  federacao: string | null;
  funcao: string;
  contato: string | null;
  fotoUrl: string | null;
  temCpf: boolean;
  jogos: number;
}

export interface AtletaNoRanking {
  atletaId: string;
  nome: string;
  apelido: string | null;
  posicao: string | null;
  fotoUrl: string | null;
  equipe: string;
  categoria: string;
  competicao: string;
  jogos: number;
  gols: number;
  assistencias: number;
  cartoesAmarelos: number;
  cartoesVermelhos: number;
  defesas: number;
  competicoes?: number;
}

export interface Premio {
  chave: string;
  titulo: string;
  criterio: string;
  vencedores: { nome: string; detalhe: string; equipe: string | null }[];
  /** Mais de um no topo: a decisão volta ao regulamento. */
  empate: boolean;
}

export interface EstatisticasDaCategoria {
  categoria: { id: string; nome: string };
  premiacoes: Premio[];
  resumo: {
    jogosEncerrados: number;
    gols: number;
    mediaGolsPorJogo: number;
    cartoes: number;
    atletasComParticipacao: number;
  };
  atletas: AtletaNoRanking[];
}

export interface RankingGeral {
  resumo: {
    competicoes: number;
    atletas: number;
    gols: number;
    cartoes: number;
  };
  atletas: AtletaNoRanking[];
}

// ---------------------------------------- configuração da categoria (RF005)

export interface ConfiguracaoDaCategoria {
  categoria: { id: string; nome: string };
  /** Vocabulário vindo do banco — a tela não mantém cópia dele. */
  opcoes: {
    colunas: string[];
    camposSumula: string[];
    camposAtleta: string[];
  };
  regras: {
    suspensaoAtiva: boolean;
    numAmarelos: number;
    jogosPorAmarelo: number;
    jogosPorVermelho: number;
    acumularDoisAmarelos: boolean;
    pontosVitoria: number;
    pontosEmpate: number;
    pontosDerrota: number;
    modeloSumula: string;
    /** Permite reorganizar confrontos de uma rodada já gerada. */
    permiteRearranjarConfrontos: boolean;
  };
  inscricoes: {
    maxAtletas: number;
    maxComissao: number;
    permiteInscrever: boolean;
    permiteEditar: boolean;
    permiteRemover: boolean;
    inscricoesAbertas: boolean;
  };
  colunas: Record<string, boolean>;
  desempate: { criterio: string; direcao: string }[];
  campoSumula: Record<string, boolean>;
  camposAtleta: Record<string, { pedir: boolean; obrigatorio: boolean }>;
}

// ------------------------------------------------- área do ADM (RF031)

export interface UsuarioDaPlataforma {
  id: string;
  nome: string;
  email: string;
  organizacao: string | null;
  perfil: 'organizador' | 'superadmin';
  situacao: 'pendente' | 'ativo' | 'bloqueado';
  competicoes: number;
  atletas: number;
  ultimoAcesso: string | null;
  criadoEm: string;
}

export interface CompeticaoDaPlataforma {
  id: string;
  nome: string;
  slug: string;
  status: string;
  temporada: number | null;
  cidade: string;
  estado: string;
  logoUrl: string | null;
  organizacaoId: string;
  organizacao: string;
  dono: string | null;
  categorias: number;
  times: number;
  atletas: number;
  jogos: number;
  criadoEm: string;
}

export interface IndicadoresDaPlataforma {
  usuarios: number;
  organizadores: number;
  pendentes: number;
  competicoes: number;
  competicoesAtivas: number;
  times: number;
  atletas: number;
  jogos: number;
  jogosEncerrados: number;
}

/** Resposta do auto-cadastro: só a primeira conta da base recebe token. */
export interface RespostaDeCadastro {
  situacao: 'pendente' | 'ativo';
  perfil: string;
  mensagem: string;
  token: string | null;
  usuario: Sessao['usuario'] | null;
}

// ── Eventos e ingressos (RF035) ──────────────────────────────────────

/** O que toda tela de evento precisa saber — o `resumoDoEvento` da API. */
export interface ResumoDoEvento {
  id: string;
  nome: string;
  slug: string;
  status: string;
  dataInicio: string;
  dataFim: string;
  aberturaPortoes: string | null;
  local: string | null;
  campoId: string | null;
  cidade: string | null;
  /**
   * UF do evento. Não é enfeite de endereço: é dela que sai o fuso em que
   * o portão decide que dia é hoje (ver `eventos/dia-do-evento.ts` na API).
   */
  estado: string | null;
  imagemUrl: string | null;
  competicao: { id: string; nome: string } | null;
}

export interface EventoDoPainel extends ResumoDoEvento {
  lotes: number;
  ingressosEmitidos: number;
}

export interface LoteDoPainel {
  id: string;
  especie: string;
  /** O item do cardápio que esta ficha entrega. `null` em ingresso. */
  produto: {
    id: string;
    nome: string;
    grupo: string;
    imagemUrl: string | null;
  } | null;
  nome: string;
  descricao: string | null;
  precoCentavos: number;
  quantidade: number | null;
  maxPorPedido: number;
  dia: string | null;
  vendasInicio: string | null;
  vendasFim: string | null;
  ativo: boolean;
  ordem: number;
  vendidos: number;
  /** `null` quando o lote não tem limite. */
  restantes: number | null;
}

/** A taxa em vigor para o evento, e de onde ela veio. */
export interface TaxaDoEvento {
  /** Decisão do ORGANIZADOR: quem paga. */
  modelo: 'comprador' | 'organizador' | 'isento';
  /** Em vigor — o ajuste do evento, ou o padrão da plataforma. */
  percentual: number;
  fixaCentavos: number;
  /** Verdadeiro quando este evento tem ajuste próprio. */
  ajustadoNoEvento: boolean;
  padraoPercentual: number;
  padraoFixaCentavos: number;
}

/** Um item do cardápio da conta (RF035 — ficha de consumo). */
export interface ProdutoDoCatalogo {
  id: string;
  grupo: string;
  nome: string;
  precoCentavos: number;
  ativo: boolean;
  imagemUrl: string | null;
}

/** Uma linha do relatório da base de clientes (RF035). */
export interface ClienteDoEvento {
  eventoId: string;
  evento: string;
  nome: string;
  email: string;
  telefone: string | null;
  documento: string | null;
  pedidos: number;
  ingressos: number;
  totalCentavos: number;
  ultimaCompra: string;
}

export interface DetalheDoEvento extends ResumoDoEvento {
  descricao: string | null;
  taxa: TaxaDoEvento;
  /** Chave geral da venda de ficha neste evento (RF035). */
  vendeProdutos: boolean;
  /** Cardápio aplicado; nulo cai na cascata padrão → catálogo. */
  cardapio: { id: string; nome: string } | null;
  cardapiosDaConta: { id: string; nome: string; padrao: boolean }[];
  lotes: LoteDoPainel[];
  arrecadadoCentavos: number;
}

/** O que mudou nos lotes ao aplicar um cardápio. */
export interface AplicacaoDoCardapio {
  criados: number;
  atualizados: number;
  /** Ficaram com o preço antigo por já terem venda. */
  preservados: number;
  desativados: number;
  removidos: number;
}

export interface IngressoDoPedido {
  codigo: string;
  /** O mesmo código com hífens, só para ler em voz alta. */
  exibicao: string;
  titular: string | null;
  lote: string;
  dia: string | null;
  status: string;
}

export interface PedidoDoPainel {
  id: string;
  compradorNome: string;
  compradorEmail: string;
  totalCentavos: number;
  taxaCentavos: number;
  repasseCentavos: number;
  status: string;
  origem: string;
  criadoEm: string;
  observacoes: string | null;
  ingressos: IngressoDoPedido[];
}

/** A resposta do balcão: a pergunta é "o que eu entrego?". */
export interface LeituraDoBalcao {
  resultado: 'liberado' | 'recusado' | 'ja_utilizado';
  motivo: string;
  ficha?: {
    codigo: string;
    produto: string;
    grupo: string | null;
    imagemUrl: string | null;
    evento: string;
    comprador: string;
    titular: string | null;
  };
  usadoEm?: string;
}

export interface MovimentoDoBalcao {
  vendidas: number;
  entregues: number;
  pendentes: number;
}

/**
 * A resposta do portão. Três resultados, sempre o mesmo formato — é o que
 * permite a tela ser um semáforo em vez de um formulário (ver
 * `portaria.service.ts`).
 */
export interface LeituraDoPortao {
  resultado: 'liberado' | 'recusado' | 'ja_utilizado';
  motivo: string;
  ingresso?: {
    codigo: string;
    titular: string | null;
    lote: string;
    evento: string;
    dia: string | null;
    comprador: string;
  };
  usadoEm?: string;
  dia?: string;
}

export interface MovimentoDoPortao {
  dia: string;
  emitidos: number;
  presentes: number;
}

export const api = {
  /**
   * Manual do sistema. Sem token: a ajuda precisa funcionar para quem não
   * conseguiu entrar — "criei a conta e não entro" é um dos tópicos.
   */
  manual: (consulta: string) =>
    requisitar<{ versao: string; topicos: TopicoDoManual[] }>(
      consulta.trim()
        ? `/manual/busca?onde=painel&q=${encodeURIComponent(consulta)}`
        : '/manual?onde=painel',
      { autenticado: false },
    ),

  login: (email: string, senha: string) =>
    requisitar<Sessao>('/auth/login', {
      metodo: 'POST',
      corpo: { email, senha },
      autenticado: false,
    }),

  cadastrar: (dados: {
    nome: string;
    email: string;
    senha: string;
    organizacao: string;
  }) =>
    requisitar<RespostaDeCadastro>('/auth/cadastro', {
      metodo: 'POST',
      corpo: dados,
      autenticado: false,
    }),

  /** A equipe da própria conta (migration 22). Só o responsável alcança. */
  equipe: {
    listar: () =>
      requisitar<{ usuarios: UsuarioDaEquipe[] }>('/equipe'),

    perfis: () =>
      requisitar<{ perfis: PerfilOferecido[] }>('/equipe/perfis'),

    convidar: (dados: { nome: string; email: string; perfil: string }) =>
      requisitar<{
        usuario: { id: string; nome: string; email: string; perfil: string };
        senhaProvisoria: string;
        aviso: string;
      }>('/equipe', { metodo: 'POST', corpo: dados }),

    alterar: (id: string, dados: { perfil?: string; situacao?: string }) =>
      requisitar<{ id: string; perfil: string; situacao: string }>(
        `/equipe/${id}`,
        { metodo: 'PATCH', corpo: dados },
      ),
  },

  /** Troca da própria senha — o id sai da sessão, nunca do corpo. */
  trocarMinhaSenha: (senha: string) =>
    requisitar<{ trocada: boolean }>('/minha-conta/senha', {
      metodo: 'POST',
      corpo: { senha },
    }),

  admin: {
    indicadores: () => requisitar<IndicadoresDaPlataforma>('/admin/indicadores'),

    usuarios: () => requisitar<UsuarioDaPlataforma[]>('/admin/usuarios'),

    definirSituacao: (id: string, situacao: 'ativo' | 'bloqueado') =>
      requisitar<{ situacao: string }>(`/admin/usuarios/${id}/situacao`, {
        metodo: 'PATCH',
        corpo: { situacao },
      }),

    alternarPerfil: (id: string) =>
      requisitar<{ perfil: string }>(`/admin/usuarios/${id}/perfil`, {
        metodo: 'PATCH',
      }),

    competicoes: () => requisitar<CompeticaoDaPlataforma[]>('/admin/competicoes'),

    assumir: (competicaoId: string) =>
      requisitar<{ token: string; organizacaoId: string; competicaoId: string }>(
        `/admin/competicoes/${competicaoId}/assumir`,
        { metodo: 'POST' },
      ),

    voltar: () =>
      requisitar<{ token: string; organizacaoId: string }>('/admin/voltar', {
        metodo: 'POST',
      }),
  },

  /**
   * Eventos e ingressos (RF035).
   *
   * Dois ramos porque são dois recursos de permissão na API: `evento`
   * monta e vende, `portaria` só lê o QR e dá baixa. O mesário alcança o
   * segundo sem alcançar o primeiro.
   */
  eventos: {
    listar: () => requisitar<EventoDoPainel[]>('/painel/eventos'),

    criar: (dados: {
      nome: string;
      competicaoId?: string | null;
      descricao?: string | null;
      localNome?: string | null;
      estado?: string | null;
      cidade?: string | null;
      dataInicio: string;
      dataFim?: string | null;
      aberturaPortoes?: string | null;
    }) =>
      requisitar<{ id: string; slug: string; nome: string }>('/painel/eventos', {
        metodo: 'POST',
        corpo: dados,
      }),

    detalhe: (eventoId: string) =>
      requisitar<DetalheDoEvento>(`/painel/eventos/${eventoId}`),

    atualizar: (
      eventoId: string,
      dados: Partial<{
        nome: string;
        descricao: string | null;
        localNome: string | null;
        cidade: string | null;
        estado: string | null;
        status: string;
        taxaModelo: string;
        /** Liga a venda de ficha de consumo neste evento (RF035). */
        vendeProdutos: boolean;
        /** Nulo cai na cascata: padrão da conta, e na falta dele o catálogo. */
        cardapioId: string | null;
      }>,
    ) =>
      /* a resposta traz `cardapio` quando a venda de produtos foi mexida:
         é a conta do que a aplicação criou, atualizou e preservou */
      requisitar<ResumoDoEvento & { cardapio: AplicacaoDoCardapio | null }>(`/painel/eventos/${eventoId}`, {
        metodo: 'PATCH',
        corpo: dados,
      }),

    /**
     * O ajuste comercial da taxa — só o ADM da plataforma. Quem recusa
     * é o banco, não a tela: `fn_admin_define_taxa` relê o perfil.
     * `null` nos dois campos devolve o evento ao padrão.
     */
    reaplicarCardapio: (eventoId: string) =>
      requisitar<AplicacaoDoCardapio>(`/painel/eventos/${eventoId}/cardapio`, {
        metodo: 'POST',
      }),

    definirTaxa: (
      eventoId: string,
      dados: { percentual: number | null; fixaCentavos: number | null },
    ) =>
      requisitar<{ ajustado: boolean }>(`/painel/eventos/${eventoId}/taxa`, {
        metodo: 'POST',
        corpo: dados,
      }),

    /** Cria ou altera um lote — o `id` decide qual dos dois. */
    salvarLote: (
      eventoId: string,
      lote: {
        id?: string;
        especie?: 'ingresso' | 'ficha';
        produtoId?: string | null;
        nome: string;
        descricao?: string | null;
        precoCentavos: number;
        quantidade?: number | null;
        maxPorPedido?: number;
        dia?: string | null;
        ativo?: boolean;
        ordem?: number;
      },
    ) =>
      requisitar<{ id: string }>(`/painel/eventos/${eventoId}/lotes`, {
        metodo: 'POST',
        corpo: lote,
      }),

    removerLote: (loteId: string) =>
      requisitar<{ removido: boolean }>(`/painel/eventos/lotes/${loteId}`, {
        metodo: 'DELETE',
      }),

    /**
     * Venda de balcão e cortesia. Mandamos qual lote e quantos; o preço
     * é lido do banco pela API — nunca enviado daqui.
     */
    emitir: (
      eventoId: string,
      pedido: {
        compradorNome: string;
        compradorEmail: string;
        compradorTelefone?: string | null;
        compradorDocumento?: string | null;
        itens: { loteId: string; quantidade: number; titulares?: (string | null)[] }[];
        cortesia?: boolean;
        observacoes?: string | null;
      },
    ) =>
      requisitar<{
        pedidoId: string;
        totalCentavos: number;
        ingressos: { codigo: string; exibicao: string }[];
      }>(`/painel/eventos/${eventoId}/pedidos`, { metodo: 'POST', corpo: pedido }),

    pedidos: (eventoId: string) =>
      requisitar<PedidoDoPainel[]>(`/painel/eventos/${eventoId}/pedidos`),

    /** A base de clientes; sem `eventoId`, de todos os eventos da conta. */
    clientes: (eventoId?: string) =>
      requisitar<ClienteDoEvento[]>(
        `/painel/eventos/clientes${eventoId ? `?eventoId=${eventoId}` : ''}`,
      ),

    clientesCsv: (eventoId?: string) =>
      baixarArquivo(
        `/painel/eventos/clientes.csv${eventoId ? `?eventoId=${eventoId}` : ''}`,
      ),

    cancelarPedido: (pedidoId: string, motivo?: string) =>
      requisitar<{ cancelado: boolean; ingressosCancelados: number }>(
        `/painel/eventos/pedidos/${pedidoId}/cancelar`,
        { metodo: 'POST', corpo: { motivo } },
      ),
  },

  /**
   * O cardápio da conta. Fica fora de `eventos` porque é da
   * ORGANIZAÇÃO: o mesmo produto serve a todo evento.
   */
  produtos: {
    listar: () => requisitar<ProdutoDoCatalogo[]>('/painel/produtos'),

    grupos: () => requisitar<string[]>('/painel/produtos/grupos'),

    salvar: (dados: {
      id?: string;
      grupo: string;
      nome: string;
      precoCentavos: number;
      ativo?: boolean;
      imagemUrl?: string | null;
    }) =>
      requisitar<{ id: string }>('/painel/produtos', {
        metodo: 'POST',
        corpo: dados,
      }),

    remover: (id: string) =>
      requisitar<{ removido: boolean }>(`/painel/produtos/${id}`, {
        metodo: 'DELETE',
      }),
  },

  balcao: {
    conferir: (codigo: string) =>
      requisitar<LeituraDoBalcao>(
        `/painel/balcao/conferir?codigo=${encodeURIComponent(codigo)}`,
      ),

    entregar: (codigo: string) =>
      requisitar<LeituraDoBalcao>('/painel/balcao/entregar', {
        metodo: 'POST',
        corpo: { codigo },
      }),

    movimento: (eventoId: string) =>
      requisitar<MovimentoDoBalcao>(`/painel/balcao/${eventoId}/movimento`),
  },

  portao: {
    conferir: (codigo: string) =>
      requisitar<LeituraDoPortao>(
        `/painel/portao/conferir?codigo=${encodeURIComponent(codigo)}`,
      ),

    baixa: (codigo: string) =>
      requisitar<LeituraDoPortao>('/painel/portao/baixa', {
        metodo: 'POST',
        corpo: { codigo },
      }),

    movimento: (eventoId: string) =>
      requisitar<MovimentoDoPortao>(`/painel/portao/${eventoId}/movimento`),
  },

  competicoes: () => requisitar<CompeticaoDoPainel[]>('/painel/competicoes'),

  criarCompeticao: (dados: NovaCompeticao) =>
    requisitar<{ id: string; nome: string; slug: string; status: string }>(
      '/painel/competicoes',
      { metodo: 'POST', corpo: dados },
    ),


  equipes: (competicaoId: string) =>
    requisitar<EquipeDoPainel[]>(`/painel/competicoes/${competicaoId}/times`),

  criarEquipe: (competicaoId: string, dados: Record<string, unknown>) =>
    requisitar<{ id: string; nome: string }>(
      `/painel/competicoes/${competicaoId}/times`,
      { metodo: 'POST', corpo: dados },
    ),

  editarEquipe: (timeId: string, dados: Record<string, unknown>) =>
    requisitar<{ id: string; nome: string }>(`/painel/times/${timeId}`, {
      metodo: 'PATCH',
      corpo: dados,
    }),

  removerEquipe: (timeId: string) =>
    requisitar<{ removido: string }>(`/painel/times/${timeId}`, { metodo: 'DELETE' }),

  vincular: (categoriaId: string, timeId: string, grupoId: string | null) =>
    requisitar(`/painel/categorias/${categoriaId}/times/${timeId}`, {
      metodo: 'PUT',
      corpo: { grupoId },
    }),

  desvincular: (categoriaId: string, timeId: string) =>
    requisitar(`/painel/categorias/${categoriaId}/times/${timeId}`, {
      metodo: 'DELETE',
    }),

  buscarAtletas: (busca: string) =>
    requisitar<AtletaDaBase[]>(`/painel/atletas?busca=${encodeURIComponent(busca)}`),

  elenco: (categoriaId: string) =>
    requisitar<Elenco>(`/painel/categorias/${categoriaId}/elenco`),

  inscrever: (pedido: PedidoDeInscricao) =>
    requisitar<{ atletaId: string; categorias: { id: string; nome: string }[] }>(
      '/painel/inscricoes',
      { metodo: 'POST', corpo: pedido },
    ),

  editarInscricao: (inscricaoId: string, dados: { numeroCamisa?: number | null }) =>
    requisitar(`/painel/inscricoes/${inscricaoId}`, { metodo: 'PATCH', corpo: dados }),

  removerInscricao: (inscricaoId: string) =>
    requisitar(`/painel/inscricoes/${inscricaoId}`, { metodo: 'DELETE' }),


  tabela: (categoriaId: string) =>
    requisitar<JogoDaTabela[]>(`/painel/categorias/${categoriaId}/tabela`),

  gerarTabela: (categoriaId: string, opcoes: OpcoesDeGeracao) =>
    requisitar<ResumoDaGeracao>(`/painel/categorias/${categoriaId}/tabela`, {
      metodo: 'POST',
      corpo: opcoes,
    }),

  /**
   * Leva os classificados da fase de grupos para a primeira fase
   * eliminatória (RF017). O que o gatilho do banco não cobre.
   */
  /**
   * Ajuste manual por equipe (coluna extra). É o desempate de última
   * instância quando duas equipes empatam em todos os critérios.
   */
  salvarColunaExtra: (
    categoriaId: string,
    ajustes: { timeId: string; valor: number; motivo?: string | null }[],
  ) =>
    requisitar(`/painel/categorias/${categoriaId}/coluna-extra`, {
      metodo: 'PUT',
      corpo: { ajustes },
    }),

  definirClassificados: (categoriaId: string) =>
    requisitar<ResultadoDosClassificados>(
      `/painel/categorias/${categoriaId}/classificados`,
      { metodo: 'POST' },
    ),

  programarJogo: (
    jogoId: string,
    dados: { data?: string | null; hora?: string | null; campoId?: string | null },
  ) =>
    requisitar<{
      id: string;
      data: string | null;
      hora: string | null;
      campoId: string | null;
    }>(`/painel/jogos/${jogoId}/programacao`, { metodo: 'PATCH', corpo: dados }),

  /**
   * Lança ou troca as equipes de um jogo de mata-mata. Lado omitido fica
   * como está; `null` desmarca e a vaga volta ao rótulo do chaveamento.
   */
  definirConfronto: (
    jogoId: string,
    dados: { mandanteId?: string | null; visitanteId?: string | null },
  ) =>
    requisitar<{
      id: string;
      mandante: LadoDoJogo;
      visitante: LadoDoJogo;
    }>(`/painel/jogos/${jogoId}/confronto`, { metodo: 'PATCH', corpo: dados }),

  /**
   * Renomeia a vaga ainda aberta de um jogo de mata-mata.
   *
   * `perdeuOAutomatico` marca o lado que ERA preenchido por "Levar
   * classificados" e deixou de ser. Quem sabe o formato aceito é a API,
   * e repetir a regra aqui criaria duas verdades sobre o que o sistema
   * reconhece — além de avisar à toa sobre "Vencedor Semifinal 1", que
   * nunca foi vaga de classificado.
   */
  definirRotulos: (
    jogoId: string,
    dados: { mandanteRotulo?: string | null; visitanteRotulo?: string | null },
  ) =>
    requisitar<{
      id: string;
      mandante: LadoDoJogo;
      visitante: LadoDoJogo;
      perdeuOAutomatico: { mandante: boolean; visitante: boolean };
    }>(`/painel/jogos/${jogoId}/rotulos`, { metodo: 'PATCH', corpo: dados }),


  iniciarJogo: (jogoId: string) =>
    requisitar<EstadoDoJogo>(`/painel/jogos/${jogoId}/iniciar`, { metodo: 'POST' }),

  trocarPeriodo: (jogoId: string, periodo: number) =>
    requisitar<EstadoDoJogo>(`/painel/jogos/${jogoId}/periodo`, {
      metodo: 'POST',
      corpo: { periodo },
    }),

  /**
   * No mata-mata empatado a API exige uma DECISÃO: ou os pênaltis, ou
   * `empateAceito`. Mandar o corpo vazio continua dando erro — é o que
   * impede encerrar um mata-mata empatado por esquecimento.
   */
  encerrarJogo: (
    jogoId: string,
    decisao?:
      | { penaltis: { mandante: number; visitante: number } }
      | { empateAceito: true },
  ) =>
    requisitar<EstadoDoJogo>(`/painel/jogos/${jogoId}/encerrar`, {
      metodo: 'POST',
      corpo: decisao ?? {},
    }),

  /**
   * Volta o jogo a "ao vivo" para correção. **Não toca nos lances**, e o
   * placar é derivado deles — reabrir não muda resultado nem autor de
   * gol. Os pênaltis, esses sim, são limpos: eles pertencem ao
   * encerramento, e quem reabrir decide de novo ao encerrar.
   */
  reabrirJogo: (jogoId: string) =>
    requisitar<EstadoDoJogo>(`/painel/jogos/${jogoId}/reabrir`, {
      metodo: 'POST',
    }),

  registrarLance: (jogoId: string, lance: Record<string, unknown>) =>
    requisitar<LanceRegistrado>(`/painel/jogos/${jogoId}/lances`, {
      metodo: 'POST',
      corpo: lance,
    }),

  cronologia: (jogoId: string) =>
    requisitar<Cronologia>(`/painel/jogos/${jogoId}/lances`),

  editarLance: (jogoId: string, lanceId: string, dados: Record<string, unknown>) =>
    requisitar<LanceRegistrado>(`/painel/jogos/${jogoId}/lances/${lanceId}`, {
      metodo: 'PATCH',
      corpo: dados,
    }),

  removerLance: (jogoId: string, lanceId: string) =>
    requisitar(`/painel/jogos/${jogoId}/lances/${lanceId}`, { metodo: 'DELETE' }),

  criarCategoria: (competicaoId: string, dados: DadosDaCategoria) =>
    requisitar<{ id: string; nome: string }>(
      `/painel/competicoes/${competicaoId}/categorias`,
      { metodo: 'POST', corpo: dados },
    ),

  editarCategoria: (categoriaId: string, dados: DadosDaCategoria) =>
    requisitar<{ id: string; nome: string }>(
      `/painel/categorias/${categoriaId}`,
      { metodo: 'PATCH', corpo: dados },
    ),

  removerCategoria: (categoriaId: string) =>
    requisitar(`/painel/categorias/${categoriaId}`, { metodo: 'DELETE' }),

  baseDeAtletas: (busca: string, pagina = 1) =>
    requisitar<PaginaDaBase>(
      `/painel/atletas/base?busca=${encodeURIComponent(busca)}&pagina=${pagina}`,
    ),

  historicoDoAtleta: (atletaId: string) =>
    requisitar<HistoricoDoAtleta>(`/painel/atletas/${atletaId}/historico`),

  centralAoVivo: (competicaoId: string) =>
    requisitar<{ aoVivo: JogoDaCentral[]; agendados: JogoDaCentral[] }>(
      `/painel/competicoes/${competicaoId}/ao-vivo`,
    ),

  /** Dado público do IBGE: rota aberta, sem token. */
  estados: () => requisitar<Estado[]>('/localidades/estados', { autenticado: false }),

  municipios: (uf: string) =>
    requisitar<Municipio[]>(`/localidades/estados/${uf}/municipios`, {
      autenticado: false,
    }),

  fases: (categoriaId: string) =>
    requisitar<{
      categoria: { id: string; nome: string };
      fases: FaseDaCategoria[];
    }>(`/painel/categorias/${categoriaId}/fases`),

  fasesPadrao: (categoriaId: string) =>
    requisitar<{ fases: { nome: string; tipo: string; numJogos?: number }[] }>(
      `/painel/categorias/${categoriaId}/fases/padrao`,
    ),

  salvarFases: (
    categoriaId: string,
    fases: FaseParaSalvar[],
    confirmarPerda: boolean,
  ) =>
    requisitar<{
      fases: number;
      fasesRemovidas: number;
      jogosCriados: number;
      jogosRemovidos: number;
    }>(`/painel/categorias/${categoriaId}/fases`, {
      metodo: 'PUT',
      corpo: { fases, confirmarPerda },
    }),

  classificacao: (categoriaId: string) =>
    requisitar<ClassificacaoDoPainel>(
      `/painel/categorias/${categoriaId}/classificacao`,
    ),

  disciplina: (categoriaId: string) =>
    requisitar<SituacaoDisciplinar>(
      `/painel/categorias/${categoriaId}/disciplina`,
    ),

  // ------------------------------------------- inscrição paga (RF035)

  // ------------------------------------------------- cardápios (RF035)

  cardapios: () => requisitar<CardapioDaLista[]>('/painel/cardapios'),

  cardapio: (id: string) =>
    requisitar<CardapioCompleto>(`/painel/cardapios/${id}`),

  salvarCardapio: (dados: Record<string, unknown>) =>
    requisitar<{ id: string; nome: string; padrao: boolean }>(
      '/painel/cardapios',
      { metodo: 'POST', corpo: dados },
    ),

  salvarItensDoCardapio: (
    id: string,
    itens: {
      produtoId: string;
      precoCentavos?: number | null;
      ordem?: number;
    }[],
  ) =>
    requisitar<{ itens: number }>(`/painel/cardapios/${id}/itens`, {
      metodo: 'PUT',
      corpo: { itens },
    }),

  removerCardapio: (id: string) =>
    requisitar(`/painel/cardapios/${id}`, { metodo: 'DELETE' }),

  inscricao: (categoriaId: string) =>
    requisitar<InscricaoDaCategoria>(
      `/painel/categorias/${categoriaId}/inscricao`,
    ),

  configurarInscricao: (
    categoriaId: string,
    dados: { precoCentavos: number; por: 'equipe' | 'atleta' },
  ) =>
    requisitar(`/painel/categorias/${categoriaId}/inscricao`, {
      metodo: 'PUT',
      corpo: dados,
    }),

  previaDaInscricao: (categoriaId: string, timeId: string) =>
    requisitar<PreviaDaInscricao>(
      `/painel/categorias/${categoriaId}/inscricao/${timeId}/previa`,
    ),

  cobrarInscricao: (
    categoriaId: string,
    timeId: string,
    dados: Record<string, unknown>,
  ) =>
    requisitar<CobrancaDaInscricao>(
      `/painel/categorias/${categoriaId}/inscricao/${timeId}/cobranca`,
      { metodo: 'POST', corpo: dados },
    ),

  cancelarCobrancaDaInscricao: (categoriaId: string, timeId: string) =>
    requisitar(
      `/painel/categorias/${categoriaId}/inscricao/${timeId}/cobranca`,
      { metodo: 'DELETE' },
    ),

  liberarInscricao: (categoriaId: string, timeId: string, motivo: string) =>
    requisitar(
      `/painel/categorias/${categoriaId}/inscricao/${timeId}/liberar`,
      { metodo: 'POST', corpo: { motivo } },
    ),

  retomarInscricao: (categoriaId: string, timeId: string) =>
    requisitar(
      `/painel/categorias/${categoriaId}/inscricao/${timeId}/retomar`,
      { metodo: 'POST' },
    ),

  campos: (competicaoId: string) =>
    requisitar<CampoDoPainel[]>(`/painel/competicoes/${competicaoId}/campos`),

  criarCampo: (competicaoId: string, dados: Record<string, unknown>) =>
    requisitar<{ id: string; nome: string }>(
      `/painel/competicoes/${competicaoId}/campos`,
      { metodo: 'POST', corpo: dados },
    ),

  editarCampo: (campoId: string, dados: Record<string, unknown>) =>
    requisitar(`/painel/campos/${campoId}`, { metodo: 'PATCH', corpo: dados }),

  removerCampo: (campoId: string) =>
    requisitar(`/painel/campos/${campoId}`, { metodo: 'DELETE' }),

  arbitros: (competicaoId: string) =>
    requisitar<ArbitroDoPainel[]>(`/painel/competicoes/${competicaoId}/arbitros`),

  criarArbitro: (competicaoId: string, dados: Record<string, unknown>) =>
    requisitar<{ id: string; nome: string }>(
      `/painel/competicoes/${competicaoId}/arbitros`,
      { metodo: 'POST', corpo: dados },
    ),

  editarArbitro: (arbitroId: string, dados: Record<string, unknown>) =>
    requisitar(`/painel/arbitros/${arbitroId}`, { metodo: 'PATCH', corpo: dados }),

  removerArbitro: (arbitroId: string) =>
    requisitar(`/painel/arbitros/${arbitroId}`, { metodo: 'DELETE' }),

  escalarJogo: (
    jogoId: string,
    dados: { campoId?: string | null; arbitroId?: string | null },
  ) =>
    requisitar<{ id: string; campoId: string | null; arbitroId: string | null }>(
      `/painel/jogos/${jogoId}/escalacao`,
      { metodo: 'PUT', corpo: dados },
    ),

  estatisticas: (categoriaId: string) =>
    requisitar<EstatisticasDaCategoria>(
      `/painel/categorias/${categoriaId}/estatisticas`,
    ),

  ranking: () => requisitar<RankingGeral>('/painel/ranking'),

  /**
   * Exportações em CSV. Como a súmula impressa, a rota é autenticada — o
   * arquivo é buscado com o cabeçalho e entregue por um link temporário.
   */
  exportar: (
    categoriaId: string,
    arquivo: 'inscritos' | 'classificacao' | 'estatisticas' | 'jogos',
  ) => baixarArquivo(`/painel/categorias/${categoriaId}/${arquivo}.csv`),

  imprimirSumula: (jogoId: string) =>
    abrirImpressao(`/painel/jogos/${jogoId}/sumula.html`),

  imprimirSumulasDaRodada: (categoriaId: string, rodada: number) =>
    abrirImpressao(
      `/painel/categorias/${categoriaId}/sumulas.html?rodada=${rodada}`,
    ),

  rearranjarConfrontos: (
    categoriaId: string,
    jogos: { id: string; mandanteId: string | null; visitanteId: string | null }[],
  ) =>
    requisitar<{ rearranjados: number }>(
      `/painel/categorias/${categoriaId}/confrontos`,
      { metodo: 'PUT', corpo: { jogos } },
    ),

  configuracao: (categoriaId: string) =>
    requisitar<ConfiguracaoDaCategoria>(
      `/painel/categorias/${categoriaId}/configuracao`,
    ),

  salvarConfiguracao: (
    categoriaId: string,
    cfg: Partial<ConfiguracaoDaCategoria>,
  ) =>
    requisitar<{ salvo: boolean }>(
      `/painel/categorias/${categoriaId}/configuracao`,
      { metodo: 'PUT', corpo: cfg },
    ),

  replicarConfiguracao: (categoriaId: string) =>
    requisitar<{ replicadas: number }>(
      `/painel/categorias/${categoriaId}/configuracao/replicar`,
      { metodo: 'POST' },
    ),

  enviarImagem: (arquivo: File) => enviarArquivo(arquivo),

  definirImagens: (
    id: string,
    dados: { logoUrl?: string | null; bannerUrl?: string | null },
  ) =>
    requisitar<{ id: string; logoUrl: string | null; bannerUrl: string | null }>(
      `/painel/competicoes/${id}/imagens`,
      { metodo: 'PUT', corpo: dados },
    ),

  definirDominio: (id: string, dominio: string | null) =>
    requisitar<{ id: string; dominioPersonalizado: string | null }>(
      `/painel/competicoes/${id}/dominio`,
      { metodo: 'PUT', corpo: { dominio } },
    ),

  definirRegulamento: (id: string, regulamento: string | null) =>
    requisitar<{ id: string; regulamento: string | null }>(
      `/painel/competicoes/${id}/regulamento`,
      { metodo: 'PUT', corpo: { regulamento } },
    ),

  mudarStatus: (id: string, status: string) =>
    requisitar<{ id: string; slug: string; status: string }>(
      `/painel/competicoes/${id}/status`,
      { metodo: 'PATCH', corpo: { status } },
    ),
};
