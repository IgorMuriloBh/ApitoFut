import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { AppModule } from './app.module';

/**
 * Cardápios (RF035, migration 34). Exige docker compose up -d.
 *
 * O que este arquivo existe para proteger:
 *
 *  1. **a cascata.** Cardápio do evento → padrão da conta → catálogo
 *     inteiro. É o pedido do cliente: evento sem cardápio escolhido não
 *     pode ficar sem nada para vender;
 *  2. **o preço redefinido**, que vem RESOLVIDO do banco — ninguém
 *     adiante precisa lembrar de um COALESCE para cobrar certo;
 *  3. **um padrão por conta**, com a troca sendo substituição;
 *  4. **produto de outra organização não entra**, que a FK deixaria
 *     passar porque roda como dona da tabela.
 */

try {
  process.loadEnvFile();
} catch {
  /* variáveis já exportadas */
}

const PREFIXO = 'E2E Cardapio';

let app: INestApplication;
let base: string;
let admin: PrismaClient;
let token: string;
let organizacaoId: string;
let cerveja: string;
let agua: string;
let espetinho: string;
let barDaFinal: string;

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

const nomes = (lista: any[]) => lista.map((i: any) => i.nome).sort();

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
  const sessao = (await login.json()) as any;
  token = sessao.token;
  organizacaoId = sessao.usuario.organizacaoId ?? sessao.usuario.organizacao?.id;

  const criar = async (grupo: string, nome: string, preco: number) => {
    const r = await api('/painel/produtos', 'POST', {
      grupo: `${PREFIXO} ${grupo}`,
      nome: `${PREFIXO} ${nome}`,
      precoCentavos: preco,
    });
    return r.corpo.id as string;
  };

  cerveja = await criar('Bebida', 'Cerveja', 800);
  agua = await criar('Bebida', 'Agua', 300);
  espetinho = await criar('Comida', 'Espetinho', 1_500);
});

after(async () => {
  await admin.cardapios.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.produtos.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.$disconnect();
  await app.close();
});

describe('a cascata de resolução', () => {
  test('sem cardápio nenhum, o catálogo inteiro é o cardápio', async () => {
    const r = await api('/painel/cardapios/efetivo');
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.origem, 'catalogo');

    const meus = r.corpo.itens.filter((i: any) => i.nome.startsWith(PREFIXO));
    assert.equal(meus.length, 3, 'os três produtos ativos da conta');
  });
});

describe('montar um cardápio', () => {
  test('cria e marca como padrão', async () => {
    const r = await api('/painel/cardapios', 'POST', {
      nome: `${PREFIXO} Bar da final`,
      descricao: 'O bar do jogo decisivo',
      padrao: true,
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));
    assert.equal(r.corpo.padrao, true);
    barDaFinal = r.corpo.id;
  });

  test('nome repetido é recusado, sem acento e sem caixa', async () => {
    const r = await api('/painel/cardapios', 'POST', {
      nome: `${PREFIXO} BAR DA FINAL`,
    });
    assert.equal(r.code, 409, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /já existe/i);
  });

  test('vincula produtos, redefinindo o preço de um deles', async () => {
    const r = await api(`/painel/cardapios/${barDaFinal}/itens`, 'PUT', {
      itens: [
        // a cerveja custa R$ 12 nesta ocasião, não os R$ 8 do catálogo
        { produtoId: cerveja, precoCentavos: 1_200, ordem: 0 },
        // a água segue o catálogo: preço nulo
        { produtoId: agua, ordem: 1 },
      ],
    });
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.itens, 2);
  });

  test('a tela vê o preço do catálogo ao lado do redefinido', async () => {
    const r = await api(`/painel/cardapios/${barDaFinal}`);
    const item = r.corpo.itens.find((i: any) => i.produtoId === cerveja);
    assert.equal(item.precoDoCatalogo, 800);
    assert.equal(item.precoCentavos, 1_200);
    assert.equal(item.precoEfetivo, 1_200);

    const semRedefinir = r.corpo.itens.find((i: any) => i.produtoId === agua);
    assert.equal(semRedefinir.precoCentavos, null, 'vazio = siga o catálogo');
    assert.equal(semRedefinir.precoEfetivo, 300);
  });

  test('o catálogo vem junto, para escolher o que entra', async () => {
    const r = await api(`/painel/cardapios/${barDaFinal}`);
    const meus = r.corpo.catalogo.filter((p: any) => p.nome.startsWith(PREFIXO));
    assert.equal(meus.length, 3);
  });
});

describe('o cardápio padrão passa a mandar', () => {
  test('o efetivo deixa de ser o catálogo', async () => {
    const r = await api('/painel/cardapios/efetivo');
    assert.equal(r.corpo.origem, 'padrao');

    const meus = r.corpo.itens.filter((i: any) => i.nome.startsWith(PREFIXO));
    assert.deepEqual(nomes(meus), [`${PREFIXO} Agua`, `${PREFIXO} Cerveja`]);
    assert.ok(
      !meus.some((i: any) => i.nome.endsWith('Espetinho')),
      'o espetinho não está neste cardápio',
    );
  });

  test('e o preço vem RESOLVIDO, sem ninguém precisar lembrar do COALESCE', async () => {
    const r = await api('/painel/cardapios/efetivo');
    const c = r.corpo.itens.find((i: any) => i.nome.endsWith('Cerveja'));
    const a = r.corpo.itens.find((i: any) => i.nome.endsWith('Agua'));
    assert.equal(c.precoCentavos, 1_200, 'o preço do cardápio');
    assert.equal(a.precoCentavos, 300, 'o preço do catálogo');
  });

  test('pedir um cardápio pelo id passa por cima do padrão', async () => {
    const outro = await api('/painel/cardapios', 'POST', {
      nome: `${PREFIXO} Cantina`,
    });
    await api(`/painel/cardapios/${outro.corpo.id}/itens`, 'PUT', {
      itens: [{ produtoId: espetinho }],
    });

    const r = await api(`/painel/cardapios/efetivo?cardapioId=${outro.corpo.id}`);
    assert.equal(r.corpo.origem, 'cardapio');
    const meus = r.corpo.itens.filter((i: any) => i.nome.startsWith(PREFIXO));
    assert.deepEqual(nomes(meus), [`${PREFIXO} Espetinho`]);
  });
});

describe('o que o banco não deixa passar', () => {
  test('dois padrões na mesma conta: marcar um desmarca o outro', async () => {
    const cantina = (await api('/painel/cardapios')).corpo.find(
      (c: any) => c.nome === `${PREFIXO} Cantina`,
    );

    const r = await api('/painel/cardapios', 'POST', {
      id: cantina.id,
      nome: cantina.nome,
      padrao: true,
    });
    assert.equal(r.code, 201, JSON.stringify(r.corpo));

    const lista = (await api('/painel/cardapios')).corpo.filter(
      (c: any) => c.nome.startsWith(PREFIXO) && c.padrao,
    );
    assert.equal(lista.length, 1, 'só um padrão por conta');
    assert.equal(lista[0].id, cantina.id, 'e é o que acabou de ser marcado');

    // devolve o padrão para o Bar da final, que o resto do arquivo usa
    await api('/painel/cardapios', 'POST', {
      id: barDaFinal,
      nome: `${PREFIXO} Bar da final`,
      padrao: true,
    });
  });

  test('produto de outra organização é recusado pelo gatilho', async () => {
    const outraOrg = await admin.organizacoes.findFirst({
      where: { id: { not: organizacaoId } },
      select: { id: true },
    });
    if (!outraOrg) return; // base com uma organização só

    const intruso = await admin.produtos.create({
      data: {
        organizacao_id: outraOrg.id,
        grupo: `${PREFIXO} Bebida`,
        nome: `${PREFIXO} Refri alheio`,
        preco_centavos: 500,
      },
    });

    const r = await api(`/painel/cardapios/${barDaFinal}/itens`, 'PUT', {
      itens: [{ produtoId: intruso.id }],
    });
    assert.ok(r.code >= 400, 'o RLS não barra sozinho: quem barra é o gatilho');

    // e o cardápio não ficou pela metade
    const depois = await api(`/painel/cardapios/${barDaFinal}`);
    assert.equal(depois.corpo.itens.length, 2, 'a transação inteira voltou');
  });

  test('o mesmo produto duas vezes no pedido', async () => {
    const r = await api(`/painel/cardapios/${barDaFinal}/itens`, 'PUT', {
      itens: [
        { produtoId: cerveja },
        { produtoId: cerveja, precoCentavos: 100 },
      ],
    });
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /duas vezes/i);
  });

  test('preço negativo', async () => {
    const r = await api(`/painel/cardapios/${barDaFinal}/itens`, 'PUT', {
      itens: [{ produtoId: cerveja, precoCentavos: -1 }],
    });
    assert.equal(r.code, 400);
  });

  test('cardápio sem nome', async () => {
    const r = await api('/painel/cardapios', 'POST', { nome: '   ' });
    assert.equal(r.code, 400);
  });
});

describe('apagar o cardápio', () => {
  test('leva os itens junto e não toca no catálogo', async () => {
    const descartavel = await api('/painel/cardapios', 'POST', {
      nome: `${PREFIXO} Descartavel`,
    });
    await api(`/painel/cardapios/${descartavel.corpo.id}/itens`, 'PUT', {
      itens: [{ produtoId: cerveja }],
    });

    const r = await api(`/painel/cardapios/${descartavel.corpo.id}`, 'DELETE');
    assert.equal(r.code, 200, JSON.stringify(r.corpo));

    const orfaos = await admin.cardapio_itens.count({
      where: { cardapio_id: descartavel.corpo.id },
    });
    assert.equal(orfaos, 0, 'os itens caem por cascata');

    const produto = await admin.produtos.findUnique({ where: { id: cerveja } });
    assert.ok(produto, 'o produto do catálogo continua lá');
  });

  test('tirar o produto do catálogo tira do cardápio', async () => {
    // o cardápio é o presente; quem guarda o passado é o lote vendido,
    // cuja FK é SET NULL justamente para a venda sobreviver
    const efemero = await api('/painel/produtos', 'POST', {
      grupo: `${PREFIXO} Bebida`,
      nome: `${PREFIXO} Suco`,
      precoCentavos: 600,
    });
    await api(`/painel/cardapios/${barDaFinal}/itens`, 'PUT', {
      itens: [
        { produtoId: cerveja, precoCentavos: 1_200 },
        { produtoId: agua },
        { produtoId: efemero.corpo.id },
      ],
    });

    await api(`/painel/produtos/${efemero.corpo.id}`, 'DELETE');

    const r = await api(`/painel/cardapios/${barDaFinal}`);
    assert.equal(r.corpo.itens.length, 2);
    assert.ok(!r.corpo.itens.some((i: any) => i.nome.endsWith('Suco')));
  });
});
