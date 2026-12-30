import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abreBanco } from '../src/db.js';
import * as auth from '../src/auth.js';
import { criaServidor } from '../src/servidor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const banco = () => abreBanco(':memory:');

test('estrutura do banco: regras básicas valem', () => {
  const db = banco();
  db.prepare("INSERT INTO times (sigla, nome, tipo) VALUES ('PAL','Palmeiras','clube'), ('REM','Remo','clube')").run();
  assert.throws(() => db.prepare("INSERT INTO times (sigla, nome, tipo) VALUES ('pa','X','clube')").run());
  db.prepare("INSERT INTO competicoes (slug, nome, ano, participantes, formato) VALUES ('bra26','Brasileirão',2026,'clubes','pontos')").run();
  // mesmo time dos dois lados: recusado
  assert.throws(() => db.prepare('INSERT INTO jogos (competicao_id, mandante_id, visitante_id) VALUES (1,1,1)').run());
  // placar pela metade: recusado
  assert.throws(() => db.prepare('INSERT INTO jogos (competicao_id, mandante_id, visitante_id, gols_mandante) VALUES (1,1,2,3)').run());
  db.prepare('INSERT INTO jogos (competicao_id, rodada, mandante_id, visitante_id, gols_mandante, gols_visitante) VALUES (1,34,1,2,6,1)').run();
  assert.equal(db.prepare('SELECT situacao FROM jogos').get().situacao, 'a_preencher');
});

test('senha: confere a certa e recusa a errada', async () => {
  const g = await auth.embaralhaSenha('uma senha bem comprida');
  assert.ok(!g.includes('uma senha'));
  assert.equal(await auth.confereSenha('uma senha bem comprida', g), true);
  assert.equal(await auth.confereSenha('outra', g), false);
});

test('limite: 5 erros do mesmo IP bloqueiam; acerto libera', () => {
  const db = banco();
  for (let i = 0; i < 4; i++) auth.registraTentativa(db, '1.1.1.1', 'a@b.co', false);
  assert.equal(auth.espera(db, '1.1.1.1', 'a@b.co'), 0);
  auth.registraTentativa(db, '1.1.1.1', 'a@b.co', false);
  assert.ok(auth.espera(db, '1.1.1.1', 'a@b.co') > 0);
  assert.equal(auth.espera(db, '2.2.2.2', 'x@b.co'), 0, 'outro IP e outro e-mail seguem livres');
  assert.equal(auth.espera(db, '1.1.1.1', 'a@b.co', Date.now() + auth.JANELA_MS + 1000), 0, 'passados 15 min, libera');
});

async function servidorDeTeste() {
  const db = banco();
  db.prepare('INSERT INTO usuarios (email, senha) VALUES (?, ?)').run('dono@kits.com', await auth.embaralhaSenha('senha-certa-123'));
  const srv = criaServidor(db, { base: '', https: false, confiaProxy: false, dados: fs.mkdtempSync(path.join(os.tmpdir(), 'kits-')) });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const raiz = `http://127.0.0.1:${srv.address().port}`;
  const post = (p, corpo, extra = {}) => fetch(raiz + p, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', Origin: raiz, ...extra }, body: JSON.stringify(corpo) });
  return { srv, raiz, post };
}

test('login de ponta a ponta', async (t) => {
  const { srv, raiz, post } = await servidorDeTeste();
  t.after(() => srv.close());

  // sem login, a raiz manda para a tela de entrar e a API recusa
  assert.equal((await fetch(raiz + '/', { redirect: 'manual' })).headers.get('location'), '/entrar');
  assert.equal((await fetch(raiz + '/api/eu')).status, 401);
  assert.equal((await fetch(raiz + '/entrar')).status, 200);

  // pedido vindo de outro site: recusado
  assert.equal((await post('/api/entrar', { email: 'dono@kits.com', senha: 'senha-certa-123' }, { Origin: 'https://malicioso.com' })).status, 403);

  // senha errada
  assert.equal((await post('/api/entrar', { email: 'dono@kits.com', senha: 'errada' })).status, 401);

  // senha certa (e-mail com maiúscula também vale)
  const r = await post('/api/entrar', { email: 'Dono@Kits.com', senha: 'senha-certa-123' });
  assert.equal(r.status, 200);
  const ck = r.headers.get('set-cookie');
  assert.match(ck, /HttpOnly/); assert.match(ck, /SameSite=Strict/);
  const cookie = ck.split(';')[0];

  const eu = await fetch(raiz + '/api/eu', { headers: { cookie } });
  assert.deepEqual(await eu.json(), { email: 'dono@kits.com' });
  assert.match(eu.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(raiz + '/', { headers: { cookie } })).status, 200);
  const ap = await (await fetch(raiz + '/api/aparelhos', { headers: { cookie } })).json();
  assert.equal(ap.aparelhos.length, 1); assert.equal(ap.aparelhos[0].atual, true);

  // sair encerra a sessão
  assert.equal((await post('/api/sair', {}, { cookie })).status, 200);
  assert.equal((await fetch(raiz + '/api/eu', { headers: { cookie } })).status, 401);

  // arquivo fora da pasta pública: não sai
  assert.equal((await fetch(raiz + '/publico/../src/auth.js')).status, 404);
  assert.equal((await fetch(raiz + '/publico/%2e%2e/src/auth.js')).status, 404);
});

test('login: bloqueia depois de 5 erros', async (t) => {
  const { srv, post } = await servidorDeTeste();
  t.after(() => srv.close());
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/entrar', { email: 'dono@kits.com', senha: 'x' })).status, 401);
  const r = await post('/api/entrar', { email: 'dono@kits.com', senha: 'senha-certa-123' });
  assert.equal(r.status, 429, 'mesmo com a senha certa, espera o bloqueio passar');
});
