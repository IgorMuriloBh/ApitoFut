import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, RequestAutenticado } from '../auth/auth.guard';
import { Exige, PermissaoGuard } from '../auth/permissao.guard';
import {
  CardapiosService,
  type DadosDoCardapio,
  type ItemDoCardapio,
} from './cardapios.service';

/**
 * Cardápios da conta (RF035).
 *
 * Mesmo recurso do catálogo (`evento`) e pela mesma razão: quem monta o
 * evento e decide preço de ingresso é quem decide preço de cerveja. Quem
 * fica no balcão entregando produto tem recurso próprio e não mexe aqui.
 */
@Controller('painel/cardapios')
@UseGuards(AuthGuard, PermissaoGuard)
@Exige('evento')
export class CardapiosController {
  constructor(private readonly cardapios: CardapiosService) {}

  @Get()
  listar(@Req() req: RequestAutenticado) {
    return this.cardapios.listar(req.sessao.org);
  }

  /**
   * GET /painel/cardapios/efetivo?cardapioId=… — os itens que valem.
   *
   * Sem `cardapioId`, devolve o padrão da conta; sem padrão, o catálogo
   * inteiro. É a prévia que a tela do evento mostra antes de aplicar.
   */
  @Get('efetivo')
  efetivo(
    @Req() req: RequestAutenticado,
    @Query('cardapioId') cardapioId?: string,
  ) {
    return this.cardapios.itensEfetivos(req.sessao.org, cardapioId || null);
  }

  @Get(':cardapioId')
  ler(
    @Req() req: RequestAutenticado,
    @Param('cardapioId', ParseUUIDPipe) cardapioId: string,
  ) {
    return this.cardapios.ler(req.sessao.org, cardapioId);
  }

  /** Cria ou altera — o `id` no corpo decide qual dos dois. */
  @Post()
  salvar(
    @Req() req: RequestAutenticado,
    @Body() corpo: DadosDoCardapio & { id?: string },
  ) {
    const { id, ...dados } = corpo ?? ({} as DadosDoCardapio & { id?: string });
    return this.cardapios.salvar(req.sessao.org, id, dados);
  }

  @Put(':cardapioId/itens')
  definirItens(
    @Req() req: RequestAutenticado,
    @Param('cardapioId', ParseUUIDPipe) cardapioId: string,
    @Body() corpo: { itens?: ItemDoCardapio[] },
  ) {
    return this.cardapios.definirItens(
      req.sessao.org,
      cardapioId,
      corpo?.itens ?? [],
    );
  }

  @Delete(':cardapioId')
  remover(
    @Req() req: RequestAutenticado,
    @Param('cardapioId', ParseUUIDPipe) cardapioId: string,
  ) {
    return this.cardapios.remover(req.sessao.org, cardapioId);
  }
}
