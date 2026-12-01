import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { urlPublica } from '../arquivos/armazenamento';

/**
 * Cardápios da conta (RF035 — ficha de consumo).
 *
 * A migration 30 criou o CATÁLOGO: tudo que a organização vende, alguma
 * vez, em algum evento. Isso resolveu o cadastro e não resolveu a
 * montagem — para vender no evento o organizador ainda criava um lote de
 * ficha por produto, à mão, toda vez. Num bar de dez itens são dez
 * formulários por evento, com o preço redigitado em cada um.
 *
 * O cardápio é um MOLDE: um conjunto nomeado de produtos, com preço
 * próprio quando for o caso. "Bar da final", "Cantina do sub-11". Ele
 * não vende nada sozinho — quem vende continua sendo o lote, e é por
 * isso que nada do que vem depois da venda (estoque, balcão, relatório,
 * e-mail) precisou mudar.
 *
 * ── O PREÇO DO ITEM É NULO POR PADRÃO ────────────────────────────────
 * E nulo significa "siga o catálogo". A mesma cerveja custa R$ 8 na
 * cantina e R$ 12 na final; quem não quer dois preços não precisa
 * manter dois números em sincronia. Quem chama `fn_itens_do_cardapio`
 * recebe o preço JÁ RESOLVIDO — não há como alguém esquecer o COALESCE
 * e cobrar o valor errado.
 */

function exigir(cond: unknown, mensagem: string): asserts cond {
  if (!cond) throw new BadRequestException(mensagem);
}

export interface DadosDoCardapio {
  nome: string;
  descricao?: string | null;
  padrao?: boolean;
  ativo?: boolean;
}

export interface ItemDoCardapio {
  produtoId: string;
  /** Nulo ou ausente = segue o preço do catálogo. */
  precoCentavos?: number | null;
  ordem?: number;
  ativo?: boolean;
}

/** O que `fn_itens_do_cardapio` devolve, já resolvido. */
interface LinhaDoItem {
  produto_id: string;
  grupo: string;
  nome: string;
  preco_centavos: number;
  imagem_url: string | null;
  ordem: number;
  origem: string;
}

@Injectable()
export class CardapiosService {
  constructor(private readonly prisma: PrismaService) {}

  listar(organizacaoId: string) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const cardapios = await tx.cardapios.findMany({
        include: { _count: { select: { cardapio_itens: true } } },
        orderBy: [{ padrao: 'desc' }, { nome: 'asc' }],
      });

      return cardapios.map((c) => ({
        id: c.id,
        nome: c.nome,
        descricao: c.descricao,
        padrao: c.padrao,
        ativo: c.ativo,
        itens: c._count.cardapio_itens,
      }));
    });
  }

  /** Um cardápio com os itens dele, e o catálogo para escolher. */
  ler(organizacaoId: string, cardapioId: string) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const cardapio = await tx.cardapios.findUnique({
        where: { id: cardapioId },
      });
      if (!cardapio) throw new NotFoundException('Cardápio não encontrado.');

      const [itens, catalogo] = await Promise.all([
        tx.cardapio_itens.findMany({
          where: { cardapio_id: cardapioId },
          include: { produtos: true },
          orderBy: [{ ordem: 'asc' }],
        }),
        tx.produtos.findMany({
          where: { ativo: true },
          orderBy: [{ grupo: 'asc' }, { nome: 'asc' }],
        }),
      ]);

      return {
        id: cardapio.id,
        nome: cardapio.nome,
        descricao: cardapio.descricao,
        padrao: cardapio.padrao,
        ativo: cardapio.ativo,
        itens: itens.map((i) => ({
          produtoId: i.produto_id,
          grupo: i.produtos.grupo,
          nome: i.produtos.nome,
          imagemUrl: urlPublica(i.produtos.imagem_url),
          /** O preço do catálogo — a referência que a tela mostra ao lado. */
          precoDoCatalogo: i.produtos.preco_centavos,
          /** Nulo quando o cardápio não redefine. */
          precoCentavos: i.preco_centavos,
          /** O que de fato será cobrado. */
          precoEfetivo: i.preco_centavos ?? i.produtos.preco_centavos,
          ordem: i.ordem,
          ativo: i.ativo,
        })),
        catalogo: catalogo.map((p) => ({
          id: p.id,
          grupo: p.grupo,
          nome: p.nome,
          precoCentavos: p.preco_centavos,
          imagemUrl: urlPublica(p.imagem_url),
        })),
      };
    });
  }

  /**
   * Os itens que valem, com a cascata resolvida pelo banco.
   *
   * Chamado com `cardapioId` nulo, cai no padrão da organização e, não
   * havendo nenhum, no catálogo inteiro. É a regra que o cliente pediu —
   * evento sem cardápio escolhido não pode ficar sem nada para vender.
   */
  itensEfetivos(organizacaoId: string, cardapioId?: string | null) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const linhas = await tx.$queryRaw<LinhaDoItem[]>`
        SELECT * FROM fn_itens_do_cardapio(
          ${organizacaoId}::uuid, ${cardapioId ?? null}::uuid)`;

      return {
        // 'cardapio' | 'padrao' | 'catalogo' — a tela diz de onde veio,
        // senão o organizador não entende por que apareceu o que apareceu
        origem: linhas[0]?.origem ?? 'catalogo',
        itens: linhas.map((l) => ({
          produtoId: l.produto_id,
          grupo: l.grupo,
          nome: l.nome,
          precoCentavos: l.preco_centavos,
          imagemUrl: urlPublica(l.imagem_url),
        })),
      };
    });
  }

  salvar(organizacaoId: string, id: string | undefined, dados: DadosDoCardapio) {
    const nome = dados.nome?.trim();
    exigir(nome, 'Informe o nome do cardápio.');

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      /*
       * Um padrão por organização, e a troca é uma substituição.
       *
       * `uq_cardapio_padrao` recusaria o segundo, e o organizador
       * levaria um erro de banco por ter marcado uma caixa. Marcar um
       * novo padrão desmarca o anterior — que é o que "padrão" quer
       * dizer. A garantia continua no índice; aqui é a cortesia.
       */
      if (dados.padrao) {
        await tx.cardapios.updateMany({
          where: { padrao: true, ...(id ? { NOT: { id } } : {}) },
          data: { padrao: false },
        });
      }

      const dadosDoBanco = {
        nome,
        descricao: dados.descricao?.trim() || null,
        ...(dados.padrao !== undefined && { padrao: dados.padrao }),
        ...(dados.ativo !== undefined && { ativo: dados.ativo }),
      };

      try {
        if (id) {
          const existe = await tx.cardapios.findUnique({ where: { id } });
          if (!existe) throw new NotFoundException('Cardápio não encontrado.');
          const salvo = await tx.cardapios.update({
            where: { id },
            data: dadosDoBanco,
          });
          return { id: salvo.id, nome: salvo.nome, padrao: salvo.padrao };
        }

        const criado = await tx.cardapios.create({
          data: { ...dadosDoBanco, organizacao_id: organizacaoId },
        });
        return { id: criado.id, nome: criado.nome, padrao: criado.padrao };
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        ) {
          throw new ConflictException(
            `Já existe um cardápio chamado "${nome}" nesta conta.`,
          );
        }
        throw e;
      }
    });
  }

  /**
   * Substitui os itens do cardápio de uma vez.
   *
   * A tela edita a lista inteira e salva; mandar item a item daria
   * estados intermediários visíveis para quem estivesse montando um
   * evento ao mesmo tempo. Aqui é apagar e regravar dentro da mesma
   * transação — ou vale a lista nova inteira, ou nenhuma dela.
   */
  definirItens(
    organizacaoId: string,
    cardapioId: string,
    itens: ItemDoCardapio[],
  ) {
    exigir(Array.isArray(itens), 'Informe a lista de itens.');
    exigir(
      new Set(itens.map((i) => i.produtoId)).size === itens.length,
      'O mesmo produto veio duas vezes.',
    );
    for (const i of itens) {
      exigir(
        i.precoCentavos == null ||
          (Number.isInteger(i.precoCentavos) && i.precoCentavos >= 0),
        'Preço do item precisa ser um número de centavos ≥ 0, ou vazio para seguir o catálogo.',
      );
    }

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const cardapio = await tx.cardapios.findUnique({
        where: { id: cardapioId },
      });
      if (!cardapio) throw new NotFoundException('Cardápio não encontrado.');

      await tx.cardapio_itens.deleteMany({ where: { cardapio_id: cardapioId } });

      if (itens.length) {
        // o gatilho `fn_valida_item_do_cardapio` recusa produto de outra
        // organização: a FK roda como dona da tabela e enxerga a base
        // inteira, então o RLS sozinho não fecharia essa porta
        await tx.cardapio_itens.createMany({
          data: itens.map((i, posicao) => ({
            cardapio_id: cardapioId,
            produto_id: i.produtoId,
            preco_centavos: i.precoCentavos ?? null,
            ordem: i.ordem ?? posicao,
            ativo: i.ativo ?? true,
          })),
        });
      }

      return { itens: itens.length };
    });
  }

  remover(organizacaoId: string, cardapioId: string) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const cardapio = await tx.cardapios.findUnique({
        where: { id: cardapioId },
      });
      if (!cardapio) throw new NotFoundException('Cardápio não encontrado.');

      // os itens caem por CASCATA; o catálogo e as vendas não são
      // tocados — o lote vendido guarda nome e preço próprios
      await tx.cardapios.delete({ where: { id: cardapioId } });
      return { removido: true };
    });
  }
}
