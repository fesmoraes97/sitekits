-- Imagem de cada estádio. O nome do estádio continua como texto no jogo (vem da planilha);
-- aqui fica só a imagem, ligada pelo nome sem acento e sem maiúsculas ("chave").
CREATE TABLE estadios (
  chave     TEXT PRIMARY KEY,
  nome      TEXT NOT NULL,
  imagem_id INTEGER REFERENCES imagens(id)
);
