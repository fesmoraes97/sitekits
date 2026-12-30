// Abre o banco (um arquivo SQLite) e aplica as migrações que ainda não rodaram.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const PASTA_MIGRACOES = new URL('./migracoes/', import.meta.url);

export function abreBanco(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migra(db);
  return db;
}

// As migrações rodam com a checagem de vínculos desligada (para poder refazer uma tabela sem apagar
// o que depende dela) e conferem os vínculos no fim, antes de confirmar.
function migra(db) {
  db.exec('CREATE TABLE IF NOT EXISTS migracoes (nome TEXT PRIMARY KEY, aplicada TEXT NOT NULL)');
  db.exec('PRAGMA foreign_keys = OFF');
  try { aplica(db); } finally { db.exec('PRAGMA foreign_keys = ON'); }
}

function aplica(db) {
  const feitas = new Set(db.prepare('SELECT nome FROM migracoes').all().map((r) => r.nome));
  const arquivos = fs.readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql')).sort();
  for (const nome of arquivos) {
    if (feitas.has(nome)) continue;
    const sql = fs.readFileSync(new URL(nome, PASTA_MIGRACOES), 'utf8');
    db.exec('BEGIN');
    try {
      db.exec(sql);
      const quebrados = db.prepare('PRAGMA foreign_key_check').all();
      if (quebrados.length) throw new Error(`vínculos quebrados em ${quebrados[0].table}`);
      db.prepare('INSERT INTO migracoes (nome, aplicada) VALUES (?, ?)').run(nome, new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Migração ${nome} falhou: ${e.message}`);
    }
  }
}
