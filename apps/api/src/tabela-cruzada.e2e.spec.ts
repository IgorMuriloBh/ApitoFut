import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { AppModule } from './app.module';

/**
 * Confronto cruzado — grupo contra grupo (RF015). Exige docker compose up -d.
 *
 * O que este arquivo existe para proteger:
 *
 *  1. **ninguém joga duas vezes na mesma rodada** — é o erro silencioso
 *     clássico do sorteio: a tabela sai, parece boa, e o choque só
 *     aparece no dia;
 *  2. **ninguém enfrenta o próprio grupo** no modo cruzado;
 *  3. **nenhum grupo fica de fora** — grupo sem cruzamento é equipe sem
 *     jogo, e isso a API recusa com o nome do grupo na mensagem;
 *  4. **a classificação continua por grupo.** O jogo cruzado não
 *     pertence a grupo nenhum, e mesmo assim cada equipe soma na tabela
 *     do grupo dela — quem dá o grupo é o vínculo, não o jogo.
 */

try {
  process.loadEnvFile();
} catch {
  /* variáveis já exportadas */
}

const COMP = 'cccccccc-0000-0000-0000-000000000001';
const PREFIXO = 'E2E Cruzado';

let app: INestApplication;
let base: string;
let admin: PrismaClient;
let token: string;
let doisGrupos: string;
let tresGrupos: string;

async function api(caminho: string, metodo = 'GET', corpo?: unknown) {
  const r = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const bruto = await r.text();
  let resposta: any = null;
  try {
    resposta = JSON.parse(bruto);
  } catch {
    resposta = bruto;
  }
  return { code: r.status, corpo: resposta };
}

/** Cria uma categoria com N grupos e `equipes` equipes vinculadas. */
async function categoriaCom(nome: string, numGrupos: number, equipes: number) {
  const c = await admin.categorias.create({
    data: {
      competicao_id: COMP,
      nome: `${PREFIXO} ${nome}`,
      num_times: equipes,
      num_grupos: numGrupos,
      fase_mata_mata: 'semi',
    },
  });
  for (let i = 1; i <= equipes; i++) {
    const t = await admin.times.create({
      data: { competicao_id: COMP, nome: `${PREFIXO} ${nome} T${i}` },
    });
    await admin.categoria_times.create({
      data: { categoria_id: c.id, time_id: t.id },
    });
  }
  return c.id;
}

/** Os jogos da fase de grupos, com o grupo de cada equipe. */
async function jogosDeGrupo(categoriaId: string) {
  const jogos = await admin.jogos.findMany({
    where: { categoria_id: categoriaId, fases: { tipo: 'grupos' } },
    orderBy: [{ rodada: 'asc' }, { ordem: 'asc' }],
  });
  const vinculos = await admin.categoria_times.findMany({
    where: { categoria_id: categoriaId },
    include: { grupos: { select: { nome: true } } },
  });
  // `grupos.nome` é char(2) e volta preenchido com espaço ("A "); o
  // código de produção já apara, e aqui o teste lê o valor cru
  const grupoDe = new Map(
    vinculos.map((v) => [v.time_id, v.grupos?.nome.trim() ?? null]),
  );
  return jogos.map((j) => ({
    rodada: j.rodada,
    grupoDoJogo: j.grupo_id,
    mandante: j.mandante_id!,
    visitante: j.visitante_id!,
    grupoMandante: grupoDe.get(j.mandante_id!) ?? null,
    grupoVisitante: grupoDe.get(j.visitante_id!) ?? null,
  }));
}

before(async () => {
  admin = new PrismaClient({
    adapter: new PrismaPg((process.env.DIRECT_URL ?? process.env.DATABASE_URL) as string),
  });
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', 'localhost');

  const login = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@apitofut.com', senha: 'demo' }),
  });
  token = ((await login.json()) as any).token;

  doisGrupos = await categoriaCom('Dois', 2, 8);
  tresGrupos = await categoriaCom('Tres', 3, 6);
});

after(async () => {
  await admin.categorias.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.times.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.$disconnect();
  await app.close();
});

describe('dentro do grupo — o que sempre existiu', () => {
  test('sem pedir nada, continua todos contra todos no próprio grupo', async () => {
    const r = await api(`/painel/categorias/${doisGrupos}/tabela`, 'POST', {
      simples: true,
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    // 2 grupos de 4: C(4,2) = 6 jogos cada
    assert.equal(r.corpo.jogos.faseDeGrupos, 12);

    const jogos = await jogosDeGrupo(doisGrupos);
    assert.ok(
      jogos.every((j) => j.grupoMandante === j.grupoVisitante),
      'no modo normal ninguém cruza de grupo',
    );
    assert.ok(
      jogos.every((j) => j.grupoDoJogo !== null),
      'e o jogo pertence ao grupo em que acontece',
    );
  });
});

describe('grupo contra grupo', () => {
  test('8 equipes em 2 grupos: 16 confrontos, em 4 rodadas', async () => {
    const r = await api(`/painel/categorias/${doisGrupos}/tabela`, 'POST', {
      simples: true,
      substituir: true,
      confronto: 'cruzado',
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    assert.equal(r.corpo.jogos.faseDeGrupos, 16, '4 × 4');

    const jogos = await jogosDeGrupo(doisGrupos);
    assert.equal(new Set(jogos.map((j) => j.rodada)).size, 4);
  });

  test('ninguém enfrenta o próprio grupo', async () => {
    const jogos = await jogosDeGrupo(doisGrupos);
    for (const j of jogos) {
      assert.notEqual(
        j.grupoMandante,
        j.grupoVisitante,
        `${j.grupoMandante} × ${j.grupoVisitante} é confronto interno`,
      );
    }
  });

  test('ninguém joga duas vezes na mesma rodada', async () => {
    const jogos = await jogosDeGrupo(doisGrupos);
    const porRodada = new Map<number, string[]>();
    for (const j of jogos) {
      const lista = porRodada.get(j.rodada!) ?? [];
      lista.push(j.mandante, j.visitante);
      porRodada.set(j.rodada!, lista);
    }
    for (const [rodada, ids] of porRodada) {
      assert.equal(new Set(ids).size, ids.length, `equipe repetida na rodada ${rodada}`);
    }
  });

  test('o jogo cruzado não pertence a grupo nenhum', async () => {
    const jogos = await jogosDeGrupo(doisGrupos);
    assert.ok(
      jogos.every((j) => j.grupoDoJogo === null),
      'eleger um dos dois grupos poria o rótulo errado em metade da tabela',
    );
  });

  test('mas as equipes continuam cada uma no seu grupo', async () => {
    const vinculos = await admin.categoria_times.findMany({
      where: { categoria_id: doisGrupos },
      include: { grupos: { select: { nome: true } } },
    });
    const porGrupo = new Map<string, number>();
    for (const v of vinculos) {
      const g = v.grupos?.nome.trim() ?? '—';
      porGrupo.set(g, (porGrupo.get(g) ?? 0) + 1);
    }
    assert.deepEqual([...porGrupo.entries()].sort(), [
      ['A', 4],
      ['B', 4],
    ]);
  });

  test('e a classificação continua separada por grupo', async () => {
    const r = await api(`/painel/categorias/${doisGrupos}/classificacao`);
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    const nomes = r.corpo.grupos.map((g: any) => g.grupo).sort();
    assert.deepEqual(nomes, ['A', 'B']);
    assert.equal(r.corpo.grupos[0].times.length, 4);
  });
});

describe('três grupos — quem enfrenta quem é escolha do organizador', () => {
  test('o padrão cobre todos: A×B e C×A', async () => {
    const r = await api(`/painel/categorias/${tresGrupos}/tabela`, 'POST', {
      simples: true,
      confronto: 'cruzado',
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));

    const jogos = await jogosDeGrupo(tresGrupos);
    const grupos = new Set(jogos.flatMap((j) => [j.grupoMandante, j.grupoVisitante]));
    assert.deepEqual([...grupos].sort(), ['A', 'B', 'C'], 'nenhum grupo de fora');
  });

  test('cruzamentos que compartilham grupo não põem ninguém em campo duas vezes', async () => {
    const jogos = await jogosDeGrupo(tresGrupos);
    const porRodada = new Map<number, string[]>();
    for (const j of jogos) {
      const lista = porRodada.get(j.rodada!) ?? [];
      lista.push(j.mandante, j.visitante);
      porRodada.set(j.rodada!, lista);
    }
    for (const [rodada, ids] of porRodada) {
      assert.equal(new Set(ids).size, ids.length, `equipe repetida na rodada ${rodada}`);
    }
  });

  test('grupo de fora é recusado, com o nome dele na mensagem', async () => {
    const r = await api(`/painel/categorias/${tresGrupos}/tabela`, 'POST', {
      simples: true,
      substituir: true,
      confronto: 'cruzado',
      cruzamentos: [[0, 1]], // C fica sem jogo
    });
    assert.equal(r.code, 400, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /grupo C/i);
    assert.match(r.corpo.message, /sem jogo/i);
  });

  test('grupo contra si mesmo é recusado', async () => {
    const r = await api(`/painel/categorias/${tresGrupos}/tabela`, 'POST', {
      simples: true,
      substituir: true,
      confronto: 'cruzado',
      cruzamentos: [[0, 0]],
    });
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /a si mesmo/i);
  });

  test('índice fora da faixa é recusado', async () => {
    const r = await api(`/painel/categorias/${tresGrupos}/tabela`, 'POST', {
      simples: true,
      substituir: true,
      confronto: 'cruzado',
      cruzamentos: [[0, 9]],
    });
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /3 grupo/);
  });

  test('A×B e B×A são o mesmo cruzamento, não dois', async () => {
    const r = await api(`/painel/categorias/${tresGrupos}/tabela`, 'POST', {
      simples: true,
      substituir: true,
      confronto: 'cruzado',
      cruzamentos: [
        [0, 1],
        [1, 0],
        [2, 0],
      ],
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    // 2 equipes por grupo: A×B = 4 e C×A = 4. Sem a deduplicação seriam 12
    assert.equal(r.corpo.jogos.faseDeGrupos, 8);
  });
});

describe('o modo cruzado só existe onde há mais de um grupo', () => {
  test('categoria de grupo único ignora o pedido, em vez de falhar', async () => {
    const unica = await categoriaCom('Unica', 1, 4);
    const r = await api(`/painel/categorias/${unica}/tabela`, 'POST', {
      simples: true,
      confronto: 'cruzado',
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    assert.equal(r.corpo.jogos.faseDeGrupos, 6, 'volta a ser todos contra todos');
  });
});
