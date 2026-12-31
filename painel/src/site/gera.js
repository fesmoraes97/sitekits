// Gera o site inteiro em páginas prontas, numa pasta nova, e troca de uma vez só (o visitante nunca
// vê um site pela metade). Se o painel cair, o site continua no ar: são só arquivos.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { carrega, situacoes, destaque, hojeBrasilia } from './dados.js';
import * as P from './paginas.js';

export const ASSETS = fileURLToPath(new URL('../../site/a/', import.meta.url));

// largura de cada uso das imagens
// manequins aparecem com ~200 px de altura: 240 de largura dá ~700 de altura, sobra para telas de alta densidade
const LARGURA = { escudo: 240, logo: 600, camisa: 1600, mini: 480, manequim: 240, estadio: 240 };
// SVG acima disso (em geral com foto embutida) vai como WebP: um escudo de 40 px não precisa de 1 MB
const SVG_LEVE = 30 * 1024;

// impressão digital dos arquivos do site: muda o endereço quando o arquivo muda (cache longo e seguro)
function versoesAssets() {
  const v = {};
  for (const f of fs.readdirSync(ASSETS)) v[f] = crypto.createHash('sha1').update(fs.readFileSync(path.join(ASSETS, f))).digest('hex').slice(0, 8);
  return v;
}

export function criaGerador(db, img, cfg) {
  const RAIZ = path.join(cfg.dados, 'site-builds');
  const ATUAL = path.join(cfg.dados, 'site'); // link para a versão no ar
  let rodando = null, pendente = false, timer = null;
  let ultimo = { quando: null, paginas: 0, erro: null, duracao: 0 };

  async function gera() {
    const t0 = Date.now();
    const B = cfg.siteBase || '';
    const hoje = hojeBrasilia();
    const pasta = path.join(RAIZ, new Date().toISOString().replace(/[:.]/g, '-'));
    fs.mkdirSync(path.join(pasta, 'i'), { recursive: true });
    const precisa = new Map(); // nome do arquivo -> {id, uso}
    const vers = versoesAssets();
    const ctx = {
      B, hoje, indexar: !!cfg.indexar, origem: cfg.origem || '',
      a: (nome) => `${B}/a/${nome}?v=${vers[nome] || '0'}`,
      img: (id, uso) => {
        const o = img.original(id);
        if (!o) return '';
        const svgDireto = o.formato === 'svg' && (uso === 'escudo' || uso === 'logo') && fs.statSync(o.caminho).size <= SVG_LEVE;
        const nome = svgDireto ? `${o.hash.slice(0, 20)}.svg` : `${o.hash.slice(0, 20)}-${LARGURA[uso]}.webp`;
        precisa.set(nome, { id, uso, svg: nome.endsWith('.svg'), caminho: o.caminho });
        return `${B}/i/${nome}`;
      },
    };
    const { times, comps } = carrega(db);
    ctx.times = times;
    ctx.sit = situacoes(comps, hoje);
    let n = 0;
    const escreve = (rel, html) => {
      const f = path.join(pasta, rel);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, html); n++;
    };

    escreve('index.html', P.home(ctx, comps, destaque(comps, ctx.sit, hoje)));
    for (const c of comps) {
      const ps = P.paradas(c);
      const base = `c/${c.slug}`;
      if (!ps.length) { escreve(`${base}/index.html`, P.compVazia(ctx, c)); continue; }
      const render = (p) => (c.formato === 'pontos' ? P.compPontos(ctx, c, p, ps) : P.compGrupos(ctx, c, p, ps));
      escreve(`${base}/index.html`, render(P.paradaInicial(ps)));
      for (const p of ps) escreve(`${base}/${p.tipo}/${p.tipo === 'g' ? encodeURIComponent(String(p.chave).toLowerCase()) : p.chave}/index.html`, render(p));
      // jogo anterior e próximo: dentro da mesma rodada / grupo / fase
      for (const p of ps) p.jogos.forEach((j, i) => escreve(`j/${c.slug}/${j.numero}/index.html`, P.jogo(ctx, j, { ant: p.jogos[i - 1], prox: p.jogos[i + 1] })));
    }
    // times: só os que têm jogo em alguma competição
    const comJogo = [...times.values()].filter((t) => comps.some((c) => c.jogos.some((j) => j.m?.id === t.id || j.v?.id === t.id)));
    escreve('times/index.html', P.times(ctx, comJogo, ''));
    escreve('times/clubes/index.html', P.times(ctx, comJogo, 'clubes'));
    escreve('times/selecoes/index.html', P.times(ctx, comJogo, 'selecoes'));
    const busca = [];
    for (const t of comJogo) {
      const cs = comps.filter((c) => c.jogos.some((j) => j.m?.id === t.id || j.v?.id === t.id));
      const inicial = cs.find((c) => c.jogos.some((j) => j.pub && (j.m?.id === t.id || j.v?.id === t.id))) || cs[0];
      const pasta_t = `t/${t.sigla.toLowerCase()}`;
      escreve(`${pasta_t}/index.html`, P.time(ctx, t, cs, inicial));
      for (const c of cs) escreve(`${pasta_t}/${c.slug}/index.html`, P.time(ctx, t, cs, c));
      busca.push({ s: t.sigla, n: t.nome, u: P.url.time(B, t), c: cs.map((c) => `${c.nome} ${c.ano}`) });
    }
    escreve('busca.json', JSON.stringify(busca.sort((a, b) => a.n.localeCompare(b.n, 'pt'))));
    escreve('sobre/index.html', P.sobre(ctx));
    escreve('404.html', P.naoEncontrada(ctx));
    if (ctx.indexar && ctx.origem) {
      const urls = ['/', '/times/', '/sobre/', ...comps.map((c) => P.url.comp('', c)), ...comps.flatMap((c) => c.jogos.filter((j) => j.pub).map((j) => P.url.jogo('', j)))];
      escreve('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${ctx.origem}${B}/sitemap.xml\n`);
      escreve('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${P.h(ctx.origem + B + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
    }

    // arquivos do site e imagens leves
    fs.mkdirSync(path.join(pasta, 'a'));
    for (const f of fs.readdirSync(ASSETS)) fs.copyFileSync(path.join(ASSETS, f), path.join(pasta, 'a', f));
    for (const [nome, x] of precisa) {
      const destino = path.join(pasta, 'i', nome);
      const origem = x.svg ? x.caminho : (await img.leve(x.id, LARGURA[x.uso])).caminho;
      try { fs.linkSync(origem, destino); } catch { fs.copyFileSync(origem, destino); }
    }

    // troca de uma vez: o link "site" passa a apontar para a pasta nova
    const tmp = ATUAL + '.novo';
    fs.rmSync(tmp, { force: true });
    fs.symlinkSync(path.relative(cfg.dados, pasta), tmp);
    if (fs.existsSync(ATUAL) && !fs.lstatSync(ATUAL).isSymbolicLink()) fs.rmSync(ATUAL, { recursive: true });
    fs.renameSync(tmp, ATUAL);
    // guarda só as duas últimas versões
    const velhas = fs.readdirSync(RAIZ).sort().slice(0, -2);
    for (const v of velhas) fs.rmSync(path.join(RAIZ, v), { recursive: true, force: true });
    ultimo = { quando: new Date().toISOString(), paginas: n, imagens: precisa.size, erro: null, duracao: Date.now() - t0 };
    return ultimo;
  }

  // Pedidos em sequência viram uma geração só (espera 1,5 s de calmaria). Nunca duas ao mesmo tempo.
  function agenda(espera = 1500) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (rodando) { pendente = true; return; }
      rodando = gera().catch((e) => { console.error('Falha ao gerar o site:', e); ultimo = { ...ultimo, erro: e.message }; })
        .finally(() => { rodando = null; if (pendente) { pendente = false; agenda(0); } });
    }, espera);
    timer.unref?.();
  }

  // página de um jogo para a prévia do painel (imagens e arquivos servidos pelo próprio painel)
  function previaJogo(id) {
    const hoje = hojeBrasilia();
    const { times, comps } = carrega(db, { previa: Number(id) });
    const ctx = {
      B: '', hoje, indexar: false, origem: '', times, sit: situacoes(comps, hoje),
      a: (nome) => `../../previa/a/${nome}`,
      img: (iid, uso) => `../../api/imagens/${iid}?w=${{ escudo: 240, logo: 480, camisa: 1600, mini: 480, manequim: 240, estadio: 240 }[uso]}`,
    };
    for (const c of comps) {
      const j = c.jogos.find((x) => x.id === Number(id));
      if (j) return P.jogo(ctx, j);
    }
    return null;
  }

  return { gera, agenda, previaJogo, estado: () => ({ ...ultimo, gerando: !!rodando }) };
}
