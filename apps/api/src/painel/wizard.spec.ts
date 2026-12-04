import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { WizardInvalido, validarWizard } from './wizard';

const base = {
  nome: 'Copa Teste',
  estado: 'MG',
  cidade: 'BH',
  dataInicio: '2027-03-01',
};

function falhaCom(payload: any, trecho: RegExp) {
  assert.throws(() => validarWizard(payload), (e: unknown) => {
    assert.ok(e instanceof WizardInvalido);
    assert.match(e.message, trecho);
    return true;
  });
}

describe('wizard — validação (mensagens do protótipo)', () => {
  test('campos obrigatórios de wzNext1', () => {
    falhaCom({ ...base, nome: '' }, /nome do campeonato/);
    falhaCom({ ...base, estado: '' }, /estado/);
    falhaCom({ ...base, cidade: ' ' }, /cidade/);
    falhaCom({ ...base, dataInicio: undefined }, /data de início/);
  });

  test('categoria sem nome cai na mensagem de wzFinishCats', () => {
    falhaCom({ ...base, categorias: [{ nome: '  ' }] }, /precisam de um nome/);
  });

  test('término antes do início é recusado', () => {
    falhaCom({ ...base, dataFim: '2027-01-01' }, /término anterior/);
  });

  test('limites de times e grupos', () => {
    falhaCom({ ...base, categorias: [{ nome: 'A', numTimes: 1 }] }, /entre 2 e 128/);
    falhaCom({ ...base, categorias: [{ nome: 'A', numGrupos: 17 }] }, /entre 1 e 16/);
  });

  test('nomes de categoria duplicados são recusados', () => {
    falhaCom(
      { ...base, categorias: [{ nome: 'Sub-9' }, { nome: 'sub-9' }] },
      /mesmo nome/,
    );
  });
});

/**
 * Os quatro enums do banco (RF004).
 *
 * Eram só `as`: um valor fora da lista atravessava a validação inteira e
 * morria no INSERT, com a API respondendo **500**. Quem integra não
 * descobria o campo errado nem os valores aceitos — e 500 é "o sistema
 * falhou", não "você mandou errado".
 *
 * A lista aceita sai do client gerado, não de uma cópia à mão: `prisma db
 * pull` a regenera a partir do banco, e uma cópia envelheceria no primeiro
 * `ALTER TYPE ... ADD VALUE`. Por isso o teste afirma o comportamento
 * (recusa com a lista na mensagem), não os valores em si — exceto onde o
 * valor é o default histórico do protótipo, que é contrato.
 */
describe('wizard — enums do banco', () => {
  test('valor fora do enum é recusado, com os aceitos na mensagem', () => {
    falhaCom({ ...base, categorias: [{ nome: 'A', tipo: 'sub' }] }, /tipo deve ser um de: .*adulto/);
    falhaCom({ ...base, categorias: [{ nome: 'A', genero: 'misto' }] }, /gênero deve ser um de: .*masculino/);
    falhaCom({ ...base, categorias: [{ nome: 'A', modalidade: 'campo' }] }, /modalidade deve ser um de: .*fut11/);
    falhaCom({ ...base, categorias: [{ nome: 'A', formato: 'mata_mata' }] }, /formato deve ser um de: .*grupos_mata/);
  });

  test('a mensagem nomeia a categoria: num wizard de quatro, qual delas', () => {
    falhaCom(
      {
        ...base,
        categorias: [{ nome: 'Sub-13' }, { nome: 'Sub-15', modalidade: 'campo' }],
      },
      /Categoria "Sub-15": modalidade/,
    );
  });

  test('o que não é string também é recusado, não convertido', () => {
    for (const ruim of [7, true, {}, []]) {
      falhaCom({ ...base, categorias: [{ nome: 'A', tipo: ruim }] }, /tipo deve ser um de/);
    }
  });

  test('ausente e vazio caem no padrão: select em branco é "não escolhi"', () => {
    for (const nada of [undefined, null, '']) {
      const { categorias } = validarWizard({
        ...base,
        categorias: [{ nome: 'A', tipo: nada, genero: nada, modalidade: nada, formato: nada }],
      } as any);
      assert.deepEqual(
        [categorias[0].tipo, categorias[0].genero, categorias[0].modalidade, categorias[0].formato],
        ['adulto', 'masculino', 'fut7', 'grupos_mata'],
        JSON.stringify(nada),
      );
    }
  });

  test('valor válido atravessa intacto', () => {
    const { categorias } = validarWizard({
      ...base,
      categorias: [
        {
          nome: 'A',
          tipo: 'infanto_juvenil',
          genero: 'feminino',
          modalidade: 'futsal',
          formato: 'pontos_mata',
        },
      ],
    });
    assert.deepEqual(
      [categorias[0].tipo, categorias[0].genero, categorias[0].modalidade, categorias[0].formato],
      ['infanto_juvenil', 'feminino', 'futsal', 'pontos_mata'],
    );
  });

  test('o enum é conferido ANTES das regras que dependem dele', () => {
    // `formato` decide o nº de grupos; um formato inválido não pode
    // escapar por uma mensagem sobre grupos
    falhaCom(
      { ...base, categorias: [{ nome: 'A', formato: 'liga', numGrupos: 99 }] },
      /formato deve ser um de/,
    );
  });
});

describe('wizard — saneamento', () => {
  test('pontos_mata força grupo único, mesmo pedindo 4', () => {
    const { categorias } = validarWizard({
      ...base,
      categorias: [{ nome: 'A', formato: 'pontos_mata', numGrupos: 4 }],
    });
    assert.equal(categorias[0].num_grupos, 1);
  });

  test('sem categorias: nasce categoria única com o nome do campeonato', () => {
    const { categorias, competicao } = validarWizard({
      ...base,
      possuiCategorias: false,
    });
    assert.equal(categorias.length, 1);
    assert.equal(categorias[0].nome, competicao.nome);
  });

  test('defaults do protótipo: adulto, masculino, fut7, 8 times, 2 grupos, semi', () => {
    const { categorias } = validarWizard({ ...base, categorias: [{ nome: 'A' }] });
    const c = categorias[0];
    assert.deepEqual(
      [c.tipo, c.genero, c.modalidade, c.formato, c.num_times, c.num_grupos, c.fase_mata_mata],
      ['adulto', 'masculino', 'fut7', 'grupos_mata', 8, 2, 'semi'],
    );
  });

  test('UF sobe para maiúscula, cor normaliza, temporada sai da data', () => {
    const { competicao } = validarWizard({
      ...base,
      estado: 'mg',
      cor: '#7c3aed',
      categorias: [{ nome: 'A' }],
    });
    assert.equal(competicao.estado, 'MG');
    assert.equal(competicao.cor_primaria, '#7C3AED');
    assert.equal(competicao.temporada, 2027);
  });
});
