import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ordenarJogos, type JogoOrdenavel } from './ordem-dos-jogos';

/** Monta um jogo com o mínimo necessário, identificado por `ordem`. */
const jogo = (
  p: Partial<JogoOrdenavel> & { ordem: number },
): JogoOrdenavel => ({
  faseOrdem: 1,
  rodada: 1,
  data: null,
  hora: null,
  ...p,
});

const ordens = (lista: JogoOrdenavel[]) => ordenarJogos(lista).map((j) => j.ordem);

describe('ordem da tabela de jogos', () => {
  test('sem data nenhuma, vale a ordem do sorteio', () => {
    const lista = [
      jogo({ ordem: 2 }),
      jogo({ ordem: 0 }),
      jogo({ ordem: 1 }),
    ];
    assert.deepEqual(ordens(lista), [0, 1, 2]);
  });

  test('dentro da rodada, o jogo mais cedo vem primeiro', () => {
    // é o caso do pedido: o 3º sorteado foi marcado para as 9h
    const lista = [
      jogo({ ordem: 0, data: '2026-12-05', hora: '11:00' }),
      jogo({ ordem: 1, data: '2026-12-05', hora: '13:00' }),
      jogo({ ordem: 2, data: '2026-12-05', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [2, 0, 1]);
  });

  test('dia mais cedo ganha de hora mais cedo', () => {
    const lista = [
      jogo({ ordem: 0, data: '2026-12-06', hora: '08:00' }),
      jogo({ ordem: 1, data: '2026-12-05', hora: '22:00' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('jogo sem hora é o primeiro do dia dele', () => {
    const lista = [
      jogo({ ordem: 0, data: '2026-12-05', hora: '09:00' }),
      jogo({ ordem: 1, data: '2026-12-05', hora: null }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('jogo sem data vai para o fim da rodada', () => {
    const lista = [
      jogo({ ordem: 0, data: null }),
      jogo({ ordem: 1, data: '2026-12-05', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('rodada marcada para antes aparece antes', () => {
    const lista = [
      jogo({ ordem: 0, rodada: 1, data: '2026-12-12', hora: '09:00' }),
      jogo({ ordem: 1, rodada: 2, data: '2026-12-05', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('a rodada não se parte quando esparrama em dois fins de semana', () => {
    // o 2º jogo da 1ª rodada foi adiado para depois da 2ª rodada
    // inteira; ainda assim os dois ficam juntos, no bloco da 1ª rodada
    const lista = [
      jogo({ ordem: 0, rodada: 1, data: '2026-12-05', hora: '09:00' }),
      jogo({ ordem: 1, rodada: 1, data: '2026-12-19', hora: '09:00' }),
      jogo({ ordem: 2, rodada: 2, data: '2026-12-12', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [0, 1, 2]);
  });

  test('rodada sem data nenhuma fica depois das marcadas', () => {
    const lista = [
      jogo({ ordem: 0, rodada: 1, data: null }),
      jogo({ ordem: 1, rodada: 2, data: '2026-12-05', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('entre rodadas sem data, vale o número da rodada', () => {
    const lista = [
      jogo({ ordem: 0, rodada: 3 }),
      jogo({ ordem: 1, rodada: 1 }),
      jogo({ ordem: 2, rodada: 2 }),
    ];
    assert.deepEqual(ordens(lista), [1, 2, 0]);
  });

  test('a fase manda em tudo: mata-mata não sobe por estar marcado antes', () => {
    // a final marcada para antes de um jogo de grupo adiado continua
    // sendo a final, e lida por último
    const lista = [
      jogo({ ordem: 0, faseOrdem: 2, rodada: null, data: '2026-12-05' }),
      jogo({ ordem: 1, faseOrdem: 1, rodada: 1, data: '2026-12-20' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('jogo sem fase vai para o fim', () => {
    const lista = [
      jogo({ ordem: 0, faseOrdem: null }),
      jogo({ ordem: 1, faseOrdem: 3 }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('data inválida não derruba a ordenação — o jogo vai para o fim', () => {
    const lista = [
      jogo({ ordem: 0, data: 'nao-e-data' }),
      jogo({ ordem: 1, data: '2026-12-05', hora: '09:00' }),
    ];
    assert.deepEqual(ordens(lista), [1, 0]);
  });

  test('não altera o array recebido', () => {
    const lista = [
      jogo({ ordem: 1, data: '2026-12-12' }),
      jogo({ ordem: 0, data: '2026-12-05' }),
    ];
    const copia = [...lista];
    ordenarJogos(lista);
    assert.deepEqual(lista, copia);
  });
});
