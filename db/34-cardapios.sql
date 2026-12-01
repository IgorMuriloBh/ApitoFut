-- =====================================================================
--  34 · Cardápio: o catálogo agrupado e com preço próprio (RF035)
--
--  A migration 30 criou o CATÁLOGO da conta — a lista de tudo que a
--  organização vende, alguma vez, em algum evento. Isso resolveu o
--  cadastro e não resolveu a montagem: para vender no evento, o
--  organizador ainda criava um lote de ficha por produto, à mão, toda
--  vez. Num bar de dez itens isso é dez formulários por evento, e o
--  preço digitado de novo em cada um.
--
--  ── O QUE UM CARDÁPIO É, EXATAMENTE ─────────────────────────────────
--  Um conjunto nomeado de produtos do catálogo, com preço próprio.
--  "Bar da final", "Cantina do sub-11", "Festival de julho". É um
--  MOLDE: aplicado a um evento, vira os lotes de ficha daquele evento
--  (migration 35). O cardápio não vende nada sozinho — quem vende é o
--  lote, como sempre foi, e é por isso que nada do que existe depois da
--  venda (estoque, balcão, relatório, e-mail) precisou mudar.
--
--  ── POR QUE O PREÇO PODE SER REDEFINIDO ─────────────────────────────
--  A mesma cerveja custa R$ 8 na cantina do sub-11 e R$ 12 na final.
--  Não é produto diferente — é preço de ocasião. `preco_centavos` do
--  item é NULO por padrão, e nulo significa "siga o catálogo": quem não
--  quer dois preços não precisa manter dois números em sincronia.
--
--  ── O CARDÁPIO PADRÃO, E O QUE ACONTECE SEM NENHUM ──────────────────
--  Pedido do cliente: evento sem cardápio escolhido não pode ficar sem
--  nada para vender. A resolução é em cascata, e vive em
--  `fn_itens_do_cardapio`:
--
--    1. o cardápio que o evento escolheu          (migration 35)
--    2. senão, o cardápio `padrao` da organização
--    3. senão, TODO o catálogo ativo da conta
--
--  O passo 3 é o que a frase "se não houver cardápio cadastrado, os
--  eventos pegam os produtos cadastrados" pede: sem cardápio nenhum, o
--  catálogo inteiro É o cardápio. Quem nunca abrir esta tela continua
--  vendendo como antes.
--
--  ── O CARDÁPIO NÃO TEM RAMO PÚBLICO ─────────────────────────────────
--  Mesma razão de `produtos` (migration 30): o cardápio e os preços de
--  uma promotora não são assunto de quem visita o portal. O que o
--  comprador vê é o lote à venda no evento, que é outra coisa.
--
--  Idempotente.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. O cardápio
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cardapios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizacao_id uuid NOT NULL REFERENCES organizacoes(id) ON DELETE CASCADE,

  nome           text NOT NULL,          -- "Bar da final", "Cantina"
  descricao      text,

  -- o que os eventos usam quando não escolhem nenhum. No máximo um por
  -- organização — dois padrões seria pergunta sem resposta
  padrao         boolean NOT NULL DEFAULT false,
  ativo          boolean NOT NULL DEFAULT true,

  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_cardapio_nome CHECK (length(btrim(nome)) > 0)
);

-- sem acento e sem caixa, como o produto: "Bar da Final" e "bar da
-- final" são o mesmo cardápio, e dois com o mesmo nome na lista do
-- evento seriam indistinguíveis
CREATE UNIQUE INDEX IF NOT EXISTS uq_cardapio_da_organizacao
  ON cardapios (organizacao_id, lower(unaccent_simples(nome)));

CREATE UNIQUE INDEX IF NOT EXISTS uq_cardapio_padrao
  ON cardapios (organizacao_id) WHERE padrao;

DROP TRIGGER IF EXISTS trg_cardapios_touch ON cardapios;
CREATE TRIGGER trg_cardapios_touch
  BEFORE UPDATE ON cardapios
  FOR EACH ROW EXECUTE FUNCTION fn_touch();


-- ---------------------------------------------------------------------
-- 2. Os itens — produto do catálogo, com preço opcional próprio
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cardapio_itens (
  cardapio_id    uuid NOT NULL REFERENCES cardapios(id) ON DELETE CASCADE,
  -- tirar o produto do catálogo tira do cardápio: o cardápio é o
  -- presente. Quem guarda o passado é o lote vendido, cuja FK é
  -- SET NULL justamente para a venda sobreviver ao cardápio
  produto_id     uuid NOT NULL REFERENCES produtos(id)  ON DELETE CASCADE,

  -- NULO = siga o preço do catálogo. Preencher é a exceção, não a regra
  preco_centavos int CHECK (preco_centavos IS NULL OR preco_centavos >= 0),

  ordem          int     NOT NULL DEFAULT 0,
  ativo          boolean NOT NULL DEFAULT true,

  criado_em      timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (cardapio_id, produto_id)
);

CREATE INDEX IF NOT EXISTS idx_cardapio_itens_produto
  ON cardapio_itens (produto_id);


-- ---------------------------------------------------------------------
-- 3. O item é de um produto da MESMA organização
--
--  O RLS não barra isto. A verificação de chave estrangeira roda com os
--  privilégios do dono da tabela e enxerga a base inteira: um
--  `produto_id` de outra conta passaria pela FK sem que a política
--  chegasse a ser consultada. É a mesma porta lateral que
--  `fn_valida_lote_do_pedido` fecha nos ingressos.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_valida_item_do_cardapio() RETURNS trigger AS $$
DECLARE
  v_do_cardapio uuid;
  v_do_produto  uuid;
BEGIN
  SELECT organizacao_id INTO v_do_cardapio FROM cardapios WHERE id = NEW.cardapio_id;
  SELECT organizacao_id INTO v_do_produto  FROM produtos  WHERE id = NEW.produto_id;

  IF v_do_cardapio IS DISTINCT FROM v_do_produto THEN
    RAISE EXCEPTION 'O produto é de outra organização.' USING ERRCODE = 'AF042';
  END IF;

  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_valida_item_do_cardapio ON cardapio_itens;
CREATE TRIGGER trg_valida_item_do_cardapio
  BEFORE INSERT OR UPDATE OF produto_id, cardapio_id ON cardapio_itens
  FOR EACH ROW EXECUTE FUNCTION fn_valida_item_do_cardapio();


-- ---------------------------------------------------------------------
-- 4. Os itens que valem, resolvidos
--
--  Uma função e não uma view porque a resolução depende de um
--  argumento que pode ser NULO — e é justamente o caso nulo que carrega
--  a regra. Chamada com um cardápio, devolve os itens dele; chamada com
--  NULO, cai na cascata padrão → catálogo.
--
--  `preco_centavos` já sai RESOLVIDO: quem chama não precisa saber que
--  existe um preço que sobrepõe outro, e por isso não há como alguém
--  esquecer o COALESCE e cobrar o preço errado.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_itens_do_cardapio(
  p_organizacao_id uuid,
  p_cardapio_id    uuid DEFAULT NULL
) RETURNS TABLE (
  produto_id     uuid,
  grupo          text,
  nome           text,
  preco_centavos int,
  imagem_url     text,
  ordem          int,
  origem         text      -- 'cardapio' | 'padrao' | 'catalogo'
) AS $$
DECLARE
  v_cardapio uuid;
  v_origem   text;
BEGIN
  -- 1. o cardápio pedido, se for mesmo desta organização
  IF p_cardapio_id IS NOT NULL THEN
    SELECT c.id INTO v_cardapio FROM cardapios c
     WHERE c.id = p_cardapio_id AND c.organizacao_id = p_organizacao_id AND c.ativo;
    v_origem := 'cardapio';
  END IF;

  -- 2. o padrão da organização
  IF v_cardapio IS NULL THEN
    SELECT c.id INTO v_cardapio FROM cardapios c
     WHERE c.organizacao_id = p_organizacao_id AND c.padrao AND c.ativo;
    v_origem := 'padrao';
  END IF;

  -- 3. sem cardápio nenhum, o catálogo ativo inteiro é o cardápio
  IF v_cardapio IS NULL THEN
    RETURN QUERY
      SELECT p.id, p.grupo, p.nome, p.preco_centavos, p.imagem_url,
             0, 'catalogo'::text
        FROM produtos p
       WHERE p.organizacao_id = p_organizacao_id AND p.ativo
       ORDER BY p.grupo, p.nome;
    RETURN;
  END IF;

  RETURN QUERY
    SELECT p.id, p.grupo, p.nome,
           COALESCE(i.preco_centavos, p.preco_centavos),
           p.imagem_url, i.ordem, v_origem
      FROM cardapio_itens i
      JOIN produtos p ON p.id = i.produto_id
     WHERE i.cardapio_id = v_cardapio AND i.ativo AND p.ativo
     ORDER BY i.ordem, p.grupo, p.nome;
END; $$ LANGUAGE plpgsql STABLE;


-- ---------------------------------------------------------------------
-- 5. RLS
-- ---------------------------------------------------------------------

ALTER TABLE cardapios ENABLE ROW LEVEL SECURITY;
ALTER TABLE cardapios FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_cardapios ON cardapios;
CREATE POLICY p_cardapios ON cardapios
  USING (app_current_org() IS NOT NULL AND organizacao_id = app_current_org())
  WITH CHECK (organizacao_id = app_current_org());

ALTER TABLE cardapio_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE cardapio_itens FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_cardapio_itens ON cardapio_itens;
CREATE POLICY p_cardapio_itens ON cardapio_itens
  USING (app_current_org() IS NOT NULL AND cardapio_id IN (SELECT id FROM cardapios))
  WITH CHECK (cardapio_id IN (SELECT id FROM cardapios));

GRANT SELECT, INSERT, UPDATE, DELETE ON cardapios      TO apitofut_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON cardapio_itens TO apitofut_app;
GRANT EXECUTE ON FUNCTION fn_itens_do_cardapio(uuid, uuid) TO apitofut_app;

COMMIT;
