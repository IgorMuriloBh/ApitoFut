-- =====================================================================
--  APITOFUT — Migration 36: o avanço do mata-mata não apaga vaga de
--  jogo que já foi disputado
--
--  O QUE ACONTECEU. Numa competição em produção, uma semifinal ficou
--  empatada e foi encerrada como empate (saída nova, dezembro/2026).
--  Sem vencedor, `fn_avanca_mata_mata` caiu no ramo `ELSE NULL` e
--  escreveu NULL na vaga da FINAL — uma final que já tinha sido jogada,
--  com placar 4×2 e lances registrados. O adversário sumiu da tabela e
--  não havia, em tela nenhuma, como recolocá-lo.
--
--  POR QUE O NULL EXISTE. Ele é do outro caso: REABRIR um jogo de
--  mata-mata tem de esvaziar a vaga que o vencedor dele havia
--  preenchido, senão o vencedor antigo fica na fase seguinte. Isso
--  continua valendo — mas só faz sentido enquanto o jogo de destino
--  ainda não aconteceu.
--
--  A REGRA. Promover vencedor sobrescreve sempre, como antes (o
--  CLAUDE.md já dizia que lançar à mão não desliga o gatilho). Apagar,
--  não: a vaga de um jogo que já saiu de `agendado`/`adiado`, ou que já
--  tem escalação ou lance, fica como está. Ali não há mais o que
--  corrigir automaticamente — há resultado a preservar.
--
--  Idempotente.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION fn_avanca_mata_mata() RETURNS trigger AS $$
DECLARE
  v_vencedor uuid;
  v_destino  uuid;
  v_mandante boolean;
  v_disputado boolean;
  v_era_encerrado boolean := (OLD.status = 'encerrado');
  v_esta_encerrado boolean := (NEW.status = 'encerrado');
BEGIN
  -- nada a fazer se o encerramento não mudou
  IF v_era_encerrado = v_esta_encerrado
     AND NEW.placar_mandante IS NOT DISTINCT FROM OLD.placar_mandante
     AND NEW.placar_visitante IS NOT DISTINCT FROM OLD.placar_visitante
     AND NEW.penaltis_mandante IS NOT DISTINCT FROM OLD.penaltis_mandante
     AND NEW.penaltis_visitante IS NOT DISTINCT FROM OLD.penaltis_visitante
  THEN
    RETURN NULL;
  END IF;

  SELECT d.jogo_destino, d.como_mandante
    INTO v_destino, v_mandante
    FROM fn_destino_do_vencedor(NEW.id) d;

  IF v_destino IS NULL THEN
    RETURN NULL;  -- fase de grupos, ou já é a final
  END IF;

  IF v_esta_encerrado THEN
    v_vencedor := CASE
      WHEN NEW.placar_mandante  > NEW.placar_visitante  THEN NEW.mandante_id
      WHEN NEW.placar_visitante > NEW.placar_mandante   THEN NEW.visitante_id
      WHEN NEW.penaltis_mandante  > NEW.penaltis_visitante THEN NEW.mandante_id
      WHEN NEW.penaltis_visitante > NEW.penaltis_mandante  THEN NEW.visitante_id
      ELSE NULL  -- empate sem pênaltis: não há vencedor a promover
    END;
  ELSE
    v_vencedor := NULL;  -- reaberto: esvazia a vaga que este jogo ocupava
  END IF;

  -- Esvaziar é consequência de "ainda não se sabe quem passa". Se o jogo
  -- de destino já saiu do agendado, ou já tem escalação ou lance, ele
  -- ACONTECEU: apagar a equipe de lá destrói resultado em vez de
  -- corrigi-lo. Promover vencedor continua sobrescrevendo.
  IF v_vencedor IS NULL THEN
    SELECT d.status NOT IN ('agendado', 'adiado')
           OR EXISTS (SELECT 1 FROM jogo_escalacoes e WHERE e.jogo_id = d.id)
           OR EXISTS (SELECT 1 FROM jogo_eventos    l WHERE l.jogo_id = d.id)
      INTO v_disputado
      FROM jogos d
     WHERE d.id = v_destino;

    IF v_disputado THEN
      RETURN NULL;
    END IF;
  END IF;

  IF v_mandante THEN
    UPDATE jogos SET mandante_id = v_vencedor WHERE id = v_destino;
  ELSE
    UPDATE jogos SET visitante_id = v_vencedor WHERE id = v_destino;
  END IF;

  RETURN NULL;
END; $$ LANGUAGE plpgsql;

COMMIT;

-- =====================================================================
--  NOTA — o reparo da competição que sofreu o defeito
--  Esta migration impede a repetição; ela NÃO devolve a equipe apagada,
--  porque o banco não guarda quem estava na vaga. A reposição é pela
--  tela: "⚔ definir equipes" passou a aparecer em jogo de mata-mata com
--  vaga aberta em qualquer status, e `definirConfronto` passou a aceitar
--  PREENCHER vaga vazia com lance no jogo (trocar continua exigindo o
--  jogo parado e sem registro).
-- =====================================================================
