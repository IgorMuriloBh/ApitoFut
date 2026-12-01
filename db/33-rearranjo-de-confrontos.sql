-- =====================================================================
--  33 · Rearranjar confrontos de uma rodada (RF015)
--
--  O rodízio monta uma tabela correta, não uma tabela conveniente.
--  Alemanha × Brasil na primeira rodada é matematicamente impecável e
--  pode ser exatamente o jogo que o organizador queria guardar para a
--  última. Até agora a única saída era regerar a tabela inteira e
--  torcer — e regerar apaga tudo.
--
--  ── POR QUE ISTO NASCE DESLIGADO ────────────────────────────────────
--  Mexer em confronto gerado é a porta por onde entra o "campeonato
--  arranjado": a equipe do dirigente pega sempre a mais fraca na
--  estreia. Numa liga séria, isso precisa ser uma decisão consciente do
--  responsável pela competição, não um botão que estava lá.
--
--  Então o padrão é `false` — e vale também para toda categoria que já
--  existe, que é o comportamento de hoje. Quem quiser rearranjar liga
--  na configuração da categoria, e assume.
--
--  ── O QUE A PERMISSÃO NÃO AFROUXA ───────────────────────────────────
--  Ligar o parâmetro não libera trocar uma equipe por outra qualquer.
--  O rearranjo é um EMBARALHAMENTO: as mesmas equipes da rodada,
--  reorganizadas entre os jogos dela. É isso que preserva, por
--  construção, o "ninguém joga duas vezes na mesma rodada" — a regra
--  que fez `definirConfronto` recusar a fase de grupos desde sempre.
--
--  A conferência mora na API (`rearranjarConfrontos`), e não aqui,
--  porque depende de comparar o conjunto ANTES e DEPOIS dentro de uma
--  requisição — não é estado que uma constraint possa olhar sozinha.
--  O que o banco guarda é só a autorização, que é o que seria grave
--  alguém contornar.
--
--  Idempotente.
-- =====================================================================

BEGIN;

ALTER TABLE categoria_regras
  ADD COLUMN IF NOT EXISTS permite_rearranjar_confrontos boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN categoria_regras.permite_rearranjar_confrontos IS
  'Permite reorganizar os confrontos de uma rodada já gerada. Nasce FALSE, '
  'inclusive nas categorias que já existem: mexer em confronto sorteado é '
  'decisão do responsável pela competição, não um botão que estava lá.';

COMMIT;
