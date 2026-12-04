/**
 * A cor da competição, ajustada para carregar texto (fase 3 da auditoria).
 *
 * ── O PROBLEMA ───────────────────────────────────────────────────────
 * `corPrimaria` é a cor que o organizador escolheu no assistente (RF003),
 * e o portal a usava crua: faixa do topo com texto branco por cima, botão
 * com texto branco por cima, aba ativa com a cor virando texto. Nenhuma
 * salvaguarda — o portal pintava branco sobre o que viesse.
 *
 * Das dez cores oferecidas pela paleta, **cinco reprovam** o contraste
 * mínimo (4,5:1) do subtítulo da faixa. A âmbar `#CA8A04` reprova até
 * para o nome da competição, em 26 px negrito — e é a cor do portal que
 * motivou a auditoria. A cor PADRÃO do assistente é o verde, que também
 * está entre as reprovadas: quem não escolhe nada já nasce fora da norma.
 *
 * ── O QUE ESTE MÓDULO FAZ, E O QUE NÃO FAZ ───────────────────────────
 * Escurece a cor **só na renderização**, e só o tanto necessário. O valor
 * gravado no banco não muda, e a cor continua a mesma onde é enfeite —
 * véus de fundo, bordas, realce de hover. Trocar a paleta por dez cores
 * que passem resolveria o futuro e não o passado; escolher a tinta pela
 * luminância (branco ou quase-preto) é mais correto na teoria, mas uma
 * faixa âmbar com texto quase preto muda demais o visual de quem já
 * publicou.
 *
 * Quem já passa não é tocado: azul, vermelho, roxo, rosa e quase-preto
 * saem daqui idênticos. O pior caso é a âmbar, que escurece 22% para
 * servir de fundo — de `#CA8A04` para `#9E6C03`, ainda claramente âmbar.
 *
 * ── POR QUE DUAS CORES DERIVADAS ─────────────────────────────────────
 * São duas exigências diferentes, e uma só serviria mal às duas:
 *
 *   --cor-forte  fundo que recebe texto branco (faixa, botão, categoria
 *                ativa) e traço de interface (anel de foco), onde basta
 *                passar contra o branco;
 *   --cor-tinta  a cor virando TEXTO, sobre o véu de 12% dela mesma que
 *                marca a aba ativa. O véu é mais claro que a cor e mais
 *                escuro que o branco, então exige um pouco mais.
 *
 * Com uma só, a mais exigente, o azul e o vermelho — cujas faixas já
 * passavam — escureceriam sem precisar. Mudar a aparência de competição
 * publicada é o custo desta fase; cobrá-lo de quem não devia nada seria
 * gratuito.
 */

/** Véu da aba ativa, em `globals.css`. Daqui sai a exigência da tinta. */
const VEU_DA_ABA_ATIVA = 0.12;

/** WCAG 2.1 AA para texto normal. */
const ALVO = 4.5;

type RGB = [number, number, number];

function lerHex(hex: string): RGB | null {
  const limpo = hex.trim().replace('#', '');
  const cheio =
    limpo.length === 3
      ? limpo
          .split('')
          .map((c) => c + c)
          .join('')
      : limpo;
  if (!/^[0-9a-fA-F]{6}$/.test(cheio)) return null;
  return [0, 1, 2].map((i) => parseInt(cheio.slice(i * 2, i * 2 + 2), 16)) as RGB;
}

const escreverHex = (c: RGB) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Luminância relativa, pela fórmula da WCAG. */
function luminancia([r, g, b]: RGB): number {
  const canal = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function razao(a: RGB, b: RGB): number {
  const x = luminancia(a);
  const y = luminancia(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Razão de contraste entre duas cores hex. 1 quando alguma não se lê. */
export function contraste(a: string, b: string): number {
  const x = lerHex(a);
  const y = lerHex(b);
  return x && y ? razao(x, y) : 1;
}

const BRANCO: RGB = [255, 255, 255];
const sobreBranco = (c: RGB, opacidade: number): RGB =>
  c.map((v) => Math.round(v * opacidade + 255 * (1 - opacidade))) as RGB;

/**
 * Escurece de 1% em 1% até `aceita` dizer que chega.
 *
 * Passo pequeno porque o objetivo é mudar o MÍNIMO: uma busca binária
 * chegaria ao mesmo lugar e passaria do ponto no caminho. Cem iterações
 * de aritmética, cinco vezes por página renderizada.
 */
function escurecerAte(cor: RGB, aceita: (c: RGB) => boolean): RGB {
  let atual = cor;
  for (let peso = 0; peso <= 100; peso += 1) {
    atual = cor.map((v) => Math.round(v * (1 - peso / 100))) as RGB;
    if (aceita(atual)) return atual;
  }
  return atual; // preto; nenhuma cor real chega aqui
}

/** Fundo que recebe texto branco, e traço de interface. */
export function corDeFundo(hex: string): string {
  const c = lerHex(hex);
  if (!c) return hex;
  return escreverHex(escurecerAte(c, (d) => razao(BRANCO, d) >= ALVO));
}

/** A cor virando texto, sobre o véu de 12% dela mesma. */
export function corDeTinta(hex: string): string {
  const c = lerHex(hex);
  if (!c) return hex;
  return escreverHex(
    escurecerAte(c, (d) => razao(d, sobreBranco(d, VEU_DA_ABA_ATIVA)) >= ALVO),
  );
}

/**
 * As três variáveis, de uma vez.
 *
 * Cinco páginas injetam a cor da competição (`/{slug}`, categoria, jogo,
 * inscrição e carteirinha). Calcular as derivadas em cada uma seria
 * cinco chances de esquecer uma — e a que esquecesse ficaria com a faixa
 * clara, sem ninguém notar até alguém medir.
 */
export function variaveisDaCor(hex: string): Record<string, string> {
  return {
    '--cor': hex,
    '--cor-forte': corDeFundo(hex),
    '--cor-tinta': corDeTinta(hex),
  };
}
