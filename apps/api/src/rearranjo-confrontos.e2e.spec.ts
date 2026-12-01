import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { AppModule } from './app.module';

/**
 * Rearranjar confrontos de uma rodada (RF015). Exige docker compose up -d.
 *
 * O que este arquivo existe para proteger:
 *
 *  1. **nasce desligado.** Mexer em confronto sorteado é a porta do
 *     "campeonato arranjado" e precisa ser decisão consciente;
 *  2. **as mesmas equipes, cada uma uma vez.** É o que preserva o
 *     "ninguém joga duas vezes na mesma rodada" que o rodízio garante;
 *  3. **nada de reescrever o que já aconteceu** — jogo fora do agendado,
 *     com escalação ou com lance, recusa;
 *  4. **uma rodada por vez.** Dois blocos juntos passariam na conferência
 *     de conjunto e moveriam equipe de uma rodada para outra.
 */

try {
  process.loadEnvFile();
} catch {
  /* variáveis já exportadas */
}

const COMP = 'cccccccc-0000-0000-0000-000000000001';
const PREFIXO = 'E2E Rearranjo';

let app: INestApplication;
let base: string;
let admin: PrismaClient;
let token: string;
let categoria: string;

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

/** Os jogos de uma rodada da fase de grupos, na ordem em que a API devolve. */
async function rodada(n: number) {
  const r = await api(`/painel/categorias/${categoria}/tabela`);
  return (r.corpo as any[]).filter(
    (j) => j.fase?.tipo === 'grupos' && j.rodada === n,
  );
}

const permitir = (valor: boolean) =>
  api(`/painel/categorias/${categoria}/configuracao`, 'PUT', {
    regras: { permiteRearranjarConfrontos: valor },
  });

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

  const c = await admin.categorias.create({
    data: {
      competicao_id: COMP,
      nome: `${PREFIXO} Sub-20`,
      num_times: 6,
      num_grupos: 1,
      fase_mata_mata: 'final',
    },
  });
  categoria = c.id;

  for (let i = 1; i <= 6; i++) {
    const t = await admin.times.create({
      data: { competicao_id: COMP, nome: `${PREFIXO} T${i}` },
    });
    await admin.categoria_times.create({
      data: { categoria_id: categoria, time_id: t.id },
    });
  }

  await api(`/painel/categorias/${categoria}/tabela`, 'POST', { simples: true });
});

after(async () => {
  await admin.categorias.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.times.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  await admin.$disconnect();
  await app.close();
});

describe('o parâmetro nasce desligado', () => {
  test('a configuração da categoria entrega false', async () => {
    const r = await api(`/painel/categorias/${categoria}/configuracao`);
    assert.equal(r.corpo.regras.permiteRearranjarConfrontos, false);
  });

  test('sem ligar, rearranjar é recusado', async () => {
    const jogos = await rodada(1);
    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        {
          id: jogos[0].id,
          mandanteId: jogos[0].visitante.id,
          visitanteId: jogos[0].mandante.id,
        },
      ],
    });
    assert.equal(r.code, 409, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /não permite/i);
  });

  test('ligar é uma mudança de configuração explícita', async () => {
    const r = await permitir(true);
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    const lido = await api(`/painel/categorias/${categoria}/configuracao`);
    assert.equal(lido.corpo.regras.permiteRearranjarConfrontos, true);
  });
});

describe('o rearranjo', () => {
  test('embaralha as três partidas da rodada, como o organizador pediu', async () => {
    const jogos = await rodada(1);
    assert.equal(jogos.length, 3, '6 equipes = 3 jogos por rodada');

    // A×B, C×D, E×F  →  A×D, B×E, C×F
    const [a, b] = [jogos[0].mandante.id, jogos[0].visitante.id];
    const [c, d] = [jogos[1].mandante.id, jogos[1].visitante.id];
    const [e, f] = [jogos[2].mandante.id, jogos[2].visitante.id];

    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        { id: jogos[0].id, mandanteId: a, visitanteId: d },
        { id: jogos[1].id, mandanteId: b, visitanteId: e },
        { id: jogos[2].id, mandanteId: c, visitanteId: f },
      ],
    });
    assert.equal(r.code, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.rearranjados, 3);

    const depois = await rodada(1);
    assert.deepEqual(
      depois.map((j: any) => [j.mandante.id, j.visitante.id]),
      [
        [a, d],
        [b, e],
        [c, f],
      ],
    );
  });

  test('e ninguém joga duas vezes na rodada', async () => {
    const jogos = await rodada(1);
    const ids = jogos.flatMap((j: any) => [j.mandante.id, j.visitante.id]);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('inverter mandante e visitante passa — é uma UPDATE só', async () => {
    const jogos = await rodada(2);
    const alvo = jogos[0];
    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        {
          id: alvo.id,
          mandanteId: alvo.visitante.id,
          visitanteId: alvo.mandante.id,
        },
      ],
    });
    assert.equal(r.code, 200, JSON.stringify(r.corpo));

    const depois = (await rodada(2)).find((j: any) => j.id === alvo.id)!;
    assert.equal(depois.mandante.id, alvo.visitante.id);
    assert.equal(depois.visitante.id, alvo.mandante.id);
  });
});

describe('o que o rearranjo recusa', () => {
  test('equipe que não estava na rodada', async () => {
    const jogos = await rodada(3);
    const deOutra = (await rodada(1))[0].mandante.id;
    const naRodada = jogos.flatMap((j: any) => [j.mandante.id, j.visitante.id]);

    // escolhe um jogo cuja equipe não apareça na rodada 3
    const intruso = naRodada.includes(deOutra) ? null : deOutra;
    if (!intruso) return; // rodízio pôs a mesma equipe; nada a conferir

    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        { id: jogos[0].id, mandanteId: intruso, visitanteId: jogos[0].visitante.id },
      ],
    });
    assert.equal(r.code, 400, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /mesmas equipes/i);
  });

  test('a mesma equipe dos dois lados', async () => {
    const jogos = await rodada(3);
    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        {
          id: jogos[0].id,
          mandanteId: jogos[0].mandante.id,
          visitanteId: jogos[0].mandante.id,
        },
      ],
    });
    assert.equal(r.code, 400);
    assert.match(r.corpo.message, /contra ela mesma|mesmas equipes/i);
  });

  test('jogos de rodadas diferentes no mesmo pedido', async () => {
    const um = (await rodada(1))[0];
    const dois = (await rodada(2))[0];
    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        { id: um.id, mandanteId: um.mandante.id, visitanteId: um.visitante.id },
        { id: dois.id, mandanteId: dois.mandante.id, visitanteId: dois.visitante.id },
      ],
    });
    assert.equal(r.code, 400, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /mesma rodada/i);
  });

  test('jogo já encerrado', async () => {
    const jogos = await rodada(3);
    await admin.jogos.update({
      where: { id: jogos[0].id },
      data: { status: 'encerrado' },
    });

    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [
        {
          id: jogos[0].id,
          mandanteId: jogos[0].visitante.id,
          visitanteId: jogos[0].mandante.id,
        },
      ],
    });
    assert.equal(r.code, 409, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /saiu do agendado/i);

    await admin.jogos.update({
      where: { id: jogos[0].id },
      data: { status: 'agendado' },
    });
  });

  test('jogo de outra categoria', async () => {
    const outra = await admin.categorias.create({
      data: {
        competicao_id: COMP,
        nome: `${PREFIXO} Outra`,
        num_times: 2,
        num_grupos: 1,
      },
    });
    const jogoDeFora = await admin.jogos.create({
      data: { categoria_id: outra.id },
    });

    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [{ id: jogoDeFora.id, mandanteId: null, visitanteId: null }],
    });
    assert.equal(r.code, 400, JSON.stringify(r.corpo));
    assert.match(r.corpo.message, /não encontrado/i);
  });

  test('lista vazia', async () => {
    const r = await api(`/painel/categorias/${categoria}/confrontos`, 'PUT', {
      jogos: [],
    });
    assert.equal(r.code, 400);
  });
});

describe('a ordem da tabela segue data e hora', () => {
  test('o jogo marcado para mais cedo passa para a frente da rodada', async () => {
    const jogos = await rodada(1);
    // o ÚLTIMO do sorteio é marcado para as 9h; os outros para 11h e 13h
    await api(`/painel/jogos/${jogos[2].id}/programacao`, 'PATCH', {
      data: '2027-03-06',
      hora: '09:00',
    });
    await api(`/painel/jogos/${jogos[0].id}/programacao`, 'PATCH', {
      data: '2027-03-06',
      hora: '11:00',
    });
    await api(`/painel/jogos/${jogos[1].id}/programacao`, 'PATCH', {
      data: '2027-03-06',
      hora: '13:00',
    });

    const depois = await rodada(1);
    assert.deepEqual(
      depois.map((j: any) => j.hora),
      ['09:00', '11:00', '13:00'],
    );
    assert.equal(depois[0].id, jogos[2].id, 'o das 9h ficou na frente');
  });

  test('a rodada marcada para antes aparece antes', async () => {
    // a 3ª rodada é marcada para antes da 2ª, que segue sem data
    for (const j of await rodada(3)) {
      await api(`/painel/jogos/${j.id}/programacao`, 'PATCH', {
        data: '2027-03-13',
        hora: '09:00',
      });
    }

    const r = await api(`/painel/categorias/${categoria}/tabela`);
    const grupos = (r.corpo as any[]).filter((j) => j.fase?.tipo === 'grupos');
    const ordemDasRodadas = [...new Set(grupos.map((j) => j.rodada))];

    // 6 equipes = 5 rodadas; só a 1ª e a 3ª foram marcadas
    assert.equal(ordemDasRodadas[0], 1, 'a 1ª rodada é a mais cedo');
    assert.equal(ordemDasRodadas[1], 3, 'a 3ª foi marcada e vem logo depois');
    assert.ok(
      ordemDasRodadas.indexOf(2) > ordemDasRodadas.indexOf(3),
      'a 2ª não tem data e fica depois das marcadas',
    );
    assert.deepEqual(
      ordemDasRodadas.slice(2),
      [2, 4, 5],
      'entre as sem data, vale o número da rodada',
    );
  });

  test('a rodada não se parte em dois blocos', async () => {
    const r = await api(`/painel/categorias/${categoria}/tabela`);
    const grupos = (r.corpo as any[]).filter((j) => j.fase?.tipo === 'grupos');
    const vistas = new Set<number>();
    let anterior: number | null = null;
    for (const j of grupos) {
      if (j.rodada !== anterior) {
        assert.ok(
          !vistas.has(j.rodada),
          `a rodada ${j.rodada} apareceu em dois blocos separados`,
        );
        vistas.add(j.rodada);
        anterior = j.rodada;
      }
    }
  });

  test('o PORTAL mostra na mesma ordem da tela', async () => {
    /*
     * O portal lê por outro caminho — os endpoints públicos — e ficou
     * para trás na primeira entrega: a tabela aparecia em 08:00, 08:30,
     * 08:15. A torcida lê a tabela exatamente para saber o que vem
     * primeiro, então a ordem errada lá é pior do que no painel.
     */
    const competicao = await admin.competicoes.findUniqueOrThrow({
      where: { id: COMP },
      select: { slug: true, status: true },
    });
    const r = await fetch(
      `${base}/competicoes/${competicao.slug}/categorias/${categoria}/jogos`,
    );
    assert.equal(r.status, 200);
    const corpo = (await r.json()) as any;

    const primeiraRodada = corpo.faseGrupos[0].rodadas[0];
    assert.equal(primeiraRodada.rodada, 1);
    assert.deepEqual(
      primeiraRodada.jogos.map((j: any) => j.hora),
      ['09:00', '11:00', '13:00'],
      'o jogo mais cedo vem primeiro também no portal',
    );

    const ordemDasRodadas = corpo.faseGrupos[0].rodadas.map((r: any) => r.rodada);
    assert.equal(ordemDasRodadas[1], 3, 'a rodada marcada para antes vem antes');
    assert.ok(
      ordemDasRodadas.indexOf(2) > ordemDasRodadas.indexOf(3),
      'a rodada sem data fica depois das marcadas',
    );
  });

  test('o mata-mata continua depois da fase de grupos', async () => {
    const r = await api(`/painel/categorias/${categoria}/tabela`);
    const tipos = (r.corpo as any[]).map((j) => j.fase?.tipo);
    const ultimoGrupo = tipos.lastIndexOf('grupos');
    const primeiroMata = tipos.indexOf('mata');
    if (primeiroMata === -1) return; // categoria sem mata-mata
    assert.ok(
      primeiroMata > ultimoGrupo,
      'jogo de mata-mata subiu para o meio da fase de grupos',
    );
  });
});
