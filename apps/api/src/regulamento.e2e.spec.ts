import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { AppModule } from './app.module';

/**
 * Regulamento da competição (RF003), depois da criação.
 *
 * O wizard perguntava o regulamento ao criar o campeonato e nunca mais —
 * e regulamento é justamente o texto que muda: a liga publica, a
 * arbitragem aponta um furo, o artigo é reescrito na semana seguinte.
 * Sem esta porta a única saída era recriar a competição inteira.
 *
 * O que precisa ficar de pé:
 *
 *  • o que o painel grava é o que o portal público mostra — são caminhos
 *    diferentes (`painel.controller` e `competicoes.service`), e divergir
 *    seria o organizador corrigir um artigo que o público continua lendo
 *    errado;
 *  • texto em branco vira `null`, não string de espaços: o portal testa
 *    `c.regulamento &&` para decidir se desenha a seção, e espaços
 *    deixariam no ar um título "Regulamento" com nada embaixo;
 *  • competição de outra organização não é alcançável.
 *
 * Exige docker compose up -d.
 */

try {
  process.loadEnvFile();
} catch {
  /* variáveis já exportadas */
}

const sufixo = randomUUID().slice(0, 8);

let app: INestApplication;
let base: string;
let db: PrismaClient;
let token: string;
let competicaoId: string;
let slug: string;

async function req(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown; token?: string } = {},
) {
  const r = await fetch(`${base}${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opcoes.token ? { Authorization: `Bearer ${opcoes.token}` } : {}),
    },
    body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
  });
  return { code: r.status, corpo: (await r.json().catch(() => null)) as any };
}

const definir = (regulamento: unknown, alvo = competicaoId) =>
  req(`/painel/competicoes/${alvo}/regulamento`, {
    metodo: 'PUT',
    token,
    corpo: { regulamento },
  });

/** O que a Visão geral do painel lê — é de lá que o campo é preenchido. */
async function noPainel() {
  const r = await req('/painel/competicoes', { token });
  return r.corpo.find((c: any) => c.id === competicaoId);
}

/** O que o portal público entrega. */
const noPortal = () => req(`/competicoes/${slug}`);

before(async () => {
  db = new PrismaClient({
    adapter: new PrismaPg(
      (process.env.DIRECT_URL ?? process.env.DATABASE_URL) as string,
    ),
  });
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', 'localhost');

  token = (
    await req('/auth/login', {
      metodo: 'POST',
      corpo: { email: 'demo@apitofut.com', senha: 'demo' },
    })
  ).corpo.token;

  const comp = await db.competicoes.create({
    data: {
      nome: `E2E Regulamento ${sufixo}`,
      slug: `e2e-regulamento-${sufixo}`,
      organizacao_id: '11111111-1111-1111-1111-111111111111',
      criado_por: 'aaaaaaaa-0000-0000-0000-000000000001',
      data_inicio: new Date('2026-09-01'),
      estado: 'MG',
      cidade: 'Belo Horizonte',
      // publicada: é o único jeito de conferir que o texto chega ao portal
      status: 'publicada',
      regulamento: 'Art. 1º — texto antigo.',
    },
  });
  competicaoId = comp.id;
  slug = comp.slug;
});

after(async () => {
  await db.competicoes.deleteMany({
    where: { nome: { startsWith: 'E2E Regulamento' } },
  });
  await app.close();
  await db.$disconnect();
});

describe('regulamento depois da criação', () => {
  test('a Visão geral recebe o que já estava gravado', async () => {
    const c = await noPainel();
    assert.equal(c.regulamento, 'Art. 1º — texto antigo.');
  });

  test('alterar grava, e o portal público passa a mostrar o novo texto', async () => {
    const novo = 'Art. 1º — texto novo.\nArt. 2º — com quebra de linha.';
    const r = await definir(novo);
    assert.equal(r.code, 200);
    assert.equal(r.corpo.regulamento, novo);

    assert.equal((await noPainel()).regulamento, novo, 'painel');
    assert.equal((await noPortal()).corpo.regulamento, novo, 'portal');
  });

  test('a quebra de linha sobrevive à ida e à volta', async () => {
    // o portal renderiza com `white-space: pre-wrap`: normalizar o texto
    // aqui transformaria um regulamento em artigo de parágrafo único
    const guardado = (await noPortal()).corpo.regulamento as string;
    assert.equal(guardado.split('\n').length, 2);
  });

  test('texto em branco vira null — a seção some do portal', async () => {
    for (const vazio of ['', '   \n  ', null]) {
      const r = await definir(vazio);
      assert.equal(r.code, 200, JSON.stringify(vazio));
      assert.equal(r.corpo.regulamento, null, JSON.stringify(vazio));
      assert.equal((await noPortal()).corpo.regulamento, null);
    }
  });

  test('as pontas são aparadas, o miolo não', async () => {
    const r = await definir('  Art. 1º — com   espaços no meio.  ');
    assert.equal(r.corpo.regulamento, 'Art. 1º — com   espaços no meio.');
  });

  test('o que não é texto responde 400', async () => {
    for (const ruim of [42, true, { art: 1 }, ['a']]) {
      const r = await definir(ruim);
      assert.equal(r.code, 400, JSON.stringify(ruim));
      assert.match(r.corpo.message, /texto/i);
    }
  });

  test('arquivo inteiro colado por engano responde 400 com saída', async () => {
    const r = await definir('x'.repeat(60_001));
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /60\.000/);
    assert.match(r.corpo.message, /PDF/i);

    // e o limite não é uma casa antes: 60.000 passa
    const noLimite = await definir('y'.repeat(60_000));
    assert.equal(noLimite.code, 200);
    assert.equal((noLimite.corpo.regulamento as string).length, 60_000);
  });

  test('competição de outra organização não é alcançável', async () => {
    const alheia = await db.competicoes.create({
      data: {
        nome: 'E2E Regulamento Alheia',
        slug: `e2e-regulamento-alheia-${sufixo}`,
        organizacao_id: '22222222-2222-2222-2222-222222222222',
        criado_por: 'aaaaaaaa-0000-0000-0000-000000000002',
        data_inicio: new Date('2026-09-01'),
        estado: 'MG',
        cidade: 'Belo Horizonte',
        regulamento: 'Regulamento de outro organizador.',
      },
    });

    // sob RLS ela nem existe para este token: 404, não 403
    const r = await definir('tentativa', alheia.id);
    assert.equal(r.code, 404);

    const intacto = await db.competicoes.findUniqueOrThrow({
      where: { id: alheia.id },
    });
    assert.equal(intacto.regulamento, 'Regulamento de outro organizador.');
  });

  test('sem token não entra', async () => {
    const r = await req(`/painel/competicoes/${competicaoId}/regulamento`, {
      metodo: 'PUT',
      corpo: { regulamento: 'anônimo' },
    });
    assert.equal(r.code, 401);
  });
});
