// Servidor do painel. Sem framework: o Node já traz o necessário.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { abreBanco } from './db.js';
import * as auth from './auth.js';
import { criaApi } from './api.js';
import { criaImagens } from './imagens.js';
import { criaGerador, ASSETS } from './site/gera.js';
import { criaBackup } from './backup.js';

const PUBLICO = fileURLToPath(new URL('../publico/', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
};
const SEGURANCA = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
};
const LIMITE_JSON = 64 * 1024;

export function criaServidor(db, cfg = config) {
  const COOKIE = cfg.https ? '__Host-kits' : 'kits_sessao';
  const base = cfg.base;
  const img = criaImagens(db, cfg.dados);
  const trataApi = criaApi(db, img);
  const site = criaGerador(db, img, cfg);
  const backup = criaBackup(db, cfg.dados, cfg.backup);
  if (cfg.backupAutomatico !== false) backup.agenda();
  site.agenda(0);
  // uma vez por dia (horário de Brasília) o site é refeito: destaque da home e contagem de dias dependem da data
  let dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  setInterval(() => {
    const d = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    if (d !== dia) { dia = d; site.agenda(0); }
  }, 10 * 60 * 1000).unref();

  const responde = (res, status, corpo, tipo, extra = {}) => {
    res.writeHead(status, { ...SEGURANCA, 'Content-Type': tipo, 'Cache-Control': 'no-store', ...extra });
    res.end(corpo);
  };
  const json = (res, status, obj, extra) => responde(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', extra);
  const vai = (res, para) => responde(res, 303, '', 'text/plain', { Location: base + para });

  const cookie = (valor, segundos) =>
    `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${segundos}${cfg.https ? '; Secure' : ''}`;
  const leCookie = (req) => {
    for (const parte of String(req.headers.cookie || '').split(';')) {
      const [k, ...v] = parte.trim().split('=');
      if (k === COOKIE) return v.join('=');
    }
    return '';
  };

  // Atrás do Traefik, o IP do visitante é o último da lista X-Forwarded-For (o que o próprio Traefik anotou).
  const ipDe = (req) => {
    if (cfg.confiaProxy) {
      const lista = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (lista.length) return lista.at(-1);
    }
    return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  };

  // Pedidos que mudam algo só valem vindos do próprio painel (protege contra sites de terceiros).
  const mesmaOrigem = (req) => {
    const origem = req.headers.origin;
    const host = (cfg.confiaProxy && req.headers['x-forwarded-host']) || req.headers.host;
    if (!origem || !host) return false;
    try { return new URL(origem).host === host; } catch { return false; }
  };

  const leJson = (req) => new Promise((ok, falha) => {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return falha(Object.assign(new Error('Formato inválido.'), { status: 415 }));
    let tam = 0; const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > LIMITE_JSON) { falha(Object.assign(new Error('Pedido grande demais.'), { status: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => {
      try { ok(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); }
      catch { falha(Object.assign(new Error('Formato inválido.'), { status: 400 })); }
    });
    req.on('error', falha);
  });

  // Corpo cru (imagens, planilhas), com limite de tamanho.
  const leBruto = (req, limite) => new Promise((ok, falha) => {
    const declarado = Number(req.headers['content-length'] || 0);
    if (declarado > limite) { req.resume(); return falha(Object.assign(new Error(`Arquivo grande demais (máximo ${Math.round(limite / 1048576)} MB).`), { status: 413 })); }
    let tam = 0; const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > limite) { falha(Object.assign(new Error(`Arquivo grande demais (máximo ${Math.round(limite / 1048576)} MB).`), { status: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });

  // As regras de conteúdo valem no servidor e no navegador: o mesmo arquivo serve aos dois.
  const COMPARTILHADOS = { 'js/regras.js': fileURLToPath(new URL('./regras.js', import.meta.url)) };
  const arquivo = (res, rel, cache) => {
    const caminho = COMPARTILHADOS[rel] || path.resolve(PUBLICO, '.' + path.posix.normalize('/' + rel));
    if (!COMPARTILHADOS[rel] && !caminho.startsWith(PUBLICO)) return responde(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
    fs.readFile(caminho, (e, dados) => {
      if (e) return responde(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
      responde(res, 200, dados, TIPOS[path.extname(caminho)] || 'application/octet-stream', cache ? { 'Cache-Control': 'private, max-age=300' } : {});
    });
  };

  async function trata(req, res) {
    const url = new URL(req.url, 'http://painel');
    let p = url.pathname;
    if (base) {
      if (p === base) return vai(res, '/');
      if (!p.startsWith(base + '/')) return responde(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
      p = p.slice(base.length);
    }
    const m = req.method;
    const leitura = m === 'GET' || m === 'HEAD';
    if (!leitura && !mesmaOrigem(req)) return json(res, 403, { erro: 'Pedido recusado: origem desconhecida.' });

    if (leitura && p.startsWith('/publico/')) return arquivo(res, p.slice('/publico/'.length), true);

    const sessao = auth.leSessao(db, leCookie(req));

    if (leitura && p === '/entrar') return sessao ? vai(res, '/') : arquivo(res, 'entrar.html');
    if (leitura && p === '/') return sessao ? arquivo(res, 'painel.html') : vai(res, '/entrar');

    if (m === 'POST' && p === '/api/entrar') {
      const corpo = await leJson(req);
      const ip = ipDe(req);
      const email = String(corpo.email || '').trim().toLowerCase().slice(0, 254);
      const s = auth.espera(db, ip, email);
      if (s) return json(res, 429, { erro: `Muitas tentativas erradas. Tente de novo em ${Math.ceil(s / 60)} min.` }, { 'Retry-After': String(s) });
      const u = await auth.confereLogin(db, email, corpo.senha);
      auth.registraTentativa(db, ip, email, !!u);
      if (!u) return json(res, 401, { erro: 'E-mail ou senha incorretos.' });
      const token = auth.criaSessao(db, u.id, ip, req.headers['user-agent']);
      return json(res, 200, { ok: true }, { 'Set-Cookie': cookie(token, auth.DIAS_SESSAO * 86400) });
    }

    // prévia da página do jogo, dentro do editor (só para quem está logado)
    if (leitura && p.startsWith('/previa/')) {
      if (!sessao) return responde(res, 401, 'Entre no painel.', 'text/plain; charset=utf-8');
      const pj = /^\/previa\/jogo\/(\d+)$/.exec(p), pa = /^\/previa\/a\/([\w.-]+)$/.exec(p);
      const moldura = { 'Content-Security-Policy': SEGURANCA['Content-Security-Policy'].replace("frame-ancestors 'none'", "frame-ancestors 'self'"), 'X-Frame-Options': 'SAMEORIGIN' };
      if (pj) { const html = site.previaJogo(pj[1]); return html ? responde(res, 200, html, 'text/html; charset=utf-8', moldura) : responde(res, 404, 'Jogo não encontrado', 'text/plain; charset=utf-8'); }
      if (pa && fs.existsSync(path.join(ASSETS, pa[1]))) return responde(res, 200, fs.readFileSync(path.join(ASSETS, pa[1])), TIPOS[path.extname(pa[1])] || 'application/octet-stream', { 'Cache-Control': 'private, max-age=300' });
      return responde(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
    }

    if (p.startsWith('/api/')) {
      if (!sessao) return json(res, 401, { erro: 'Sua sessão terminou. Entre de novo.' });
      if (m === 'GET' && p === '/api/site') return json(res, 200, site.estado());
      if (m === 'POST' && p === '/api/site/gerar') { site.agenda(0); return json(res, 200, { ok: true }); }
      if (m === 'GET' && p === '/api/backup') return json(res, 200, backup.estado());
      if (m === 'POST' && p === '/api/backup/agora') { const e = await backup.faz('pedido no painel'); return json(res, e.ultimo?.ok ? 200 : 500, e.ultimo?.ok ? { ok: true } : { erro: 'A cópia falhou: ' + (e.erro?.mensagem || 'motivo desconhecido') }); }
      if (m === 'GET' && p === '/api/backup/baixar') return backup.baixaTudo(res, SEGURANCA);
      const bl = m === 'GET' && /^\/api\/backup\/copia\/(kits-\d{4}-\d\d-\d\d\.db\.gz)$/.exec(p);
      if (bl) {
        const f = backup.caminhoLocal(bl[1]);
        if (!f) return json(res, 404, { erro: 'Cópia não encontrada.' });
        res.writeHead(200, { ...SEGURANCA, 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="${bl[1]}"`, 'Cache-Control': 'no-store' });
        return void fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
      }
      if (m === 'GET' && p === '/api/eu') return json(res, 200, { email: sessao.email });
      if (m === 'GET' && p === '/api/aparelhos') return json(res, 200, { aparelhos: auth.aparelhos(db, sessao.usuarioId, sessao.chave) });
      if (m === 'POST' && p === '/api/sair') {
        auth.encerraSessao(db, sessao.chave);
        return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
      }
      if (m === 'POST' && p === '/api/sair-de-todos') {
        auth.encerraTodas(db, sessao.usuarioId);
        return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
      }
      let respondido = false;
      const c = {
        req, metodo: m, caminho: p, query: url.searchParams, sessao,
        corpo: () => leJson(req),
        bruto: (limite) => leBruto(req, limite),
        envia: (status, corpo, tipo, extra) => { respondido = true; responde(res, status, corpo, tipo, extra); },
        arquivo: (caminho, tipo, extra) => {
          respondido = true;
          res.writeHead(200, { ...SEGURANCA, 'Content-Type': tipo, ...extra });
          fs.createReadStream(caminho).on('error', () => res.destroy()).pipe(res);
        },
      };
      const r = await trataApi(c);
      if (!r.achou) return json(res, 404, { erro: 'Não encontrado.' });
      // qualquer mudança nos cadastros refaz o site (envio de imagem sozinho não muda nada)
      if (m !== 'GET' && p !== '/api/imagens' && !p.includes('/planilha') || (p.includes('/planilha') && c.query.get('confirmar') === '1')) site.agenda();
      if (!respondido) return json(res, 200, r.resposta ?? { ok: true });
      return;
    }

    return responde(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
  }

  return http.createServer((req, res) => {
    trata(req, res).catch((e) => {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      if (!res.headersSent) json(res, status, { erro: status === 500 ? 'Algo deu errado no servidor.' : e.message });
    });
  });
}

// Rodando direto (npm start): abre o banco e escuta na porta.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const db = abreBanco(path.join(config.dados, 'kits.db'));
  const temUsuario = db.prepare('SELECT count(*) AS n FROM usuarios').get().n > 0;
  criaServidor(db).listen(config.porta, () => {
    console.log(`Painel em http://localhost:${config.porta}${config.base}/`);
    if (!temUsuario) console.log('Ainda não há usuário. Crie com: npm run senha -- seu@email.com');
  });
}
