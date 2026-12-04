import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, status_competicao } from '@prisma/client';
import { paraCaminho, urlPublica } from '../arquivos/armazenamento';
import { normalizarHost } from '../competicoes/competicoes.service';
import { PrismaService } from '../prisma/prisma.service';
import { WizardCompeticao, WizardInvalido, validarWizard } from './wizard';

const STATUS_VALIDOS: status_competicao[] = [
  'em_criacao',
  'publicada',
  'em_andamento',
  'encerrada',
];

@Injectable()
export class PainelCompeticoesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Wizard "Criar campeonato" (wzCreate). Primeira ESCRITA sob RLS: a
   * organização vem do token e vira o contexto da transação — o WITH CHECK
   * da política recusa qualquer tentativa de gravar para outra org, e o
   * slug e os defaults de categoria nascem dos triggers do banco.
   */
  async criar(organizacaoId: string, usuarioId: string, corpo: WizardCompeticao) {
    let dados: ReturnType<typeof validarWizard>;
    try {
      dados = validarWizard(corpo);
    } catch (e) {
      if (e instanceof WizardInvalido) throw new BadRequestException(e.message);
      throw e;
    }

    const criada = await this.prisma.comOrganizacao(organizacaoId, (tx) =>
      tx.competicoes.create({
        data: {
          ...dados.competicao,
          logo_url: paraCaminho(dados.competicao.logo_url),
          organizacao_id: organizacaoId,
          criado_por: usuarioId,
          // slug fica por conta do trg_competicao_slug
          slug: '',
          // toda competição nasce privada (RF025) — o wizard nem pergunta
          status: 'em_criacao',
          categorias: { create: dados.categorias },
        },
        include: { categorias: { orderBy: { ordem: 'asc' } } },
      }),
    );

    return {
      id: criada.id,
      nome: criada.nome,
      slug: criada.slug,
      status: criada.status,
      cor: criada.cor_primaria,
      logoUrl: urlPublica(criada.logo_url),
      categorias: criada.categorias.map((k) => ({
        id: k.id,
        nome: k.nome,
        formato: k.formato,
        numTimes: k.num_times,
        numGrupos: k.num_grupos,
      })),
    };
  }

  /**
   * Troca de status (modalStatus/salvarStatus). O protótipo permite
   * qualquer transição — a publicação é decisão do organizador, não uma
   * máquina de estados. Carimba publicada_em/encerrada_em na primeira
   * entrada em cada um.
   */
  async mudarStatus(
    organizacaoId: string,
    competicaoId: string,
    status: unknown,
  ) {
    if (!STATUS_VALIDOS.includes(status as status_competicao)) {
      throw new BadRequestException(
        `Status deve ser um de: ${STATUS_VALIDOS.join(', ')}.`,
      );
    }
    const novo = status as status_competicao;

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      // sob RLS: competição de outra organização simplesmente não existe
      const atual = await tx.competicoes.findUnique({
        where: { id: competicaoId },
      });
      if (!atual) throw new NotFoundException('Competição não encontrada.');

      const alterada = await tx.competicoes.update({
        where: { id: competicaoId },
        data: {
          status: novo,
          publicada_em:
            novo === 'publicada' && !atual.publicada_em
              ? new Date()
              : atual.publicada_em,
          encerrada_em:
            novo === 'encerrada' && !atual.encerrada_em
              ? new Date()
              : atual.encerrada_em,
        },
      });

      return { id: alterada.id, slug: alterada.slug, status: alterada.status };
    });
  }

  /**
   * Domínio próprio da competição (RF002) — o CNAME que o middleware do
   * portal resolve. `null` volta a valer só o endereço da plataforma.
   *
   * A coluna é `UNIQUE`: dois organizadores não apontam o mesmo domínio.
   * A colisão vira 409 com explicação, não o P2002 cru do Prisma — quem
   * comete o erro é gente, e a mensagem precisa dizer o que fazer.
   */
  async definirDominio(
    organizacaoId: string,
    competicaoId: string,
    dominioBruto: unknown,
  ) {
    const dominio =
      dominioBruto === null || dominioBruto === undefined || dominioBruto === ''
        ? null
        : normalizarHost(String(dominioBruto));

    if (dominioBruto && !dominio) {
      throw new BadRequestException(
        'Informe um domínio válido, como copa.suafederacao.com.br — sem http:// e sem barra.',
      );
    }

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const atual = await tx.competicoes.findUnique({
        where: { id: competicaoId },
      });
      if (!atual) throw new NotFoundException('Competição não encontrada.');

      try {
        const alterada = await tx.competicoes.update({
          where: { id: competicaoId },
          data: { dominio_personalizado: dominio },
        });
        return {
          id: alterada.id,
          dominioPersonalizado: alterada.dominio_personalizado,
        };
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        ) {
          throw new ConflictException(
            `O domínio ${dominio} já está em uso por outra competição.`,
          );
        }
        throw e;
      }
    });
  }

  /**
   * Regulamento da competição (RF003). O wizard pergunta na criação e
   * nunca mais — e regulamento é justamente o texto que muda: a liga
   * publica, a arbitragem aponta um furo, o artigo é reescrito na
   * semana seguinte. Sem esta porta a única saída era recriar a
   * competição inteira.
   *
   * Texto em branco vira `null`, como no wizard: o portal testa
   * `c.regulamento &&` para decidir se desenha a seção, e uma string de
   * espaços deixaria no ar um título "Regulamento" com nada embaixo.
   */
  async definirRegulamento(
    organizacaoId: string,
    competicaoId: string,
    textoBruto: unknown,
  ) {
    if (
      textoBruto !== null &&
      textoBruto !== undefined &&
      typeof textoBruto !== 'string'
    ) {
      throw new BadRequestException('O regulamento deve ser um texto.');
    }

    const texto = typeof textoBruto === 'string' ? textoBruto.trim() : '';

    // o campo é `text` no banco, sem teto: o limite existe para que um
    // colar acidental de arquivo inteiro não vire uma resposta de MB em
    // toda leitura do painel. 60 mil caracteres são ~20 páginas
    if (texto.length > 60_000) {
      throw new BadRequestException(
        'O regulamento passou de 60.000 caracteres. Publique o texto completo em PDF e deixe aqui o resumo.',
      );
    }

    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const atual = await tx.competicoes.findUnique({
        where: { id: competicaoId },
      });
      if (!atual) throw new NotFoundException('Competição não encontrada.');

      const alterada = await tx.competicoes.update({
        where: { id: competicaoId },
        data: { regulamento: texto || null },
      });

      return { id: alterada.id, regulamento: alterada.regulamento };
    });
  }

  /**
   * Logo e banner da competição (RF003). Recebe o caminho devolvido por
   * `POST /painel/uploads`; `null` limpa. Cada campo é opcional — mandar só
   * o logo não apaga o banner.
   */
  async definirImagens(
    organizacaoId: string,
    competicaoId: string,
    dados: { logoUrl?: string | null; bannerUrl?: string | null },
  ) {
    return this.prisma.comOrganizacao(organizacaoId, async (tx) => {
      const atual = await tx.competicoes.findUnique({
        where: { id: competicaoId },
      });
      if (!atual) throw new NotFoundException('Competição não encontrada.');

      const alterada = await tx.competicoes.update({
        where: { id: competicaoId },
        data: {
          ...(dados.logoUrl !== undefined && {
            logo_url: paraCaminho(dados.logoUrl),
          }),
          ...(dados.bannerUrl !== undefined && {
            banner_url: paraCaminho(dados.bannerUrl),
          }),
        },
      });

      return {
        id: alterada.id,
        logoUrl: urlPublica(alterada.logo_url),
        bannerUrl: urlPublica(alterada.banner_url),
      };
    });
  }
}
