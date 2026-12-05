import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { TIPOS_NUCLEO, TIPOS_VALIDOS } from './sumula.service';
import { CAMPOS_SUMULA } from './configuracao.service';

/**
 * O contrato dos tipos de lance.
 *
 * POR QUE ISTO EXISTE. A tela de operação do painel desenha os botões a
 * partir de duas listas desta pasta: o NÚCLEO, que a API aceita sempre, e
 * `CAMPOS_SUMULA`, que o organizador liga por categoria. Um tipo que não
 * esteja em nenhuma das duas é válido para a API e **inalcançável pela
 * tela** — não há botão que o produza.
 *
 * Foi exatamente o que aconteceu: a tela tinha uma lista de seis lances
 * fixa no código, doze tipos habilitáveis não tinham botão nenhum, e os
 * cartões apareciam mesmo desligados na categoria — a API recusava um
 * lance pedido por um botão que ela mesma oferecia.
 *
 * O painel não tem runner de teste; o que dá para travar daqui é o
 * contrato de que ele passou a depender.
 */

describe('tipos de lance', () => {
  test('todo tipo válido é núcleo ou configurável — nenhum fica sem botão', () => {
    const alcancaveis = new Set<string>([...TIPOS_NUCLEO, ...CAMPOS_SUMULA]);
    const orfaos = [...TIPOS_VALIDOS].filter((t) => !alcancaveis.has(t));

    assert.deepEqual(
      orfaos,
      [],
      `tipo(s) sem lugar na tela de operação: ${orfaos.join(', ')}. ` +
        'Acrescente a TIPOS_NUCLEO (se vale em qualquer categoria) ou a ' +
        'CAMPOS_SUMULA (se o organizador decide), e dê a ele ícone e ' +
        'rótulo em apps/painel/src/lib/dominio.ts.',
    );
  });

  test('não se oferece interruptor para tipo que a API recusa', () => {
    const invalidos = CAMPOS_SUMULA.filter((t) => !TIPOS_VALIDOS.has(t));
    assert.deepEqual(invalidos, []);
  });

  /**
   * `escanteio` e `substituicao` estão nas DUAS listas: a API os aceita
   * sem consultar a categoria (são núcleo) e o organizador vê um
   * interruptor para eles em "Campos da súmula" que, na prática, não
   * desliga nada. O protótipo faz igual — `VIEWS.operar` os trata como
   * sempre ativos (`t==='substituicao'||t==='escanteio'||sum[t]`) —, e o
   * painel segue a API, não o interruptor.
   *
   * Este teste não aprova nem reprova a escolha: ele PRENDE a lista, para
   * que um terceiro tipo não entre nessa condição sem alguém decidir.
   * `gol` e `penalti` ficam de fora de CAMPOS_SUMULA de propósito —
   * desligá-los seria desligar o placar, que é derivado dos lances.
   */
  test('só escanteio e substituição estão nas duas listas', () => {
    const nas_duas = TIPOS_NUCLEO.filter((t) =>
      (CAMPOS_SUMULA as string[]).includes(t),
    ).sort();
    assert.deepEqual(nas_duas, ['escanteio', 'substituicao']);
  });
});
