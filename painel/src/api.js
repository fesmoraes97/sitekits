// Rotas do painel (só para quem está logado): clubes, competições, planilha, camisas, jogos e imagens.
import { TIPOS, FASES, MATA, ehMata, rotuloFase } from './regras.js';
import { leLinhas, interpreta, modeloCsv, sem } from './planilha.js';
import { montaJogo, LADOS } from './jogos.js';
import { LIMITE_IMAGEM } from './imagens.js';

const erro = (m, status = 400) => Object.assign(new Error(m), { status });

// --- conferência dos campos que chegam do navegador
const texto = (v, max = 120) => String(v ?? '').trim().slice(0, max);
function inteiro(v, nome, min = 0, max = 999) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw erro(`${nome}: use um número de ${min} a ${max}.`);
  return n;
}
function data(v, nome = 'Data') {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v + 'T12:00:00Z'))) throw erro(`${nome} inválida.`);
  return v;
}
function hora(v) {
  if (!v) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw erro('Horário inválido. Use 16:00.');
  return v;
}
const opcao = (v, lista, nome) => { if (!lista.includes(v)) throw erro(`${nome} inválido.`); return v; };
const sigla = (v) => { const s = texto(v, 3).toUpperCase(); if (!/^[A-Z0-9]{3}$/.test(s)) throw erro('A sigla precisa ter 3 letras.'); return s; };
const slugDe = (nome, ano) => `${sem(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${ano}`;
const ordenaPt = (a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base', numeric: true });

export function criaApi(db, img) {
  const rotas = [];
  const rota = (metodo, padrao, fn) =>
    rotas.push({ metodo, re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>\\d+)') + '$'), fn });
  const tx = (fn) => {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const existeImagem = (id, nome) => {
    if (id == null || id === '') return null;
    const n = Number(id);
    if (!db.prepare('SELECT 1 FROM imagens WHERE id = ?').get(n)) throw erro(`${nome}: imagem não encontrada.`);
    return n;
  };
  const pega = (sql, ...p) => db.prepare(sql).get(...p);
  const todos = (sql, ...p) => db.prepare(sql).all(...p);

  // ---------------------------------------------------------------- imagens
  rota('POST', '/api/imagens', async (c) => {
    const buf = await c.bruto(LIMITE_IMAGEM);
    if (!buf.length) throw erro('Arquivo vazio.');
    let nome = '';
    try { nome = decodeURIComponent(String(c.req.headers['x-nome-arquivo'] || '')); } catch { /* nome é só informativo */ }
    return img.guarda(buf, nome);
  });

  rota('GET', '/api/imagens/:id', async (c) => {
    const larguras = [120, 240, 480, 960, 1600];
    const w = Number(c.query.get('w')) || 480;
    const l = await img.leve(Number(c.p.id), larguras.includes(w) ? w : 480);
    if (!l) throw erro('Imagem não encontrada.', 404);
    c.arquivo(l.caminho, 'image/webp', { 'Cache-Control': 'private, max-age=31536000, immutable' });
  });

  // ---------------------------------------------------------------- times
  rota('GET', '/api/times', () => {
    const lista = todos(`SELECT t.*, (SELECT count(*) FROM jogos WHERE mandante_id = t.id OR visitante_id = t.id) AS jogos,
                         (SELECT count(*) FROM camisas WHERE time_id = t.id) AS camisas FROM times t`);
    return { times: lista.sort((a, b) => ordenaPt(a.nome, b.nome)) };
  });

  rota('POST', '/api/times', async (c) => {
    const b = await c.corpo();
    const t = {
      sigla: sigla(b.sigla),
      nome: texto(b.nome, 60),
      tipo: opcao(b.tipo, ['clube', 'selecao'], 'Tipo'),
      estadio: texto(b.estadio),
      cidade: texto(b.cidade, 80),
      escudo_id: existeImagem(b.escudo_id, 'Escudo'),
    };
    if (!t.nome) throw erro('Falta o nome.');
    const outro = pega('SELECT id, nome FROM times WHERE sigla = ? AND id IS NOT ?', t.sigla, b.id ?? null);
    if (outro) throw erro(`A sigla ${t.sigla} já é do ${outro.nome}.`);
    if (b.id) {
      const r = db.prepare('UPDATE times SET sigla=?, nome=?, tipo=?, estadio=?, cidade=?, escudo_id=? WHERE id=?')
        .run(t.sigla, t.nome, t.tipo, t.estadio, t.cidade, t.escudo_id, Number(b.id));
      if (!r.changes) throw erro('Time não encontrado.', 404);
      return { id: Number(b.id) };
    }
    const r = db.prepare('INSERT INTO times (sigla, nome, tipo, estadio, cidade, escudo_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(t.sigla, t.nome, t.tipo, t.estadio, t.cidade, t.escudo_id);
    return { id: Number(r.lastInsertRowid) };
  });

  rota('DELETE', '/api/times/:id', (c) => {
    const id = Number(c.p.id);
    const uso = pega(`SELECT (SELECT count(*) FROM jogos WHERE mandante_id = ?1 OR visitante_id = ?1) AS j,
                             (SELECT count(*) FROM camisas WHERE time_id = ?1) AS c,
                             (SELECT count(*) FROM competicao_times WHERE time_id = ?1) AS p`, id);
    if (uso.j || uso.c || uso.p) throw erro('Esse time está em jogos, camisas ou competições. Tire de lá antes de excluir.', 409);
    db.prepare('DELETE FROM times WHERE id = ?').run(id);
    return { ok: true };
  });

  // ---------------------------------------------------------------- estádios
  // A lista sai dos próprios jogos (e do estádio de casa dos times): nada para cadastrar à mão.
  rota('GET', '/api/estadios', () => {
    const m = new Map();
    const soma = (nome, cidade, n) => {
      const nm = texto(nome); if (!nm) return;
      const k = sem(nm), e = m.get(k) || { chave: k, nome: nm, cidade: '', jogos: 0, imagem_id: null };
      e.cidade ||= cidade || ''; e.jogos += n; m.set(k, e);
    };
    for (const r of todos("SELECT estadio, cidade, count(*) AS n FROM jogos WHERE estadio <> '' GROUP BY estadio, cidade")) soma(r.estadio, r.cidade, r.n);
    for (const r of todos("SELECT estadio, cidade FROM times WHERE estadio <> ''")) soma(r.estadio, r.cidade, 0);
    for (const r of todos('SELECT chave, imagem_id FROM estadios')) if (m.has(r.chave)) m.get(r.chave).imagem_id = r.imagem_id;
    return { estadios: [...m.values()].sort((a, b) => ordenaPt(a.nome, b.nome)) };
  });

  rota('POST', '/api/estadios', async (c) => {
    const b = await c.corpo();
    const nome = texto(b.nome);
    if (!nome) throw erro('Falta o nome do estádio.');
    const imagem = existeImagem(b.imagem_id, 'Imagem do estádio');
    db.prepare('INSERT INTO estadios (chave, nome, imagem_id) VALUES (?, ?, ?) ON CONFLICT(chave) DO UPDATE SET nome = excluded.nome, imagem_id = excluded.imagem_id')
      .run(sem(nome), nome, imagem);
    return { ok: true };
  });

  // ---------------------------------------------------------------- competições
  const contagem = `(SELECT count(*) FROM jogos WHERE competicao_id = c.id) AS jogos,
                    (SELECT count(*) FROM jogos WHERE competicao_id = c.id AND situacao = 'no_ar') AS no_ar`;

  rota('GET', '/api/competicoes', () => ({
    competicoes: todos(`SELECT c.*, ${contagem} FROM competicoes c ORDER BY ano DESC, coalesce(inicio, '9999') DESC, nome`),
  }));

  rota('GET', '/api/competicoes/:id', (c) => {
    const comp = pega(`SELECT c.*, ${contagem} FROM competicoes c WHERE id = ?`, Number(c.p.id));
    if (!comp) throw erro('Competição não encontrada.', 404);
    comp.times = todos(`SELECT t.id, t.sigla, t.nome, t.tipo, t.escudo_id, ct.grupo FROM competicao_times ct JOIN times t ON t.id = ct.time_id
                        WHERE ct.competicao_id = ?`, comp.id).sort((a, b) => ordenaPt(a.nome, b.nome));
    return comp;
  });

  rota('POST', '/api/competicoes', async (c) => {
    const b = await c.corpo();
    const comp = {
      nome: texto(b.nome, 80),
      ano: inteiro(b.ano, 'Ano', 1900, 2100),
      inicio: data(b.inicio, 'Data de início'),
      fim: data(b.fim, 'Data de fim'),
      participantes: opcao(b.participantes, ['clubes', 'selecoes'], 'Participantes'),
      formato: opcao(b.formato, ['pontos', 'grupos'], 'Formato'),
      camisas: opcao(b.camisas, ['2d', '3d'], 'Camisas'),
      logo_id: existeImagem(b.logo_id, 'Logo'),
    };
    if (!comp.nome) throw erro('Falta o nome.');
    if (!comp.ano) throw erro('Falta o ano.');
    if (comp.inicio && comp.fim && comp.fim < comp.inicio) throw erro('O fim vem antes do início.');
    comp.slug = texto(b.slug, 60) ? texto(b.slug, 60).toLowerCase() : slugDe(comp.nome, comp.ano);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(comp.slug)) throw erro('Endereço inválido: use letras minúsculas, números e hífen.');
    const repetida = pega('SELECT id FROM competicoes WHERE (slug = ? OR (nome = ? AND ano = ?)) AND id IS NOT ?', comp.slug, comp.nome, comp.ano, b.id ?? null);
    if (repetida) throw erro('Já existe uma competição com esse nome e ano (ou esse endereço).');
    const campos = Object.keys(comp);
    if (b.id) {
      const atual = pega('SELECT formato FROM competicoes WHERE id = ?', Number(b.id));
      if (!atual) throw erro('Competição não encontrada.', 404);
      if (atual.formato !== comp.formato && pega('SELECT 1 FROM jogos WHERE competicao_id = ?', Number(b.id)))
        throw erro('Não dá para trocar o formato de uma competição que já tem jogos.');
      db.prepare(`UPDATE competicoes SET ${campos.map((k) => k + ' = ?').join(', ')} WHERE id = ?`).run(...campos.map((k) => comp[k]), Number(b.id));
      return { id: Number(b.id) };
    }
    const r = db.prepare(`INSERT INTO competicoes (${campos.join(', ')}) VALUES (${campos.map(() => '?').join(', ')})`).run(...campos.map((k) => comp[k]));
    return { id: Number(r.lastInsertRowid) };
  });

  rota('DELETE', '/api/competicoes/:id', (c) => {
    const id = Number(c.p.id);
    if (pega("SELECT 1 FROM jogos WHERE competicao_id = ? AND situacao = 'no_ar'", id))
      throw erro('Essa competição tem jogos no ar. Tire os jogos do ar antes de excluir.', 409);
    tx(() => {
      db.prepare('DELETE FROM gols WHERE jogo_id IN (SELECT id FROM jogos WHERE competicao_id = ?)').run(id);
      db.prepare('DELETE FROM jogo_lados WHERE jogo_id IN (SELECT id FROM jogos WHERE competicao_id = ?)').run(id);
      db.prepare('DELETE FROM jogos WHERE competicao_id = ?').run(id);
      db.prepare('DELETE FROM competicao_times WHERE competicao_id = ?').run(id);
      db.prepare('DELETE FROM competicoes WHERE id = ?').run(id);
    });
    return { ok: true };
  });

  // Quem joga (e em que grupo). Substitui a lista inteira.
  rota('POST', '/api/competicoes/:id/times', async (c) => {
    const id = Number(c.p.id), b = await c.corpo();
    const comp = pega('SELECT formato FROM competicoes WHERE id = ?', id);
    if (!comp) throw erro('Competição não encontrada.', 404);
    const lista = (Array.isArray(b.times) ? b.times : []).map((t) => ({
      id: Number(t.id),
      grupo: comp.formato === 'grupos' ? texto(t.grupo, 3).toUpperCase().replace(/^GRUPO\s*/, '') || null : null,
    }));
    const ids = new Set(lista.map((t) => t.id));
    for (const t of lista) if (!pega('SELECT 1 FROM times WHERE id = ?', t.id)) throw erro('Time não encontrado.');
    const emJogo = todos('SELECT DISTINCT t.id, t.nome FROM jogos j JOIN times t ON t.id IN (j.mandante_id, j.visitante_id) WHERE j.competicao_id = ?', id)
      .filter((t) => !ids.has(t.id));
    if (emJogo.length) throw erro(`Não dá para tirar ${emJogo.map((t) => t.nome).join(', ')}: já tem jogo cadastrado.`);
    tx(() => {
      db.prepare('DELETE FROM competicao_times WHERE competicao_id = ?').run(id);
      const ins = db.prepare('INSERT INTO competicao_times (competicao_id, time_id, grupo) VALUES (?, ?, ?)');
      for (const t of lista) if (ids.delete(t.id)) ins.run(id, t.id, t.grupo);
    });
    return { ok: true, total: lista.length };
  });

  rota('GET', '/api/planilha-modelo', (c) => {
    const f = c.query.get('formato') === 'grupos' ? 'grupos' : 'pontos';
    c.envia(200, modeloCsv(f), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="jogos-modelo-${f}.csv"` });
  });

  // Planilha de jogos: sem ?confirmar=1 só confere e mostra; com, grava tudo de uma vez.
  rota('POST', '/api/competicoes/:id/planilha', async (c) => {
    const id = Number(c.p.id);
    const comp = pega('SELECT * FROM competicoes WHERE id = ?', id);
    if (!comp) throw erro('Competição não encontrada.', 404);
    const buf = await c.bruto(10 * 1024 * 1024);
    let linhas;
    try { linhas = await leLinhas(buf); } catch { throw erro('Não consegui ler a planilha. Salve como .xlsx ou .csv e tente de novo.'); }
    const daComp = todos('SELECT t.id, t.sigla, t.nome FROM competicao_times ct JOIN times t ON t.id = ct.time_id WHERE ct.competicao_id = ?', id);
    const times = daComp.length ? daComp : todos('SELECT id, sigla, nome FROM times');
    const { jogos, erros } = interpreta(linhas, { times, comp });
    // jogo repetido (mesma fase/rodada e mesmos times) já cadastrado ou duas vezes na planilha
    const vistos = new Set();
    for (const j of jogos) {
      if (!j.mandante_id) continue;
      const k = [j.fase, j.rodada, j.grupo, j.mandante_id, j.visitante_id].join('|');
      const ja = pega('SELECT 1 FROM jogos WHERE competicao_id = ? AND fase = ? AND rodada IS ? AND mandante_id = ? AND visitante_id = ?', id, j.fase, j.rodada, j.mandante_id, j.visitante_id);
      if (ja || vistos.has(k)) erros.push(`Linha ${j.linha}: ${j.mandante_nome} x ${j.visitante_nome} ${ja ? 'já está cadastrado' : 'aparece duas vezes'}.`);
      vistos.add(k);
    }
    if (c.query.get('confirmar') !== '1' || erros.length) {
      return { total: jogos.length, erros, jogos: jogos.slice(0, 500).map((j) => ({ ...j, fase_rotulo: rotuloFase(j) })) };
    }
    const ordem = (j) => [MATA.indexOf(j.fase), j.rodada ?? 0, j.data ?? '9999', j.hora ?? '99', j.linha];
    jogos.sort((a, b) => { const x = ordem(a), y = ordem(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; });
    tx(() => {
      let n = pega('SELECT coalesce(max(numero), 0) AS n FROM jogos WHERE competicao_id = ?', id).n;
      const ins = db.prepare(`INSERT INTO jogos (competicao_id, numero, fase, rodada, grupo, data, hora, estadio, cidade, mandante_id, visitante_id, mandante_rotulo, visitante_rotulo)
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      const poeTime = db.prepare('INSERT OR IGNORE INTO competicao_times (competicao_id, time_id, grupo) VALUES (?, ?, ?)');
      const estadioPadrao = db.prepare('SELECT estadio, cidade FROM times WHERE id = ?');
      for (const j of jogos) {
        const casa = j.mandante_id ? estadioPadrao.get(j.mandante_id) : null;
        ins.run(id, ++n, j.fase, j.rodada, j.grupo, j.data, j.hora, j.estadio || (!ehMata(j.fase) && casa?.estadio) || '',
          j.cidade || (!ehMata(j.fase) && j.estadio === '' && casa?.cidade) || '', j.mandante_id, j.visitante_id, j.mandante_rotulo, j.visitante_rotulo);
        for (const t of [j.mandante_id, j.visitante_id]) if (t) poeTime.run(id, t, j.fase === 'grupos' ? j.grupo : null);
      }
    });
    return { importados: jogos.length };
  });

  // Lista de jogos para o painel, por "parada" (rodada, grupo ou fase do mata-mata).
  rota('GET', '/api/competicoes/:id/jogos', (c) => {
    const id = Number(c.p.id);
    const comp = pega('SELECT * FROM competicoes WHERE id = ?', id);
    if (!comp) throw erro('Competição não encontrada.', 404);
    const resumo = todos(`SELECT fase, rodada, grupo, count(*) AS n, sum(gols_mandante IS NOT NULL) AS encerrados, sum(situacao = 'no_ar') AS no_ar
                          FROM jogos WHERE competicao_id = ? GROUP BY fase, CASE WHEN fase = 'rodada' THEN rodada END, CASE WHEN fase = 'grupos' THEN grupo END`, id);
    const paradas = resumo.map((r) => {
      const chave = r.fase === 'rodada' ? `r${r.rodada}` : r.fase === 'grupos' ? `g${r.grupo}` : r.fase;
      const rotulo = r.fase === 'rodada' ? `Rodada ${r.rodada}` : r.fase === 'grupos' ? `Grupo ${r.grupo}` : FASES[r.fase];
      const ordem = r.fase === 'rodada' ? r.rodada : r.fase === 'grupos' ? 1000 + r.grupo.charCodeAt(0) : 2000 + MATA.indexOf(r.fase);
      return { chave, rotulo, ordem, total: r.n, encerrados: r.encerrados, no_ar: r.no_ar };
    }).sort((a, b) => a.ordem - b.ordem);
    // abre na última parada com jogo encerrado (como o site: "abre na última rodada disputada")
    const pedida = c.query.get('parada');
    const atual = paradas.find((p) => p.chave === pedida) || [...paradas].reverse().find((p) => p.encerrados) || paradas[0];
    let jogos = [];
    if (atual) {
      const k = atual.chave;
      const filtro = /^r\d+$/.test(k) ? ["fase = 'rodada' AND rodada = ?", Number(k.slice(1))]
        : MATA.includes(k) ? ['fase = ?', k]
        : ["fase = 'grupos' AND grupo = ?", k.slice(1)];
      jogos = todos(`SELECT id FROM jogos WHERE competicao_id = ? AND ${filtro[0]} ORDER BY coalesce(data, '9999'), coalesce(hora, '99'), numero`, id, filtro[1])
        .map(({ id: jid }) => {
          const j = montaJogo(db, jid);
          return {
            id: j.id, numero: j.numero, data: j.data, hora: j.hora, situacao: j.situacao, fase: rotuloFase(j),
            mandante: j.mandante?.nome || j.mandante_rotulo || 'A definir', visitante: j.visitante?.nome || j.visitante_rotulo || 'A definir',
            gols_mandante: j.gols_mandante, gols_visitante: j.gols_visitante, penaltis_mandante: j.penaltis_mandante, penaltis_visitante: j.penaltis_visitante,
            falta: j.analise.falta, extra: j.analise.extra,
          };
        });
    }
    return { competicao: { id: comp.id, nome: comp.nome, ano: comp.ano, formato: comp.formato }, paradas, atual: atual?.chave ?? null, jogos };
  });

  // ---------------------------------------------------------------- camisas (acervo)
  const camisasDe = (where, ...p) => todos(
    `SELECT c.*, t.nome AS time_nome, t.sigla FROM camisas c JOIN times t ON t.id = c.time_id ${where} ORDER BY c.ano DESC, t.nome, c.tipo, c.nome`, ...p,
  ).map((c) => ({
    ...c,
    versoes: todos(`SELECT v.*, (SELECT count(*) FROM jogo_lados WHERE versao_id = v.id) AS usos FROM camisa_versoes v WHERE camisa_id = ? ORDER BY numero`, c.id),
  }));

  rota('GET', '/api/camisas', (c) => {
    const t = Number(c.query.get('time')) || null;
    return { camisas: t ? camisasDe('WHERE c.time_id = ?', t) : camisasDe('') };
  });

  rota('POST', '/api/camisas', async (c) => {
    const b = await c.corpo();
    const cam = {
      time_id: Number(b.time_id),
      ano: inteiro(b.ano, 'Ano', 1900, 2100),
      tipo: opcao(b.tipo, TIPOS, 'Tipo'),
      nome: texto(b.nome, 60),
    };
    if (!pega('SELECT 1 FROM times WHERE id = ?', cam.time_id)) throw erro('Escolha o time.');
    if (!cam.ano) throw erro('Falta o ano.');
    const igual = pega('SELECT id FROM camisas WHERE time_id = ? AND ano = ? AND tipo = ? AND nome = ? AND id IS NOT ?', cam.time_id, cam.ano, cam.tipo, cam.nome, b.id ?? null);
    if (igual) throw erro(`Já existe essa camisa no acervo${cam.nome ? '' : '. Para ter duas do mesmo tipo no ano, dê um nome a esta (ex.: Outubro Rosa)'}.`);
    if (b.id) {
      const r = db.prepare('UPDATE camisas SET time_id = ?, ano = ?, tipo = ?, nome = ? WHERE id = ?').run(cam.time_id, cam.ano, cam.tipo, cam.nome, Number(b.id));
      if (!r.changes) throw erro('Camisa não encontrada.', 404);
      // o tipo mostrado nos jogos que usam esta camisa acompanha a mudança
      db.prepare('UPDATE jogo_lados SET tipo = ? WHERE versao_id IN (SELECT id FROM camisa_versoes WHERE camisa_id = ?) AND frente_propria_id IS NULL').run(cam.tipo, Number(b.id));
      return { id: Number(b.id) };
    }
    const frente = existeImagem(b.frente_id, 'Frente');
    if (!frente) throw erro('Falta a arte da frente.');
    const costas = existeImagem(b.costas_id, 'Costas');
    return tx(() => {
      const r = db.prepare('INSERT INTO camisas (time_id, ano, tipo, nome) VALUES (?, ?, ?, ?)').run(cam.time_id, cam.ano, cam.tipo, cam.nome);
      const cid = Number(r.lastInsertRowid);
      db.prepare('INSERT INTO camisa_versoes (camisa_id, numero, descricao, frente_id, costas_id) VALUES (?, 1, ?, ?, ?)').run(cid, '', frente, costas);
      return { id: cid };
    });
  });

  rota('POST', '/api/camisas/:id/versoes', async (c) => {
    const cid = Number(c.p.id), b = await c.corpo();
    if (!pega('SELECT 1 FROM camisas WHERE id = ?', cid)) throw erro('Camisa não encontrada.', 404);
    const v = { descricao: texto(b.descricao, 120), frente_id: existeImagem(b.frente_id, 'Frente'), costas_id: existeImagem(b.costas_id, 'Costas') };
    if (!v.frente_id) throw erro('Falta a arte da frente.');
    if (b.id) {
      const r = db.prepare('UPDATE camisa_versoes SET descricao = ?, frente_id = ?, costas_id = ? WHERE id = ? AND camisa_id = ?').run(v.descricao, v.frente_id, v.costas_id, Number(b.id), cid);
      if (!r.changes) throw erro('Versão não encontrada.', 404);
      return { id: Number(b.id) };
    }
    const n = pega('SELECT coalesce(max(numero), 0) + 1 AS n FROM camisa_versoes WHERE camisa_id = ?', cid).n;
    const r = db.prepare('INSERT INTO camisa_versoes (camisa_id, numero, descricao, frente_id, costas_id) VALUES (?, ?, ?, ?, ?)').run(cid, n, v.descricao, v.frente_id, v.costas_id);
    return { id: Number(r.lastInsertRowid) };
  });

  rota('DELETE', '/api/camisas/:id', (c) => {
    const cid = Number(c.p.id);
    if (pega('SELECT 1 FROM jogo_lados WHERE versao_id IN (SELECT id FROM camisa_versoes WHERE camisa_id = ?)', cid))
      throw erro('Essa camisa está em um jogo. Troque lá antes de excluir.', 409);
    tx(() => { db.prepare('DELETE FROM camisa_versoes WHERE camisa_id = ?').run(cid); db.prepare('DELETE FROM camisas WHERE id = ?').run(cid); });
    return { ok: true };
  });

  rota('DELETE', '/api/versoes/:id', (c) => {
    const vid = Number(c.p.id);
    const v = pega('SELECT camisa_id FROM camisa_versoes WHERE id = ?', vid);
    if (!v) throw erro('Versão não encontrada.', 404);
    if (pega('SELECT 1 FROM jogo_lados WHERE versao_id = ?', vid)) throw erro('Essa versão está em um jogo. Troque lá antes de excluir.', 409);
    if (pega('SELECT count(*) AS n FROM camisa_versoes WHERE camisa_id = ?', v.camisa_id).n < 2) throw erro('É a única versão. Para tirar, exclua a camisa.', 409);
    db.prepare('DELETE FROM camisa_versoes WHERE id = ?').run(vid);
    return { ok: true };
  });

  // ---------------------------------------------------------------- jogos
  rota('POST', '/api/jogos', async (c) => {
    const b = await c.corpo();
    const comp = pega('SELECT * FROM competicoes WHERE id = ?', Number(b.competicao_id));
    if (!comp) throw erro('Competição não encontrada.', 404);
    const j = dadosBasicos(b, comp);
    const n = pega('SELECT coalesce(max(numero), 0) + 1 AS n FROM jogos WHERE competicao_id = ?', comp.id).n;
    const casa = j.mandante_id ? pega('SELECT estadio, cidade FROM times WHERE id = ?', j.mandante_id) : null;
    if (!j.estadio && casa?.estadio && !ehMata(j.fase)) { j.estadio = casa.estadio; j.cidade ||= casa.cidade; }
    const r = db.prepare(`INSERT INTO jogos (competicao_id, numero, fase, rodada, grupo, data, hora, estadio, cidade, mandante_id, visitante_id, mandante_rotulo, visitante_rotulo)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(comp.id, n, j.fase, j.rodada, j.grupo, j.data, j.hora, j.estadio, j.cidade, j.mandante_id, j.visitante_id, j.mandante_rotulo, j.visitante_rotulo);
    return { id: Number(r.lastInsertRowid) };
  });

  function dadosBasicos(b, comp) {
    const fase = comp.formato === 'pontos' ? 'rodada' : opcao(b.fase, ['grupos', ...MATA], 'Fase');
    const j = {
      fase,
      rodada: inteiro(b.rodada, 'Rodada', 1, 99),
      grupo: fase === 'grupos' ? texto(b.grupo, 3).toUpperCase() || null : null,
      data: data(b.data),
      hora: hora(b.hora),
      estadio: texto(b.estadio),
      cidade: texto(b.cidade, 80),
      mandante_id: b.mandante_id ? Number(b.mandante_id) : null,
      visitante_id: b.visitante_id ? Number(b.visitante_id) : null,
      mandante_rotulo: texto(b.mandante_rotulo, 60),
      visitante_rotulo: texto(b.visitante_rotulo, 60),
    };
    if (fase === 'rodada' && !j.rodada) throw erro('Falta a rodada.');
    if (fase === 'grupos' && !j.grupo) throw erro('Falta o grupo.');
    for (const l of LADOS) {
      if (j[`${l}_id`] && !pega('SELECT 1 FROM times WHERE id = ?', j[`${l}_id`])) throw erro('Time não encontrado.');
      if (!j[`${l}_id`] && !ehMata(fase)) throw erro(`Escolha o ${l}.`);
    }
    if (j.mandante_id && j.mandante_id === j.visitante_id) throw erro('Mandante e visitante são o mesmo time.');
    return j;
  }

  rota('GET', '/api/jogos/:id', (c) => {
    const j = montaJogo(db, Number(c.p.id));
    if (!j) throw erro('Jogo não encontrado.', 404);
    j.competicao = pega('SELECT id, nome, ano, formato, camisas, slug FROM competicoes WHERE id = ?', j.competicao_id);
    // camisas do acervo de cada time (as do ano da competição primeiro)
    j.acervo = {};
    for (const l of LADOS) {
      const t = j[l];
      j.acervo[l] = t ? camisasDe('WHERE c.time_id = ?', t.id).sort((a, b) => (b.ano === j.competicao.ano) - (a.ano === j.competicao.ano) || b.ano - a.ano) : [];
    }
    j.times = j.competicao && todos('SELECT t.id, t.nome FROM competicao_times ct JOIN times t ON t.id = ct.time_id WHERE ct.competicao_id = ?', j.competicao_id)
      .sort((a, b) => ordenaPt(a.nome, b.nome));
    return j;
  });

  rota('POST', '/api/jogos/:id', async (c) => {
    const id = Number(c.p.id), b = await c.corpo();
    const atual = pega('SELECT * FROM jogos WHERE id = ?', id);
    if (!atual) throw erro('Jogo não encontrado.', 404);
    const comp = pega('SELECT * FROM competicoes WHERE id = ?', atual.competicao_id);
    const acao = opcao(b.acao || 'salvar', ['salvar', 'publicar', 'tirar'], 'Ação');
    const base = dadosBasicos({ ...atual, ...b }, comp);
    const encerrado = !!b.encerrado && base.mandante_id && base.visitante_id;
    const placar = {
      gols_mandante: encerrado ? inteiro(b.gols_mandante ?? 0, 'Gols', 0, 30) ?? 0 : null,
      gols_visitante: encerrado ? inteiro(b.gols_visitante ?? 0, 'Gols', 0, 30) ?? 0 : null,
      prorrogacao: encerrado && ehMata(base.fase) && b.prorrogacao ? 1 : 0,
      penaltis_mandante: null, penaltis_visitante: null,
    };
    if (encerrado && ehMata(base.fase) && b.penaltis && placar.gols_mandante === placar.gols_visitante) {
      placar.penaltis_mandante = inteiro(b.penaltis_mandante ?? 0, 'Pênaltis', 0, 50) ?? 0;
      placar.penaltis_visitante = inteiro(b.penaltis_visitante ?? 0, 'Pênaltis', 0, 50) ?? 0;
      if (placar.penaltis_mandante === placar.penaltis_visitante) throw erro('Nos pênaltis alguém precisa vencer.');
    }
    // gols: no máximo o placar de cada lado
    const gols = encerrado ? (Array.isArray(b.gols) ? b.gols : []).map((g) => ({
      lado: opcao(g.lado, LADOS, 'Lado do gol'),
      jogador: texto(g.jogador, 60),
      minuto: texto(g.minuto, 7),
      contra: g.contra ? 1 : 0,
      penalti: g.penalti && !g.contra ? 1 : 0,
    })).filter((g) => g.jogador || g.minuto) : [];
    for (const g of gols) if (g.minuto && !/^\d{1,3}(\+\d{1,2})?$/.test(g.minuto)) throw erro(`Minuto "${g.minuto}" inválido. Use 45 ou 45+2.`);
    for (const l of LADOS) {
      const max = l === 'mandante' ? placar.gols_mandante : placar.gols_visitante;
      if (gols.filter((g) => g.lado === l).length > max) throw erro('Há mais gols na lista do que no placar.');
    }
    // camisas e manequins de cada lado
    const lados = {};
    for (const l of LADOS) {
      const x = b.lados?.[l] || {};
      const tid = base[`${l}_id`];
      const versao = x.versao_id ? pega('SELECT v.id, c.time_id, c.tipo FROM camisa_versoes v JOIN camisas c ON c.id = v.camisa_id WHERE v.id = ?', Number(x.versao_id)) : null;
      if (x.versao_id && !versao) throw erro('Camisa do acervo não encontrada.');
      if (versao && versao.time_id !== tid) throw erro('A camisa escolhida é de outro time.');
      lados[l] = {
        versao_id: versao?.id ?? null,
        frente_propria_id: existeImagem(x.frente_propria_id, 'Frente'),
        costas_propria_id: existeImagem(x.costas_propria_id, 'Costas'),
        tipo: x.tipo ? opcao(x.tipo, TIPOS, 'Tipo') : versao?.tipo ?? null,
        linha_id: existeImagem(x.linha, 'Manequim de linha'),
        goleiro_id: existeImagem(x.goleiro, 'Manequim do goleiro'),
      };
    }
    const resto = { arbitro: texto(b.arbitro, 80), arbitragem_id: existeImagem(b.arbitragem_id, 'Arbitragem') };

    tx(() => {
      const campos = { ...base, ...placar, ...resto };
      db.prepare(`UPDATE jogos SET ${Object.keys(campos).map((k) => k + ' = ?').join(', ')}, atualizado = datetime('now') WHERE id = ?`).run(...Object.values(campos), id);
      db.prepare('DELETE FROM jogo_lados WHERE jogo_id = ?').run(id);
      const insL = db.prepare('INSERT INTO jogo_lados (jogo_id, lado, versao_id, frente_propria_id, costas_propria_id, tipo, linha_id, goleiro_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const l of LADOS) { const x = lados[l]; insL.run(id, l, x.versao_id, x.frente_propria_id, x.costas_propria_id, x.tipo, x.linha_id, x.goleiro_id); }
      db.prepare('DELETE FROM gols WHERE jogo_id = ?').run(id);
      const insG = db.prepare('INSERT INTO gols (jogo_id, lado, jogador, minuto, contra, penalti, ordem) VALUES (?, ?, ?, ?, ?, ?, ?)');
      gols.forEach((g, i) => insG.run(id, g.lado, g.jogador, g.minuto, g.contra, g.penalti, i));
      // situação: publicar exige o mínimo; um jogo no ar que perdeu o mínimo não pode ser salvo assim
      const { analise } = montaJogo(db, id);
      let situacao = atual.situacao === 'a_preencher' ? 'rascunho' : atual.situacao;
      if (acao === 'tirar') situacao = 'rascunho';
      if (acao === 'publicar' || (acao === 'salvar' && situacao === 'no_ar')) {
        if (analise.falta.length) throw erro(`${acao === 'publicar' ? 'Para publicar' : 'Este jogo está no ar. Para salvar'}, falta ${analise.falta.join(', ')}.`);
        situacao = 'no_ar';
      }
      db.prepare('UPDATE jogos SET situacao = ? WHERE id = ?').run(situacao, id);
    });
    c.mudou?.(id);
    return { ok: true, situacao: pega('SELECT situacao FROM jogos WHERE id = ?', id).situacao };
  });

  rota('DELETE', '/api/jogos/:id', (c) => {
    const id = Number(c.p.id);
    const j = pega('SELECT situacao FROM jogos WHERE id = ?', id);
    if (!j) throw erro('Jogo não encontrado.', 404);
    if (j.situacao === 'no_ar') throw erro('Esse jogo está no ar. Tire do ar antes de excluir.', 409);
    tx(() => {
      db.prepare('DELETE FROM gols WHERE jogo_id = ?').run(id);
      db.prepare('DELETE FROM jogo_lados WHERE jogo_id = ?').run(id);
      db.prepare('DELETE FROM jogos WHERE id = ?').run(id);
    });
    return { ok: true };
  });

  return async function trataApi(c) {
    for (const r of rotas) {
      if (r.metodo !== c.metodo) continue;
      const m = r.re.exec(c.caminho);
      if (m) { c.p = m.groups || {}; return { achou: true, resposta: await r.fn(c) }; }
    }
    return { achou: false };
  };
}

export const _teste = { slugDe };
