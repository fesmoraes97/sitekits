import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { abreBanco } from '../src/db.js';
import * as auth from '../src/auth.js';
import { criaServidor } from '../src/servidor.js';
import { limpaSvg } from '../src/imagens.js';
import { leCsv, interpreta } from '../src/planilha.js';

async function painel(t) {
  const db = abreBanco(':memory:');
  db.prepare('INSERT INTO usuarios (email, senha) VALUES (?, ?)').run('d@k.com', await auth.embaralhaSenha('senha-certa-123'));
  const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'kits-'));
  const srv = criaServidor(db, { base: '', https: false, confiaProxy: false, dados });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  const raiz = `http://127.0.0.1:${srv.address().port}`;
  const r = await fetch(raiz + '/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: raiz }, body: JSON.stringify({ email: 'd@k.com', senha: 'senha-certa-123' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const pede = async (metodo, p, corpo, tipo = 'application/json') => {
    const res = await fetch(raiz + p, {
      method: metodo, headers: { cookie, Origin: raiz, ...(corpo !== undefined && { 'Content-Type': tipo }) },
      body: corpo === undefined ? undefined : tipo === 'application/json' ? JSON.stringify(corpo) : corpo,
    });
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, corpo: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()), tipo: ct };
  };
  return { db, dados, pede, get: (p) => pede('GET', p), post: (p, c, t2) => pede('POST', p, c, t2), del: (p) => pede('DELETE', p) };
}

const png = (w = 300, h = 270, cor = '#c7ff00') =>
  sharp({ create: { width: w, height: h, channels: 4, background: cor } }).png().toBuffer();

test('SVG: tira script, eventos e links externos e mantém o desenho', () => {
  const sujo = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" onload="alert(1)">
    <script>alert(2)</script><foreignObject><div>x</div></foreignObject>
    <defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>
    <a href="javascript:alert(3)"><rect width="5" height="5" fill="url(#g)"/></a>
    <image href="https://malicioso.com/x.png" width="1" height="1"/>
    <style>@import url(https://malicioso.com/a.css);</style>
    <path d="M0 0h10v10z" fill="#131428" onclick="alert(4)"/></svg>`;
  const limpo = limpaSvg(sujo);
  for (const proibido of ['script', 'onload', 'onclick', 'javascript', 'foreignObject', 'malicioso', '@import']) assert.ok(!limpo.includes(proibido), proibido);
  assert.match(limpo, /<path/);
  assert.match(limpo, /url\(#g\)/);
  assert.throws(() => limpaSvg('<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>'));
});

test('planilha CSV: entende ; , datas e horários, aponta erros por linha', () => {
  const linhas = leCsv('﻿Rodada;Data;Horário;Mandante;Visitante;Estádio\n34;05/11/2026;19h30;PAL;remo;Nubank Parque\n34;31/02/2026;25:00;XXX;PAL;\n\n');
  const times = [{ id: 1, sigla: 'PAL', nome: 'Palmeiras' }, { id: 2, sigla: 'REM', nome: 'Remo' }];
  const r = interpreta(linhas.map((l) => l.map((c) => c.replace(/^﻿/, ''))), { times, comp: { formato: 'pontos', ano: 2026 } });
  assert.equal(r.jogos.length, 1);
  assert.deepEqual([r.jogos[0].data, r.jogos[0].hora, r.jogos[0].mandante_id, r.jogos[0].visitante_id], ['2026-11-05', '19:30', 1, 2]);
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0], /Linha 3: .*não existe.*horário.*XXX/);
  // mata-mata: time ainda indefinido vira rótulo
  const m = interpreta([['fase', 'mandante', 'visitante'], ['Oitavas de final', '1º do Grupo A', 'PAL']], { times, comp: { formato: 'grupos', ano: 2026 } });
  assert.equal(m.erros.length, 0);
  assert.deepEqual([m.jogos[0].fase, m.jogos[0].mandante_rotulo, m.jogos[0].visitante_id], ['oitavas', '1º do Grupo A', 1]);
});

test('cadastro completo: time, competição, planilha, camisa e jogo até publicar', async (t) => {
  const { get, post, del } = await painel(t);

  // imagens
  assert.equal((await post('/api/imagens', Buffer.from('não sou imagem'), 'application/octet-stream')).status, 400);
  const escudo = (await post('/api/imagens', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>x</script><circle cx="5" cy="5" r="5"/></svg>', 'image/svg+xml')).corpo;
  assert.equal(escudo.formato, 'svg');
  const mini = await get(`/api/imagens/${escudo.id}?w=120`);
  assert.equal(mini.status, 200); assert.equal(mini.tipo, 'image/webp');
  const frente = (await post('/api/imagens', await png(), 'image/png')).corpo;
  const frente2 = (await post('/api/imagens', await png(), 'image/png')).corpo;
  assert.equal(frente.id, frente2.id, 'mesmo arquivo vira uma imagem só');
  const costas = (await post('/api/imagens', await png(300, 270, '#2b2ff0'), 'image/png')).corpo;

  // times
  const pal = (await post('/api/times', { sigla: 'pal', nome: 'Palmeiras', tipo: 'clube', estadio: 'Nubank Parque', cidade: 'São Paulo/SP', escudo_id: escudo.id })).corpo.id;
  const rem = (await post('/api/times', { sigla: 'REM', nome: 'Remo', tipo: 'clube' })).corpo.id;
  const dup = await post('/api/times', { sigla: 'PAL', nome: 'Outro', tipo: 'clube' });
  assert.equal(dup.status, 400); assert.match(dup.corpo.erro, /já é do Palmeiras/);
  assert.equal((await get('/api/times')).corpo.times.length, 2);

  // competição + planilha
  const comp = (await post('/api/competicoes', { nome: 'Brasileirão', ano: 2026, inicio: '2026-01-28', fim: '2026-12-02', participantes: 'clubes', formato: 'pontos', camisas: '2d' })).corpo.id;
  assert.equal((await get(`/api/competicoes/${comp}`)).corpo.slug, 'brasileirao-2026');
  const csv = 'rodada;data;horario;mandante;visitante\n34;05/11/2026;19:30;PAL;REM\n38;02/12/2026;;Remo;Palmeiras\n';
  const previa = await post(`/api/competicoes/${comp}/planilha`, csv, 'text/csv');
  assert.equal(previa.corpo.total, 2); assert.equal(previa.corpo.erros.length, 0);
  assert.equal((await get(`/api/competicoes/${comp}`)).corpo.jogos, 0, 'a prévia não grava');
  assert.equal((await post(`/api/competicoes/${comp}/planilha?confirmar=1`, csv, 'text/csv')).corpo.importados, 2);
  const repetida = await post(`/api/competicoes/${comp}/planilha?confirmar=1`, csv, 'text/csv');
  assert.equal(repetida.corpo.erros.length, 2, 'importar de novo acusa jogos repetidos');
  const lista = (await get(`/api/competicoes/${comp}/jogos`)).corpo;
  assert.deepEqual(lista.paradas.map((p) => p.chave), ['r34', 'r38']);
  const jogo = lista.jogos[0];
  assert.equal(jogo.mandante, 'Palmeiras');

  // acervo
  const semFrente = await post('/api/camisas', { time_id: pal, ano: 2026, tipo: 'ESPECIAL' });
  assert.match(semFrente.corpo.erro, /frente/);
  const camPal = (await post('/api/camisas', { time_id: pal, ano: 2026, tipo: 'ESPECIAL', frente_id: frente.id, costas_id: costas.id })).corpo.id;
  const camRem = (await post('/api/camisas', { time_id: rem, ano: 2026, tipo: 'RESERVA', frente_id: frente.id })).corpo.id;
  const v2 = (await post(`/api/camisas/${camPal}/versoes`, { descricao: 'novo patrocínio nas costas', frente_id: frente.id, costas_id: costas.id })).corpo.id;
  const acervo = (await get(`/api/camisas?time=${pal}`)).corpo.camisas;
  assert.equal(acervo[0].versoes.length, 2);
  const vRem = (await get(`/api/camisas?time=${rem}`)).corpo.camisas[0].versoes[0].id;

  // jogo: publicar sem o mínimo é recusado e diz o que falta
  let r = await post(`/api/jogos/${jogo.id}`, { acao: 'publicar', encerrado: true, gols_mandante: 6, gols_visitante: 1 });
  assert.equal(r.status, 400); assert.match(r.corpo.erro, /frente da camisa do Palmeiras.*tipo da camisa do Remo/);
  // mais gols na lista que no placar
  r = await post(`/api/jogos/${jogo.id}`, { encerrado: true, gols_mandante: 0, gols_visitante: 1, gols: [{ lado: 'mandante', jogador: 'X' }] });
  assert.equal(r.status, 400);
  // camisa de outro time é recusada
  r = await post(`/api/jogos/${jogo.id}`, { encerrado: true, gols_mandante: 1, gols_visitante: 0, lados: { mandante: { versao_id: vRem } } });
  assert.match(r.corpo.erro, /outro time/);
  // completo o suficiente: publica; o tipo vem da camisa do acervo
  const completo = {
    encerrado: true, gols_mandante: 6, gols_visitante: 1,
    gols: [{ lado: 'mandante', jogador: 'Flaco López', minuto: '54' }, { lado: 'mandante', jogador: 'Flaco López', minuto: '80' }, { lado: 'visitante', jogador: 'Zé Welison', minuto: '45+1' }],
    lados: { mandante: { versao_id: v2 }, visitante: { versao_id: vRem } },
  };
  r = await post(`/api/jogos/${jogo.id}`, { ...completo, acao: 'publicar' });
  assert.equal(r.status, 200, JSON.stringify(r.corpo)); assert.equal(r.corpo.situacao, 'no_ar');
  const j = (await get(`/api/jogos/${jogo.id}`)).corpo;
  assert.equal(j.lados.mandante.tipo, 'ESPECIAL');
  assert.equal(j.lados.mandante.costas, costas.id);
  assert.equal(j.lados.visitante.costas, null, 'sem costas, a camisa fica parada');
  assert.ok(j.analise.extra.includes('autores dos gols do Palmeiras'), 'placar 6 e só 2 autores');
  assert.equal(j.analise.falta.length, 0);

  // no ar, não dá para tirar o mínimo nem excluir o que está em uso
  r = await post(`/api/jogos/${jogo.id}`, { ...completo, lados: { mandante: {}, visitante: { versao_id: vRem } } });
  assert.match(r.corpo.erro, /está no ar/);
  assert.equal((await del(`/api/versoes/${v2}`)).status, 409);
  assert.equal((await del(`/api/camisas/${camPal}`)).status, 409);
  assert.equal((await del(`/api/jogos/${jogo.id}`)).status, 409);
  assert.equal((await del(`/api/competicoes/${comp}`)).status, 409);
  assert.equal((await del(`/api/times/${pal}`)).status, 409);
  // tirar do ar volta a rascunho
  r = await post(`/api/jogos/${jogo.id}`, { ...completo, acao: 'tirar' });
  assert.equal(r.corpo.situacao, 'rascunho');
  void camRem;
});

test('mata-mata: jogo sem times definidos, pênaltis obrigatórios no empate', async (t) => {
  const { post, get } = await painel(t);
  const a = (await post('/api/times', { sigla: 'BRA', nome: 'Brasil', tipo: 'selecao' })).corpo.id;
  const b = (await post('/api/times', { sigla: 'MAR', nome: 'Marrocos', tipo: 'selecao' })).corpo.id;
  const comp = (await post('/api/competicoes', { nome: 'Copa do Mundo', ano: 2026, participantes: 'selecoes', formato: 'grupos', camisas: '3d' })).corpo.id;
  const csv = 'fase;grupo;rodada;data;horario;mandante;visitante\ngrupos;C;1;13/06/2026;19:00;BRA;MAR\noitavas;;;04/07/2026;17:00;1º do Grupo C;2º do Grupo F\n';
  assert.equal((await post(`/api/competicoes/${comp}/planilha?confirmar=1`, csv, 'text/csv')).corpo.importados, 2);
  const L = (await get(`/api/competicoes/${comp}/jogos?parada=oitavas`)).corpo;
  assert.deepEqual(L.paradas.map((p) => p.chave), ['gC', 'oitavas']);
  assert.equal(L.jogos[0].mandante, '1º do Grupo C');
  const id = L.jogos[0].id;
  // ainda sem times: dá para salvar, não dá para dar placar
  let r = await post(`/api/jogos/${id}`, { encerrado: true, gols_mandante: 1, gols_visitante: 1 });
  assert.equal(r.status, 200);
  assert.equal((await get(`/api/jogos/${id}`)).corpo.gols_mandante, null);
  // times definidos, empate sem pênaltis: falta
  const img = (await post('/api/imagens', await png(), 'image/png')).corpo.id;
  const lados = { mandante: { frente_propria_id: img, tipo: 'TITULAR' }, visitante: { frente_propria_id: img, tipo: 'RESERVA' } };
  r = await post(`/api/jogos/${id}`, { acao: 'publicar', mandante_id: a, visitante_id: b, encerrado: true, gols_mandante: 1, gols_visitante: 1, prorrogacao: true, lados });
  assert.match(r.corpo.erro, /pênaltis/);
  r = await post(`/api/jogos/${id}`, { acao: 'publicar', mandante_id: a, visitante_id: b, encerrado: true, gols_mandante: 1, gols_visitante: 1, prorrogacao: true, penaltis: true, penaltis_mandante: 4, penaltis_visitante: 3, lados });
  assert.equal(r.corpo.situacao, 'no_ar');
  const j = (await get(`/api/jogos/${id}`)).corpo;
  assert.deepEqual([j.prorrogacao, j.penaltis_mandante, j.penaltis_visitante], [1, 4, 3]);
});

test('estádios: lista sai dos jogos, imagem vale pelo nome sem acento', async (t) => {
  const { post, get } = await painel(t);
  await post('/api/times', { sigla: 'PAL', nome: 'Palmeiras', tipo: 'clube', estadio: 'Nubank Parque', cidade: 'São Paulo/SP' });
  await post('/api/times', { sigla: 'REM', nome: 'Remo', tipo: 'clube' });
  const comp = (await post('/api/competicoes', { nome: 'Brasileirão', ano: 2026, participantes: 'clubes', formato: 'pontos', camisas: '2d' })).corpo.id;
  const csv = 'rodada;mandante;visitante;estadio;cidade\n1;PAL;REM;Estádio do Mangueirão;Belém/PA\n2;REM;PAL;estadio do mangueirao;Belém/PA\n';
  assert.equal((await post(`/api/competicoes/${comp}/planilha?confirmar=1`, csv, 'text/csv')).corpo.importados, 2);
  let { estadios } = (await get('/api/estadios')).corpo;
  assert.deepEqual(estadios.map((e) => [e.nome, e.jogos]), [['Estádio do Mangueirão', 2], ['Nubank Parque', 0]]);
  const im = (await post('/api/imagens', await png(184, 120), 'image/png')).corpo;
  assert.equal((await post('/api/estadios', { nome: 'ESTADIO DO MANGUEIRÃO', imagem_id: im.id })).status, 200);
  ({ estadios } = (await get('/api/estadios')).corpo);
  assert.equal(estadios[0].imagem_id, im.id);
  assert.equal(estadios[1].imagem_id, null);
  assert.equal((await post('/api/estadios', { nome: '', imagem_id: im.id })).status, 400);
});
