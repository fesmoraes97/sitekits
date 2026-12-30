-- Gol de pênalti aparece marcado (como no protótipo do painel).
ALTER TABLE gols ADD COLUMN penalti INTEGER NOT NULL DEFAULT 0 CHECK (penalti IN (0, 1));

-- Costas só deste jogo, para quando a frente também é própria (ex.: Copa, com os dados da partida).
-- No dia a dia as costas vêm da versão da camisa no acervo.
ALTER TABLE jogo_lados ADD COLUMN costas_propria_id INTEGER REFERENCES imagens(id);

-- No mata-mata o jogo existe antes de se saber quem joga: os times passam a poder ficar em branco,
-- com um rótulo no lugar ("1º do Grupo A", "Vencedor do jogo 73"). SQLite não muda isso numa coluna
-- existente, então a tabela é refeita com os mesmos dados.
CREATE TABLE jogos_novo (
  id                 INTEGER PRIMARY KEY,
  competicao_id      INTEGER NOT NULL REFERENCES competicoes(id) ON DELETE CASCADE,
  numero             INTEGER,
  fase               TEXT NOT NULL DEFAULT 'rodada'
                     CHECK (fase IN ('rodada', 'grupos', '16avos', 'oitavas', 'quartas', 'semi', 'terceiro', 'final')),
  rodada             INTEGER,
  grupo              TEXT,
  data               TEXT,
  hora               TEXT,
  estadio            TEXT NOT NULL DEFAULT '',
  cidade             TEXT NOT NULL DEFAULT '',
  mandante_id        INTEGER REFERENCES times(id),
  visitante_id       INTEGER REFERENCES times(id),
  mandante_rotulo    TEXT NOT NULL DEFAULT '',
  visitante_rotulo   TEXT NOT NULL DEFAULT '',
  gols_mandante      INTEGER CHECK (gols_mandante >= 0),
  gols_visitante     INTEGER CHECK (gols_visitante >= 0),
  prorrogacao        INTEGER NOT NULL DEFAULT 0 CHECK (prorrogacao IN (0, 1)),
  penaltis_mandante  INTEGER CHECK (penaltis_mandante >= 0),
  penaltis_visitante INTEGER CHECK (penaltis_visitante >= 0),
  arbitro            TEXT NOT NULL DEFAULT '',
  arbitragem_id      INTEGER REFERENCES imagens(id),
  situacao           TEXT NOT NULL DEFAULT 'a_preencher' CHECK (situacao IN ('a_preencher', 'rascunho', 'no_ar')),
  atualizado         TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (mandante_id IS NULL OR visitante_id IS NULL OR mandante_id <> visitante_id),
  CHECK ((gols_mandante IS NULL) = (gols_visitante IS NULL)),
  CHECK ((penaltis_mandante IS NULL) = (penaltis_visitante IS NULL)),
  -- placar só existe com os dois times definidos
  CHECK (gols_mandante IS NULL OR (mandante_id IS NOT NULL AND visitante_id IS NOT NULL)),
  UNIQUE (competicao_id, numero)
);
INSERT INTO jogos_novo (id, competicao_id, numero, fase, rodada, grupo, data, hora, estadio, cidade, mandante_id, visitante_id,
  gols_mandante, gols_visitante, prorrogacao, penaltis_mandante, penaltis_visitante, arbitro, arbitragem_id, situacao, atualizado)
SELECT id, competicao_id, numero, fase, rodada, grupo, data, hora, estadio, cidade, mandante_id, visitante_id,
  gols_mandante, gols_visitante, prorrogacao, penaltis_mandante, penaltis_visitante, arbitro, arbitragem_id, situacao, atualizado
FROM jogos;
DROP TABLE jogos;
ALTER TABLE jogos_novo RENAME TO jogos;
CREATE INDEX jogos_por_rodada ON jogos (competicao_id, fase, rodada);
CREATE INDEX jogos_mandante ON jogos (mandante_id);
CREATE INDEX jogos_visitante ON jogos (visitante_id);
