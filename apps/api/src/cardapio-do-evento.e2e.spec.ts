import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { AppModule } from './app.module';

/**
 * O cardápio aplicado ao evento (RF035, migration 35). Exige docker.
 *
 * O que este arquivo existe para proteger:
 *
 *  1. **lote vendido não muda de preço.** Quem comprou a R$ 8 comprou a
 *     R$ 8, e o relatório daquele evento precisa continuar dizendo R$ 8;
 *  2. **item vendido que sai do cardápio é desativado, não apagado** —
 *     apagar levaria a venda junto;
 *  3. **lote criado à mão nunca é tocado** pela aplicação;
 *  4. **a chave geral vale no checkout**, porque espelha no `ativo` —
 *     e lote inativo já era recusado desde a migration 24.
 */

try {
  process.loadEnvFile();
} catch {
  /* variáveis já exportadas */
}

const PREFIXO = 'E2E CardEvento';

let app: INestApplication;
let base: string;
let admin: PrismaClient;
let token: string;
let eventoId: string;
let cardapioId: string;
let cerveja: string;
let agua: string;
let espetinho: string;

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

/** Os lotes de ficha do evento, por nome. */
async function fichas() {
  const r = await api(`/painel/eventos/${eventoId}`);
  const porNome = new Map<string, any>();
  for (const l of r.corpo.lotes.filter((x: any) => x.especie === 'ficha')) {
    porNome.set(l.nome, l);
  }
  return porNome;
}

const hoje = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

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

  const produto = async (grupo: string, nome: string, preco: number) =>
    (
      await api('/painel/produtos', 'POST', {
        grupo: `${PREFIXO} ${grupo}`,
        nome: `${PREFIXO} ${nome}`,
        precoCentavos: preco,
      })
    ).corpo.id as string;

  cerveja = await produto('Bebida', 'Cerveja', 800);
  agua = await produto('Bebida', 'Agua', 300);
  espetinho = await produto('Comida', 'Espetinho', 1_500);

  cardapioId = (
    await api('/painel/cardapios', 'POST', { nome: `${PREFIXO} Bar` })
  ).corpo.id;

  await api(`/painel/cardapios/${cardapioId}/itens`, 'PUT', {
    itens: [
      // a cerveja custa R$ 12 neste cardápio, não os R$ 8 do catálogo
      { produtoId: cerveja, precoCentavos: 1_200, ordem: 0 },
      { produtoId: agua, ordem: 1 },
      { produtoId: espetinho, ordem: 2 },
    ],
  });

  eventoId = (
    await api('/painel/eventos', 'POST', {
      nome: `${PREFIXO} Festa`,
      dataInicio: hoje,
      estado: 'MG',
      cidade: 'Belo Horizonte',
    })
  ).corpo.id;
});

after(async () => {
  const pedidos = await admin.pedidos.findMany({
    where: { evento_id: eventoId },
    select: { id: true },
  });
  await admin.ingresso_checkins.deleteMany({
    where: { ingressos: { pedido_id: { in: pedidos.map((p) => p.id) } } },
  });
  await admin.pedidos.deleteMany({ where: { evento_id: eventoId } });
  await admin.eventos.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.cardapios.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.produtos.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.$disconnect();
  await app.close();
});

describe('aplicar o cardápio', () => {
  test('o evento nasce sem vender produtos', async () => {
    const r = await api(`/painel/eventos/${eventoId}`);
    assert.equal(r.corpo.vendeProdutos, false);
    assert.equal(r.corpo.cardapio, null);
    assert.equal(r.corpo.lotes.length, 0);
  });

  test('a tela recebe os cardápios da conta para escolher', async () => {
    const r = await api(`/painel/eventos/${eventoId}`);
    assert.ok(
      r.corpo.cardapiosDaConta.some((c: any) => c.id === cardapioId),
      'sem isto o seletor apareceria vazio',
    );
  });

  test('ligar a venda com um cardápio cria os lotes de ficha', async () => {
    const r = await api(`/painel/eventos/${eventoId}`, 'PATCH', {
      vendeProdutos: true,
      cardapioId,
    });
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.cardapio.criados, 3);

    const lotes = await fichas();
    assert.equal(lotes.size, 3);
    assert.equal(
      lotes.get(`${PREFIXO} Cerveja`).precoCentavos,
      1_200,
      'o preço do cardápio, não o do catálogo',
    );
    assert.equal(lotes.get(`${PREFIXO} Agua`).precoCentavos, 300);
  });

  test('reaplicar não duplica nada', async () => {
    const r = await api(`/painel/eventos/${eventoId}/cardapio`, 'POST');
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    assert.deepEqual(
      { c: r.corpo.criados, a: r.corpo.atualizados, r: r.corpo.removidos },
      { c: 0, a: 0, r: 0 },
    );
    assert.equal((await fichas()).size, 3);
  });

  test('o lote criado à mão não é tocado', async () => {
    await api(`/painel/eventos/${eventoId}/lotes`, 'POST', {
      nome: `${PREFIXO} Entrada`,
      precoCentavos: 2_000,
    });
    await api(`/painel/eventos/${eventoId}/cardapio`, 'POST');

    const r = await api(`/painel/eventos/${eventoId}`);
    assert.ok(
      r.corpo.lotes.some((l: any) => l.nome === `${PREFIXO} Entrada`),
      'o ingresso de entrada sobreviveu à aplicação',
    );
  });
});

describe('o que a aplicação preserva', () => {
  test('vende uma cerveja e muda o cardápio inteiro', async () => {
    const venda = await api(`/painel/eventos/${eventoId}/pedidos`, 'POST', {
      compradorNome: 'Cliente',
      compradorEmail: 'cliente@example.com',
      itens: [
        {
          loteId: (await fichas()).get(`${PREFIXO} Cerveja`).id,
          quantidade: 1,
        },
      ],
    });
    assert.equal(venda.code, 201, JSON.stringify(venda.corpo));

    // cerveja sobe para R$ 15, água para R$ 4, espetinho sai do cardápio
    await api(`/painel/cardapios/${cardapioId}/itens`, 'PUT', {
      itens: [
        { produtoId: cerveja, precoCentavos: 1_500, ordem: 0 },
        { produtoId: agua, precoCentavos: 400, ordem: 1 },
      ],
    });

    const r = await api(`/painel/eventos/${eventoId}/cardapio`, 'POST');
    assert.equal(r.corpo.atualizados, 1, 'só a água, que não foi vendida');
    assert.equal(r.corpo.preservados, 1, 'a cerveja, que já tem venda');
    assert.equal(r.corpo.removidos, 1, 'o espetinho, que saiu sem ter vendido');
  });

  test('a cerveja vendida continua a R$ 12,00', async () => {
    const lotes = await fichas();
    assert.equal(
      lotes.get(`${PREFIXO} Cerveja`).precoCentavos,
      1_200,
      'quem comprou a R$ 12 comprou a R$ 12',
    );
    assert.equal(lotes.get(`${PREFIXO} Agua`).precoCentavos, 400);
    assert.ok(!lotes.has(`${PREFIXO} Espetinho`));
  });

  test('item vendido que sai do cardápio é DESATIVADO, não apagado', async () => {
    await api(`/painel/cardapios/${cardapioId}/itens`, 'PUT', {
      itens: [{ produtoId: agua, precoCentavos: 400 }],
    });
    const r = await api(`/painel/eventos/${eventoId}/cardapio`, 'POST');
    assert.equal(r.corpo.desativados, 1);

    const lotes = await fichas();
    const vendida = lotes.get(`${PREFIXO} Cerveja`);
    assert.ok(vendida, 'o lote continua existindo — a venda depende dele');
    assert.equal(vendida.ativo, false);
    assert.equal(vendida.vendidos, 1);
  });
});

describe('a chave geral', () => {
  test('desligar desativa os lotes do cardápio', async () => {
    await api(`/painel/eventos/${eventoId}`, 'PATCH', { vendeProdutos: false });

    const lotes = await fichas();
    assert.ok(
      [...lotes.values()].every((l) => !l.ativo),
      'nenhuma ficha à venda',
    );
  });

  test('e não toca no lote criado à mão', async () => {
    const r = await api(`/painel/eventos/${eventoId}`);
    const entrada = r.corpo.lotes.find(
      (l: any) => l.nome === `${PREFIXO} Entrada`,
    );
    assert.equal(entrada.ativo, true, 'a entrada não é do cardápio');
  });

  test('a página pública deixa de oferecer produto', async () => {
    await api(`/painel/eventos/${eventoId}`, 'PATCH', { status: 'publicado' });

    const evento = await admin.eventos.findUniqueOrThrow({
      where: { id: eventoId },
      select: { slug: true },
    });
    const r = await fetch(`${base}/eventos/${evento.slug}`);
    const corpo = (await r.json()) as any;

    assert.equal(corpo.vendeProdutos, false);
    assert.equal(
      corpo.lotes.filter((l: any) => l.especie === 'ficha').length,
      0,
      'lote inativo não vai para a página',
    );
  });

  test('religar devolve as fichas à venda', async () => {
    await api(`/painel/eventos/${eventoId}`, 'PATCH', { vendeProdutos: true });
    const lotes = await fichas();
    assert.ok(
      [...lotes.values()].some((l) => l.ativo),
      'a chave geral religa o que ela desligou',
    );
  });
});

describe('o que o banco recusa', () => {
  test('cardápio de outra organização', async () => {
    const meu = await admin.cardapios.findUniqueOrThrow({
      where: { id: cardapioId },
      select: { organizacao_id: true },
    });
    const outraOrg = await admin.organizacoes.findFirst({
      where: { id: { not: meu.organizacao_id } },
      select: { id: true },
    });
    if (!outraOrg) return; // base com uma organização só

    const alheio = await admin.cardapios.create({
      data: { organizacao_id: outraOrg.id, nome: `${PREFIXO} Alheio` },
    });

    const r = await api(`/painel/eventos/${eventoId}`, 'PATCH', {
      cardapioId: alheio.id,
    });
    assert.ok(r.code >= 400, 'o RLS não barra sozinho: quem barra é o gatilho');
  });

  test('reaplicar num evento que não vende produtos', async () => {
    const outro = (
      await api('/painel/eventos', 'POST', {
        nome: `${PREFIXO} Sem produtos`,
        dataInicio: hoje,
        estado: 'MG',
        cidade: 'Belo Horizonte',
      })
    ).corpo.id;

    const r = await api(`/painel/eventos/${outro}/cardapio`, 'POST');
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /não vende produtos/i);
  });
});

describe('sem cardápio escolhido, vale a cascata', () => {
  test('o evento sem cardápio usa o padrão da conta', async () => {
    await api('/painel/cardapios', 'POST', {
      id: cardapioId,
      nome: `${PREFIXO} Bar`,
      padrao: true,
    });
    await api(`/painel/cardapios/${cardapioId}/itens`, 'PUT', {
      itens: [{ produtoId: agua, precoCentavos: 400 }],
    });

    const novo = (
      await api('/painel/eventos', 'POST', {
        nome: `${PREFIXO} Cascata`,
        dataInicio: hoje,
        estado: 'MG',
        cidade: 'Belo Horizonte',
      })
    ).corpo.id;

    // liga a venda SEM escolher cardápio
    const r = await api(`/painel/eventos/${novo}`, 'PATCH', {
      vendeProdutos: true,
    });
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    assert.ok(r.corpo.cardapio.criados >= 1, 'o padrão da conta foi aplicado');

    const detalhe = await api(`/painel/eventos/${novo}`);
    const fichasDele = detalhe.corpo.lotes.filter(
      (l: any) => l.especie === 'ficha',
    );
    assert.ok(
      fichasDele.some((l: any) => l.nome === `${PREFIXO} Agua`),
      'veio do cardápio padrão',
    );
  });
});
