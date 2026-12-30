-- Estrutura inicial do Kits do Brasileirão.
-- "Cadastra uma vez": imagens, times, competições, camisas do acervo.
-- "Muda a cada jogo": jogos, lados do jogo (camisa usada, manequins) e gols.

-- Toda imagem enviada. O original fica guardado; as versões leves do site saem dele.
CREATE TABLE imagens (
  id           INTEGER PRIMARY KEY,
  hash         TEXT NOT NULL UNIQUE,          -- sha256 do arquivo: o mesmo arquivo enviado duas vezes vira um só
  original     TEXT NOT NULL,                 -- caminho dentro da pasta de dados
  nome_enviado TEXT NOT NULL DEFAULT '',      -- nome do arquivo no computador do dono (pal-frente.png)
  formato      TEXT NOT NULL CHECK (formato IN ('png', 'svg', 'webp', 'jpg')),
  largura      INTEGER,
  altura       INTEGER,
  criada       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Clubes e seleções.
CREATE TABLE times (
  id        INTEGER PRIMARY KEY,
  sigla     TEXT NOT NULL UNIQUE CHECK (length(sigla) = 3 AND sigla = upper(sigla)),
  nome      TEXT NOT NULL,
  tipo      TEXT NOT NULL CHECK (tipo IN ('clube', 'selecao')),
  escudo_id INTEGER REFERENCES imagens(id),
  estadio   TEXT NOT NULL DEFAULT '',         -- estádio padrão, sugerido ao criar um jogo em casa
  cidade    TEXT NOT NULL DEFAULT ''          -- Cidade/UF
);

CREATE TABLE competicoes (
  id            INTEGER PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),  -- endereço: bra26, cop26
  nome          TEXT NOT NULL,
  ano           INTEGER NOT NULL,
  inicio        TEXT,                         -- AAAA-MM-DD. O destaque da home sai destas datas
  fim           TEXT,
  participantes TEXT NOT NULL CHECK (participantes IN ('clubes', 'selecoes')),
  formato       TEXT NOT NULL CHECK (formato IN ('pontos', 'grupos')),   -- pontos corridos ou grupos + mata-mata
  camisas       TEXT NOT NULL DEFAULT '2d' CHECK (camisas IN ('2d', '3d')),
  logo_id       INTEGER REFERENCES imagens(id),
  UNIQUE (nome, ano)
);

-- Quem joga cada competição (e o grupo, nas que têm fase de grupos).
CREATE TABLE competicao_times (
  competicao_id INTEGER NOT NULL REFERENCES competicoes(id) ON DELETE CASCADE,
  time_id       INTEGER NOT NULL REFERENCES times(id),
  grupo         TEXT,
  PRIMARY KEY (competicao_id, time_id)
);

-- Acervo: a camisa (time, ano, tipo)...
CREATE TABLE camisas (
  id      INTEGER PRIMARY KEY,
  time_id INTEGER NOT NULL REFERENCES times(id),
  ano     INTEGER NOT NULL,
  tipo    TEXT NOT NULL CHECK (tipo IN ('TITULAR', 'RESERVA', 'ALTERNATIVO', 'FOURTH', 'ESPECIAL')),
  nome    TEXT NOT NULL DEFAULT '',           -- para separar duas do mesmo tipo, ex.: duas ESPECIAL no ano
  UNIQUE (time_id, ano, tipo, nome)
);

-- ...e suas versões. Mudou o patrocínio (frente ou costas)? Nova versão da mesma camisa.
CREATE TABLE camisa_versoes (
  id        INTEGER PRIMARY KEY,
  camisa_id INTEGER NOT NULL REFERENCES camisas(id) ON DELETE CASCADE,
  numero    INTEGER NOT NULL DEFAULT 1,
  descricao TEXT NOT NULL DEFAULT '',         -- o que mudou, ex.: "novo patrocínio nas costas"
  frente_id INTEGER REFERENCES imagens(id),
  costas_id INTEGER REFERENCES imagens(id),   -- opcional: sem costas, a camisa não gira
  UNIQUE (camisa_id, numero)
);

CREATE TABLE jogos (
  id                 INTEGER PRIMARY KEY,
  competicao_id      INTEGER NOT NULL REFERENCES competicoes(id) ON DELETE CASCADE,
  numero             INTEGER,                 -- nº do jogo na competição, usado no endereço
  fase               TEXT NOT NULL DEFAULT 'rodada'
                     CHECK (fase IN ('rodada', 'grupos', '16avos', 'oitavas', 'quartas', 'semi', 'terceiro', 'final')),
  rodada             INTEGER,                 -- 1 a 38 nos pontos corridos; 1 a 3 na fase de grupos
  grupo              TEXT,
  data               TEXT,                    -- AAAA-MM-DD; pode entrar depois
  hora               TEXT,                    -- HH:MM; pode entrar depois
  estadio            TEXT NOT NULL DEFAULT '',
  cidade             TEXT NOT NULL DEFAULT '',
  mandante_id        INTEGER NOT NULL REFERENCES times(id),
  visitante_id       INTEGER NOT NULL REFERENCES times(id),
  gols_mandante      INTEGER CHECK (gols_mandante >= 0),   -- vazio = jogo ainda não aconteceu
  gols_visitante     INTEGER CHECK (gols_visitante >= 0),
  prorrogacao        INTEGER NOT NULL DEFAULT 0 CHECK (prorrogacao IN (0, 1)),
  penaltis_mandante  INTEGER CHECK (penaltis_mandante >= 0),
  penaltis_visitante INTEGER CHECK (penaltis_visitante >= 0),
  arbitro            TEXT NOT NULL DEFAULT '',
  arbitragem_id      INTEGER REFERENCES imagens(id),       -- manequim da arbitragem
  situacao           TEXT NOT NULL DEFAULT 'a_preencher' CHECK (situacao IN ('a_preencher', 'rascunho', 'no_ar')),
  atualizado         TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (mandante_id <> visitante_id),
  CHECK ((gols_mandante IS NULL) = (gols_visitante IS NULL)),
  CHECK ((penaltis_mandante IS NULL) = (penaltis_visitante IS NULL)),
  UNIQUE (competicao_id, numero)
);
CREATE INDEX jogos_por_rodada ON jogos (competicao_id, fase, rodada);
CREATE INDEX jogos_mandante ON jogos (mandante_id);
CREATE INDEX jogos_visitante ON jogos (visitante_id);

-- O que cada time vestiu no jogo.
CREATE TABLE jogo_lados (
  jogo_id           INTEGER NOT NULL REFERENCES jogos(id) ON DELETE CASCADE,
  lado              TEXT NOT NULL CHECK (lado IN ('mandante', 'visitante')),
  versao_id         INTEGER REFERENCES camisa_versoes(id),   -- camisa do acervo...
  frente_propria_id INTEGER REFERENCES imagens(id),          -- ...ou frente só deste jogo (na Copa, com os dados da partida)
  tipo              TEXT CHECK (tipo IN ('TITULAR', 'RESERVA', 'ALTERNATIVO', 'FOURTH', 'ESPECIAL')),
  linha_id          INTEGER REFERENCES imagens(id),          -- manequim de linha (opcional)
  goleiro_id        INTEGER REFERENCES imagens(id),          -- manequim do goleiro (opcional)
  PRIMARY KEY (jogo_id, lado)
);

-- Gols, na ordem em que saíram. "lado" é o time que ganhou o gol (num gol contra, o adversário de quem chutou).
CREATE TABLE gols (
  id      INTEGER PRIMARY KEY,
  jogo_id INTEGER NOT NULL REFERENCES jogos(id) ON DELETE CASCADE,
  lado    TEXT NOT NULL CHECK (lado IN ('mandante', 'visitante')),
  jogador TEXT NOT NULL,
  minuto  TEXT NOT NULL DEFAULT '',           -- texto, para aceitar 45+2
  contra  INTEGER NOT NULL DEFAULT 0 CHECK (contra IN (0, 1)),
  ordem   INTEGER NOT NULL
);
CREATE INDEX gols_por_jogo ON gols (jogo_id, ordem);

-- Acesso ao painel.
CREATE TABLE usuarios (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha         TEXT NOT NULL,                -- só o resultado embaralhado (scrypt), nunca a senha
  criado        TEXT NOT NULL DEFAULT (datetime('now')),
  senha_trocada TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Aparelhos conectados. O token do cookie é guardado embaralhado (sha256).
CREATE TABLE sessoes (
  token      TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criada     TEXT NOT NULL,
  vista      TEXT NOT NULL,
  expira     TEXT NOT NULL,
  ip         TEXT NOT NULL DEFAULT '',
  aparelho   TEXT NOT NULL DEFAULT ''
);

-- Tentativas de login, para o limite de tentativas.
CREATE TABLE tentativas (
  id     INTEGER PRIMARY KEY,
  ip     TEXT NOT NULL,
  email  TEXT NOT NULL DEFAULT '',
  quando TEXT NOT NULL,
  ok     INTEGER NOT NULL CHECK (ok IN (0, 1))
);
CREATE INDEX tentativas_ip ON tentativas (ip, quando);
CREATE INDEX tentativas_email ON tentativas (email, quando);
