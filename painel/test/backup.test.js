import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { abreBanco } from '../src/db.js';
import { criaBackup, GUARDA } from '../src/backup.js';

// Um "Drive" de mentira: guarda os nomes dos arquivos e responde como o rclone.
function driveFalso() {
  const arquivos = new Set(), imagens = new Set(), chamadas = [];
  const executa = async (_cmd, args) => {
    chamadas.push(args[0]);
    if (args[0] === 'copyto') { arquivos.add(path.basename(args[2])); return ''; }
    if (args[0] === 'copy') { for (const f of fs.readdirSync(args[1], { recursive: true })) imagens.add(f); return ''; }
    if (args[0] === 'lsf') return [...arquivos, 'outra-coisa.txt'].filter((f) => f.startsWith('kits-')).join('\n') + '\n';
    if (args[0] === 'deletefile') { arquivos.delete(path.basename(args[1])); return ''; }
    throw new Error('comando inesperado ' + args[0]);
  };
  return { arquivos, imagens, chamadas, executa };
}

function banco() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-bk-'));
  const db = abreBanco(path.join(pasta, 'kits.db'));
  db.prepare("INSERT INTO times (sigla, nome, tipo) VALUES ('PAL', 'Palmeiras', 'clube')").run();
  fs.mkdirSync(path.join(pasta, 'originais', 'ab'), { recursive: true });
  fs.writeFileSync(path.join(pasta, 'originais', 'ab', 'abc.png'), 'imagem');
  return { db, pasta };
}

test('cópia diária: fica aqui e no Drive, guardando só as 7 últimas', async () => {
  const { db, pasta } = banco();
  const d = driveFalso();
  const bk = criaBackup(db, pasta, { destino: 'drive:Kits backup', executa: d.executa });
  // simula 9 dias de cópias antigas (aqui e no Drive)
  fs.mkdirSync(path.join(pasta, 'backups'), { recursive: true });
  for (let i = 1; i <= 9; i++) {
    const nome = `kits-2026-01-0${i}.db.gz`;
    fs.writeFileSync(path.join(pasta, 'backups', nome), 'velho');
    d.arquivos.add(nome);
  }
  const e = await bk.faz('teste');
  assert.equal(e.ultimo.ok, true, e.erro?.mensagem);
  const locais = fs.readdirSync(path.join(pasta, 'backups')).filter((f) => f.endsWith('.db.gz'));
  assert.equal(locais.length, GUARDA);
  assert.ok(!locais.includes('kits-2026-01-01.db.gz'), 'a mais antiga saiu');
  assert.equal(d.arquivos.size, GUARDA);
  assert.ok(d.arquivos.has(e.local.arquivo), 'a de hoje está no Drive');
  assert.ok(!d.arquivos.has('kits-2026-01-03.db.gz'));
  assert.ok([...d.imagens].some((f) => f.endsWith('abc.png')), 'imagens enviadas');
  assert.equal(e.drive.noDrive, GUARDA);

  // a cópia abre como banco de verdade, com os dados dentro
  const tmp = path.join(pasta, 'restaurado.db');
  fs.writeFileSync(tmp, zlib.gunzipSync(fs.readFileSync(path.join(pasta, 'backups', e.local.arquivo))));
  const r = new DatabaseSync(tmp);
  assert.equal(r.prepare('SELECT nome FROM times').get().nome, 'Palmeiras');
  r.close();

  // estado para a tela do painel
  const est = bk.estado();
  assert.equal(est.driveLigado, true);
  assert.equal(est.locais.length, GUARDA);
});

test('sem Drive ligado: só a cópia local; falha no Drive aparece como erro', async () => {
  const { db, pasta } = banco();
  const semDrive = criaBackup(db, pasta, { destino: '' });
  const e1 = await semDrive.faz();
  assert.equal(e1.ultimo.ok, true);
  assert.equal(e1.drive, undefined);
  const quebrado = criaBackup(db, pasta, { destino: 'drive:x', executa: async () => { throw new Error('token expirado'); } });
  const e2 = await quebrado.faz();
  assert.equal(e2.ultimo.ok, false);
  assert.match(e2.erro.mensagem, /token expirado/);
});

test('baixar tudo: .tar.gz com banco, imagens e leia-me', async () => {
  const { db, pasta } = banco();
  const bk = criaBackup(db, pasta, { destino: '' });
  const res = new PassThrough();
  let cab;
  res.writeHead = (s, hdr) => { cab = { s, hdr }; };
  const partes = [];
  res.on('data', (c) => partes.push(c));
  await bk.baixaTudo(res);
  assert.equal(cab.s, 200);
  assert.match(cab.hdr['Content-Disposition'], /kits-backup-\d{4}-\d\d-\d\d\.tar\.gz/);
  const arq = path.join(pasta, 'b.tar.gz');
  fs.writeFileSync(arq, Buffer.concat(partes));
  const lista = execFileSync('tar', ['-tzf', arq]).toString();
  assert.match(lista, /kits\.db/);
  assert.match(lista, /LEIA-ME\.txt/);
  assert.match(lista, /originais\/ab\/abc\.png/);
  assert.deepEqual(fs.readdirSync(pasta).filter((f) => f.startsWith('.baixar-')), [], 'pasta temporária apagada');
});
