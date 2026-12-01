-- =====================================================================
--  35 · O cardápio aplicado ao evento (RF035)
--
--  A migration 34 criou o molde. Esta é a prensa: o organizador marca
--  que o evento vende produtos, escolhe o cardápio, e os itens dele
--  viram os LOTES DE FICHA daquela edição.
--
--  ── POR QUE VIRA LOTE, E NÃO UMA LEITURA DIRETA DO CARDÁPIO ─────────
--  Porque o lote é quem vende, desde a migration 23. Ele é que tem
--  estoque, que o ingresso aponta, que o balcão lê, que o relatório
--  soma e que o e-mail anuncia. Fazer a página pública ler o cardápio
--  direto obrigaria a reescrever tudo isso — e, pior, deixaria a venda
--  sem a fotografia do preço: o lote guarda nome e preço PRÓPRIOS
--  justamente para que subir a cerveja no cardápio não reescreva o que
--  alguém já comprou.
--
--  ── QUEM MANDA EM QUAL LOTE ─────────────────────────────────────────
--  `lotes.cardapio_id` marca quem nasceu de uma aplicação. É a resposta
--  para "este lote é meu?": a aplicação mexe só nos dela e **nunca**
--  toca no lote que o organizador criou à mão. Sem essa marca, a única
--  forma de parear seria pelo produto — e aí uma segunda ficha de
--  cerveja, criada à mão com outro estoque, seria atropelada.
--
--  ── O QUE A APLICAÇÃO PRESERVA ──────────────────────────────────────
--  Ela manda na IDENTIDADE (que produto) e no PREÇO. Não mexe em
--  estoque, em `ativo`, nem em `max_por_pedido`: isso é operação do
--  evento, e o organizador que limitou a 50 cervejas não quer esse
--  número apagado por ter corrigido uma vírgula no cardápio.
--
--  Quem mexe em `ativo` é a chave geral `eventos.vende_produtos`, e só
--  quando ela é trocada — é o que a faz valer no checkout sem uma
--  checagem nova: lote inativo já é recusado desde a migration 24.
--
--  E não mexe em lote JÁ VENDIDO. Preço de ficha vendida é passado:
--  quem comprou a R$ 8 comprou a R$ 8, e o relatório daquele evento
--  precisa continuar dizendo R$ 8. Item que sai do cardápio depois de
--  vendido é DESATIVADO, não apagado — apagar levaria a venda junto.
--
--  Idempotente, e a aplicação também: rodar duas vezes dá o mesmo
--  resultado que rodar uma.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. O evento diz se vende produtos, e com qual cardápio
--
--  `cardapio_id` NULO com `vende_produtos` ligado não é erro: cai na
--  cascata da migration 34 (padrão da conta → catálogo inteiro). É o
--  caso de quem nunca abriu a tela de cardápios e mesmo assim quer
--  vender o que tem cadastrado.
-- ---------------------------------------------------------------------

ALTER TABLE eventos
  ADD COLUMN IF NOT EXISTS vende_produtos boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cardapio_id uuid REFERENCES cardapios(id) ON DELETE SET NULL;

COMMENT ON COLUMN eventos.vende_produtos IS
  'Chave geral da venda de ficha neste evento. Ela ESPELHA no `ativo` dos '
  'lotes vindos do cardápio, e é assim que vale no checkout: '
  'fn_criar_pedido_online já recusa lote inativo desde a migration 24. '
  'Desligar não apaga lote nenhum, e não toca em lote criado à mão.';

COMMENT ON COLUMN eventos.cardapio_id IS
  'Cardápio aplicado. NULO cai na cascata: padrão da organização, e na '
  'falta dele o catálogo ativo inteiro.';


-- ---------------------------------------------------------------------
-- 2. O lote sabe de onde veio
-- ---------------------------------------------------------------------

ALTER TABLE lotes
  ADD COLUMN IF NOT EXISTS cardapio_id uuid REFERENCES cardapios(id) ON DELETE SET NULL;

COMMENT ON COLUMN lotes.cardapio_id IS
  'Preenchido quando o lote nasceu de aplicar um cardápio. Lote criado à '
  'mão tem NULO aqui, e a aplicação nunca o toca.';

CREATE INDEX IF NOT EXISTS idx_lotes_cardapio
  ON lotes (evento_id, cardapio_id) WHERE cardapio_id IS NOT NULL;


-- ---------------------------------------------------------------------
-- 3. O cardápio é da mesma organização do evento
--
--  Mesma porta lateral de sempre: a conferência de chave estrangeira
--  roda com os privilégios do dono da tabela e enxerga a base inteira,
--  então o RLS não impede apontar para o cardápio de outra conta.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_valida_cardapio_do_evento() RETURNS trigger AS $$
DECLARE
  v_do_cardapio uuid;
BEGIN
  IF NEW.cardapio_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT organizacao_id INTO v_do_cardapio
    FROM cardapios WHERE id = NEW.cardapio_id;

  IF v_do_cardapio IS DISTINCT FROM NEW.organizacao_id THEN
    RAISE EXCEPTION 'O cardápio é de outra organização.' USING ERRCODE = 'AF043';
  END IF;

  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_valida_cardapio_do_evento ON eventos;
CREATE TRIGGER trg_valida_cardapio_do_evento
  BEFORE INSERT OR UPDATE OF cardapio_id ON eventos
  FOR EACH ROW EXECUTE FUNCTION fn_valida_cardapio_do_evento();


-- ---------------------------------------------------------------------
-- 4. Aplicar o cardápio ao evento
--
--  A ordem das operações é a regra:
--
--   1. os itens que o cardápio tem e o evento não → CRIA;
--   2. os que ambos têm → atualiza nome e preço, **se não vendido**;
--   3. os que o evento tem e o cardápio não → remove se não vendido,
--      desativa se vendido.
--
--  "Vendido" é ter ingresso emitido, qualquer que seja o status do
--  pedido: um pedido aguardando já segurou a vaga (migration 24) e
--  pode virar pago no minuto seguinte. Mexer no preço de um lote com
--  reserva em aberto é cobrar do comprador um valor diferente do que
--  ele viu na tela.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_aplica_cardapio_no_evento(p_evento_id uuid)
RETURNS TABLE (criados int, atualizados int, preservados int, desativados int, removidos int)
AS $$
DECLARE
  v_org      uuid;
  v_cardapio uuid;
  v_criados      int := 0;
  v_atualizados  int := 0;
  v_preservados  int := 0;
  v_desativados  int := 0;
  v_removidos    int := 0;
BEGIN
  SELECT e.organizacao_id, e.cardapio_id INTO v_org, v_cardapio
    FROM eventos e WHERE e.id = p_evento_id AND e.excluido_em IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evento não encontrado.' USING ERRCODE = 'AF033';
  END IF;

  /*
   * `fn_itens_do_cardapio` é chamada em cada passo, e não materializada
   * numa tabela temporária.
   *
   * Ela é STABLE e lê `cardapio_itens`/`produtos` — tabelas que esta
   * função não toca —, então as cinco leituras enxergam exatamente a
   * mesma lista, mesmo depois de os lotes serem criados. Tabela
   * temporária aqui custaria um NOTICE a cada chamada e um estado
   * extra para dar errado, em troca de nada: são alguns itens de bar.
   */

  /* ---- 1. cria o que falta ------------------------------------- */
  WITH novos AS (
    INSERT INTO lotes (evento_id, cardapio_id, especie, produto_id,
                       nome, preco_centavos, ordem)
    SELECT p_evento_id, v_cardapio, 'ficha', i.produto_id,
           i.nome, i.preco_centavos, i.ordem
      FROM fn_itens_do_cardapio(v_org, v_cardapio) i
     WHERE NOT EXISTS (
       SELECT 1 FROM lotes l
        WHERE l.evento_id = p_evento_id
          AND l.produto_id = i.produto_id
          AND l.cardapio_id IS NOT NULL
     )
    RETURNING 1
  )
  SELECT count(*)::int INTO v_criados FROM novos;

  /* ---- 2. atualiza o que não foi vendido ------------------------ */
  WITH mexidos AS (
    UPDATE lotes l
       SET nome = i.nome,
           preco_centavos = i.preco_centavos,
           ordem = i.ordem,
           cardapio_id = v_cardapio,
           atualizado_em = now()
      FROM fn_itens_do_cardapio(v_org, v_cardapio) i
     WHERE l.evento_id = p_evento_id
       AND l.produto_id = i.produto_id
       AND l.cardapio_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM ingressos g WHERE g.lote_id = l.id)
       -- só conta como alteração o que de fato mudou
       AND (l.nome IS DISTINCT FROM i.nome
            OR l.preco_centavos IS DISTINCT FROM i.preco_centavos
            OR l.ordem IS DISTINCT FROM i.ordem)
    RETURNING 1
  )
  SELECT count(*)::int INTO v_atualizados FROM mexidos;

  -- os que ficaram como estavam por já terem venda: o organizador
  -- precisa saber que o preço novo não valeu para eles
  SELECT count(*)::int INTO v_preservados
    FROM lotes l
    JOIN fn_itens_do_cardapio(v_org, v_cardapio) i ON i.produto_id = l.produto_id
   WHERE l.evento_id = p_evento_id
     AND l.cardapio_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM ingressos g WHERE g.lote_id = l.id)
     AND (l.nome IS DISTINCT FROM i.nome
          OR l.preco_centavos IS DISTINCT FROM i.preco_centavos);

  /* ---- 3. o que saiu do cardápio -------------------------------- */
  -- vendido: desativa. Apagar levaria a venda junto, e `lotes` é
  -- referenciado por `ingressos` sem CASCATA justamente por isso
  WITH fora AS (
    UPDATE lotes l
       SET ativo = false, atualizado_em = now()
     WHERE l.evento_id = p_evento_id
       AND l.cardapio_id IS NOT NULL
       AND l.ativo
       AND NOT EXISTS (
         SELECT 1 FROM fn_itens_do_cardapio(v_org, v_cardapio) i WHERE i.produto_id = l.produto_id
       )
       AND EXISTS (SELECT 1 FROM ingressos g WHERE g.lote_id = l.id)
    RETURNING 1
  )
  SELECT count(*)::int INTO v_desativados FROM fora;

  WITH limpos AS (
    DELETE FROM lotes l
     WHERE l.evento_id = p_evento_id
       AND l.cardapio_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM fn_itens_do_cardapio(v_org, v_cardapio) i WHERE i.produto_id = l.produto_id
       )
       AND NOT EXISTS (SELECT 1 FROM ingressos g WHERE g.lote_id = l.id)
    RETURNING 1
  )
  SELECT count(*)::int INTO v_removidos FROM limpos;

  RETURN QUERY SELECT v_criados, v_atualizados, v_preservados,
                      v_desativados, v_removidos;
END; $$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION fn_aplica_cardapio_no_evento(uuid) TO apitofut_app;

COMMIT;
