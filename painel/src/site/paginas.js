// Monta o HTML de cada página do site. Recebe "ctx":
//   B        caminho base (ex.: "" ou "/provisorio")
//   img(id, uso)  endereço da imagem ("escudo", "logo", "camisa", "mini", "manequim")
//   a(nome)  endereço de um arquivo do site (css, js, ícones)
//   hoje, indexar, sit (situações das competições)
import { FASES, FASES_CURTAS, MATA, rotuloFase } from '../regras.js';
import { dataExtenso } from './dados.js';

export const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const SEM = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const dia = (iso) => new Date(iso + 'T12:00:00Z');
export const dc = (iso) => (iso ? `${String(dia(iso).getUTCDate()).padStart(2, '0')}/${MES[dia(iso).getUTCMonth()]}` : '');
const semana = (iso) => (iso ? SEM[dia(iso).getUTCDay()] : '');
export const horaTx = (hh) => (hh ? hh.replace(/^(\d\d):00$/, '$1H').replace(':', 'H') : '');
const nomeDe = (j, l) => (l === 'm' ? j.m?.nome || j.mr : j.v?.nome || j.vr) || 'A definir';
const siglaDe = (t, rot) => t?.sigla || (rot ? rot.slice(0, 3).toUpperCase() : '—');

// ---- endereços
export const url = {
  home: (B) => `${B}/`,
  comp: (B, c) => `${B}/c/${c.slug}/`,
  rodada: (B, c, n) => `${B}/c/${c.slug}/r/${n}/`,
  grupo: (B, c, g) => `${B}/c/${c.slug}/g/${encodeURIComponent(g.toLowerCase())}/`,
  fase: (B, c, f) => `${B}/c/${c.slug}/f/${f}/`,
  jogo: (B, j) => `${B}/j/${j.comp.slug}/${j.numero}/`,
  times: (B, f = '') => `${B}/times/${f && f + '/'}`,
  time: (B, t, c) => `${B}/t/${t.sigla.toLowerCase()}/${c ? c.slug + '/' : ''}`,
  sobre: (B) => `${B}/sobre/`,
};
export const paradaDe = (B, j) => (j.fase === 'rodada' ? url.rodada(B, j.comp, j.rodada) : j.fase === 'grupos' ? url.grupo(B, j.comp, j.grupo) : url.fase(B, j.comp, j.fase));

const escudo = (ctx, t, classe = 'ec', rot = '') =>
  t?.escudo_id ? `<img class="${classe} esc" src="${h(ctx.img(t.escudo_id, 'escudo'))}" alt="">` : `<span class="${classe} ecx" aria-hidden="true">${h(siglaDe(t, rot))}</span>`;
const logo = (ctx, c, cls = 'lt') => (c.logo_id ? `<img class="${cls} lg2" src="${h(ctx.img(c.logo_id, 'logo'))}" alt="">` : `<span class="${cls} x">${h(c.nome)}</span>`);
const situacao = (ctx, c) => { const s = ctx.sit.get(c); return `<span class="sv ${s.on ? 'on' : ''}">${h(s.texto)}</span>`; };
const migalha = (itens) => `<nav class="mg" aria-label="Você está em">${itens.map(([t, u]) => (u ? `<a href="${h(u)}">${h(t)}</a><span aria-hidden="true">›</span>` : `<span aria-current="page">${h(t)}</span>`)).join('')}</nav>`;
const SETA = { a: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m13 3-7 7 7 7"/></svg>', p: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m7 3 7 7-7 7"/></svg>' };

// ---- moldura comum
export function pagina(ctx, { titulo, descricao = '', secao = '', css = [], js = [], corpo, classe = '', canonico = '' }) {
  const t = titulo ? `${titulo} | Kits do Brasileirão` : 'Kits do Brasileirão: os uniformes de cada jogo';
  const d = descricao || 'O arquivo dos uniformes de cada jogo: camisas, goleiros e arbitragem.';
  return `<!DOCTYPE html><html lang="pt-BR" data-base="${h(ctx.B)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(t)}</title><meta name="description" content="${h(d)}">${ctx.indexar ? '' : '<meta name="robots" content="noindex,nofollow">'}
<meta property="og:title" content="${h(t)}"><meta property="og:description" content="${h(d)}"><meta property="og:type" content="website">${canonico && ctx.origem ? `<link rel="canonical" href="${h(ctx.origem + canonico)}"><meta property="og:url" content="${h(ctx.origem + canonico)}">` : ''}
<link rel="icon" href="${h(ctx.a('kits.svg'))}" type="image/svg+xml"><link rel="preload" href="${h(ctx.a('archivo.woff2'))}" as="font" type="font/woff2" crossorigin>
${['base.css', ...css].map((f) => `<link rel="stylesheet" href="${h(ctx.a(f))}">`).join('')}
${['site.js', ...js].map((f) => `<script src="${h(ctx.a(f))}" defer></script>`).join('')}
</head><body class="${classe}">
<header><a href="${h(url.home(ctx.B))}"><img src="${h(ctx.a('kits.svg'))}" alt="Kits do Brasileirão: ir para a home"></a>
<nav id="nv" aria-label="Seções"><a href="${h(url.home(ctx.B))}" ${secao === 'comp' ? 'aria-current="page"' : ''}>Competições</a><a href="${h(url.times(ctx.B))}" ${secao === 'times' ? 'aria-current="page"' : ''}>Clubes e seleções</a></nav>
<button class="bs" id="bh" type="button" aria-label="Buscar clube ou seleção" aria-expanded="false" aria-controls="bx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m16 16 6 6"/></svg>Buscar clube ou seleção</button>
<button class="mn" id="mn" type="button" aria-expanded="false" aria-controls="nv">Menu</button></header>
<div id="bx" hidden><label>Clube ou seleção<input type="text" id="bi" autocomplete="off" placeholder="Ex.: Palmeiras"></label><div id="br"></div></div>
<main id="m">${corpo}</main>
<footer><a href="${h(url.sobre(ctx.B))}">Sobre o projeto</a><a href="https://www.instagram.com/kitsbrasileirao/" rel="noopener">Instagram</a><span>Kits do Brasileirão</span></footer>
</body></html>`;
}

// ---- home
export function home(ctx, comps, destaque) {
  const anos = [...new Set(comps.map((c) => c.ano))].sort((a, b) => b - a);
  const d = destaque;
  const sd = d && ctx.sit.get(d);
  const corpo = (d ? `<section class="he"><div class="tx">${situacao(ctx, d)}<h1 class="x">${h(d.nome)} ${d.ano}</h1>
      ${sd.futuro ? `<p style="font-weight:700" data-comeca="${h(d.inicio)}">Faltam ${Math.round((Date.parse(d.inicio) - Date.parse(ctx.hoje)) / 864e5)} dias</p>` : ''}
      <a class="bx" href="${h(url.comp(ctx.B, d))}">Ver os jogos</a></div><div class="im">${logo(ctx, d)}</div></section>` : '<div class="vz"><h2>Em breve</h2></div>')
    + anos.map((a) => `<section class="an"><h2 class="x">${a}</h2>${comps.filter((c) => c.ano === a).map((c) => `<a class="cd ${ctx.sit.get(c).on ? 'on' : ''}" href="${h(url.comp(ctx.B, c))}"><span class="im">${logo(ctx, c)}</span><span class="tx"><strong class="x">${h(c.nome)}</strong>${situacao(ctx, c)}</span></a>`).join('')}</section>`).join('');
  return pagina(ctx, { titulo: '', secao: 'comp', css: ['wire.css'], corpo, canonico: '/' });
}

// ---- linha de jogo (lista da rodada, visual aprovado)
function linhaJogo(ctx, j) {
  const pen = j.pm != null ? `<small>(${j.pm}) pên. (${j.pv})</small>` : '';
  const meio = `<span class="m"><small>${h([semana(j.data), dc(j.data)].filter(Boolean).join(' • ') || 'Data a definir')}</small>${j.pub ? `<span class="pn x"><b>${j.gm}</b><b>${j.gv}</b></span>${pen || `<small>${h(horaTx(j.hora))}</small>`}` : `<span class="hr x">${h(horaTx(j.hora) || '—')}</span>`}</span>`;
  const rot = `${nomeDe(j, 'm')} ${j.pub ? `${j.gm} x ${j.gv}` : 'x'} ${nomeDe(j, 'v')}${j.pub ? '' : `, ${[dc(j.data), horaTx(j.hora)].filter(Boolean).join(' ')}`}`;
  return `<a class="j" href="${h(url.jogo(ctx.B, j))}" aria-label="${h(rot)}"><span class="nm a x">${h(nomeDe(j, 'm'))}</span>${escudo(ctx, j.m, 'ec', j.mr)}${meio}${escudo(ctx, j.v, 'ec f', j.vr)}<span class="nm f x">${h(nomeDe(j, 'v'))}</span></a>`;
}

const periodo = (js) => {
  const ds = js.map((j) => j.data).filter(Boolean).sort();
  if (!ds.length) return '';
  const [a, b] = [ds[0], ds.at(-1)];
  if (a === b) return `${dataExtenso(a)} de ${a.slice(0, 4)}`;
  const [, ma] = a.split('-'), [, mb] = b.split('-');
  return ma === mb ? `${Number(a.slice(8))} a ${dataExtenso(b)} de ${b.slice(0, 4)}` : `${dataExtenso(a)} a ${dataExtenso(b)} de ${b.slice(0, 4)}`;
};

function topoComp(ctx, c) {
  return migalha([['Competições', url.home(ctx.B)], [`${c.nome} ${c.ano}`]])
    + `<div class="tp">${logo(ctx, c)}<div class="ds"><h1 class="x">${h(c.nome)} ${c.ano}</h1><p>${situacao(ctx, c)}</p></div></div>`;
}

// paradas de uma competição: rodadas, grupos, fases
export function paradas(c) {
  if (c.formato === 'pontos') {
    const rs = [...new Set(c.jogos.map((j) => j.rodada))].filter(Boolean).sort((a, b) => a - b);
    return rs.map((r) => ({ tipo: 'r', chave: r, rotulo: `Rodada ${r}`, jogos: c.jogos.filter((j) => j.rodada === r) }));
  }
  const gs = c.grupos.map((g) => ({ tipo: 'g', chave: g, rotulo: `Grupo ${g}`, jogos: c.jogos.filter((j) => j.fase === 'grupos' && j.grupo === g) }));
  const fs = MATA.filter((f) => c.jogos.some((j) => j.fase === f)).map((f) => ({ tipo: 'f', chave: f, rotulo: FASES_CURTAS[f], jogos: c.jogos.filter((j) => j.fase === f) }));
  return [...gs, ...fs];
}
// abre na última parada disputada (com jogo no ar); senão na primeira
export const paradaInicial = (ps) => {
  let melhor = null, quando = '';
  for (const p of ps) for (const j of p.jogos) if (j.pub && `${j.data ?? ''} ${j.hora ?? ''}` >= quando) { quando = `${j.data ?? ''} ${j.hora ?? ''}`; melhor = p; }
  return melhor || ps[0];
};

export function compPontos(ctx, c, p, ps) {
  const i = ps.indexOf(p), ant = ps[i - 1], prox = ps[i + 1];
  const seta = (x, dir, rot) => (x ? `<a class="by" href="${h(url.rodada(ctx.B, c, x.chave))}" aria-label="${rot}">${SETA[dir]}</a>` : `<span class="by" aria-hidden="true" style="opacity:.3">${SETA[dir]}</span>`);
  const corpo = topoComp(ctx, c)
    + `<div class="to"><h2 class="x">RODADA ${p.chave}</h2><p>${h(periodo(p.jogos))}</p>
      <label class="sr">Ir para <select data-ir aria-label="Ir para a rodada">${ps.map((x) => `<option value="${h(url.rodada(ctx.B, c, x.chave))}" ${x === p ? 'selected' : ''}>Rodada ${x.chave}</option>`).join('')}</select></label>
      <div class="ro">${seta(ant, 'a', 'Rodada anterior')}${seta(prox, 'p', 'Próxima rodada')}</div></div>
    <div class="lr">${p.jogos.map((j) => linhaJogo(ctx, j)).join('')}</div>`;
  return pagina(ctx, { titulo: `Rodada ${p.chave}, ${c.nome} ${c.ano}`, descricao: `Os uniformes de cada jogo da rodada ${p.chave} do ${c.nome} ${c.ano}.`, secao: 'comp', css: ['wire.css', 'lista.css'], corpo, canonico: url.rodada('', c, p.chave) });
}

export function compGrupos(ctx, c, p, ps) {
  const gs = ps.filter((x) => x.tipo === 'g'), fs = ps.filter((x) => x.tipo === 'f');
  const urlP = (x) => (x.tipo === 'g' ? url.grupo(ctx.B, c, x.chave) : url.fase(ctx.B, c, x.chave));
  const abas = `<nav class="ch" aria-label="Fases">${gs.length ? `<a href="${h(urlP(gs[0]))}" ${p.tipo === 'g' ? 'aria-current="true"' : ''}>Grupos</a>` : ''}${fs.map((x) => `<a href="${h(urlP(x))}" ${x === p ? 'aria-current="true"' : ''}>${h(x.rotulo)}</a>`).join('')}</nav>`;
  let corpo = topoComp(ctx, c) + abas;
  if (p.tipo === 'g') {
    const doGrupo = c.timesGrupo.filter((t) => t.grupo === p.chave).map((t) => ctx.times.get(t.time_id)).filter(Boolean);
    const times = doGrupo.length ? doGrupo : [...new Map(p.jogos.flatMap((j) => [j.m, j.v]).filter(Boolean).map((t) => [t.id, t])).values()];
    corpo += `<nav class="ch" aria-label="Grupos" style="background:var(--c1)">${gs.map((x) => `<a href="${h(urlP(x))}" ${x === p ? 'aria-current="true"' : ''}>${h(x.chave)}</a>`).join('')}</nav>
      <div class="to"><h2 class="x">GRUPO ${h(p.chave)}</h2><p>${h(periodo(p.jogos))}</p></div>
      <div class="gt" style="padding-top:0;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${times.sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((t) => `<a class="ti" href="${h(url.time(ctx.B, t, c))}">${escudo(ctx, t, 'e2')}${h(t.nome)}</a>`).join('')}</div>`;
  } else corpo += `<div class="to"><h2 class="x">${h((FASES[p.chave] || p.rotulo).toUpperCase())}</h2><p>${h(periodo(p.jogos))}</p></div>`;
  corpo += `<div class="lr">${p.jogos.map((j) => linhaJogo(ctx, j)).join('')}</div>`;
  const titulo = p.tipo === 'g' ? `Grupo ${p.chave}, ${c.nome} ${c.ano}` : `${FASES[p.chave]}, ${c.nome} ${c.ano}`;
  return pagina(ctx, { titulo, secao: 'comp', css: ['wire.css', 'lista.css'], corpo, canonico: p.tipo === 'g' ? url.grupo('', c, p.chave) : url.fase('', c, p.chave) });
}

export function compVazia(ctx, c) {
  const corpo = topoComp(ctx, c) + `<div class="vz"><h2>Os jogos aparecem aqui em breve</h2>${c.inicio ? `<p>Começa em ${h(dataExtenso(c.inicio))}.</p>` : ''}</div>`;
  return pagina(ctx, { titulo: `${c.nome} ${c.ano}`, secao: 'comp', css: ['wire.css'], corpo, canonico: url.comp('', c) });
}

// ---- jogo (visual aprovado)
const BOLA = '<svg aria-hidden="true"><use href="#ball"/></svg>';
const SIMBOLOS = `<svg aria-hidden="true" style="position:absolute;width:0;height:0"><symbol id="ball" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.6" fill="#fff" stroke="#131428" stroke-width="2"/><path d="M12 7.4 16.4 10.6 14.7 15.8H9.3L7.6 10.6Z" fill="#131428"/><path d="M12 7.4V2M16.4 10.6l5.2-1.8M14.7 15.8l3.2 4.4M9.3 15.8l-3.2 4.4M7.6 10.6 2.4 8.8" stroke="#131428" stroke-width="1.8"/></symbol><symbol id="tr" viewBox="0 0 24 24" fill="none" stroke="#131428" stroke-width="3"><path d="M3 8h17l-5-5M21 16H4l5 5"/></symbol><symbol id="lu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M10.5 7.5v6M7.5 10.5h6"/></symbol><symbol id="gl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5v5h5M5.5 10a8 8 0 1 1-1 5"/></symbol></svg>`;
const minutoNum = (m) => { const [a, b] = String(m || '').split('+'); return (Number(a) || 999) + (Number(b) || 0) / 100; };

export function jogo(ctx, j, vizinhos = {}) {
  const c = j.comp;
  const lado = (l, k, cls) => {
    const t = l === 'm' ? j.m : j.v, x = j.lados[l === 'm' ? 'mandante' : 'visitante'], nome = nomeDe(j, l);
    const outro = l === 'm' ? 'v' : 'm', xo = j.lados[outro === 'm' ? 'mandante' : 'visitante'];
    const tipo = j.pub ? x.tipo : 'A DEFINIR';
    const temCamisa = j.pub && x.frente;
    return `<section class="t ${cls}" ${temCamisa ? `data-frente="${h(ctx.img(x.frente, 'camisa'))}" ${x.costas ? `data-costas="${h(ctx.img(x.costas, 'camisa'))}"` : ''}` : ''}>
      <div class="tt">${t?.escudo_id ? `<img src="${h(ctx.img(t.escudo_id, 'escudo'))}" alt="">` : ''}<div><h2 class="x">${t ? `<a href="${h(url.time(ctx.B, t, c))}">${h(nome)}</a>` : h(nome)}</h2><span>${h(tipo)}</span></div></div>
      <button class="mi" type="button" data-vai="${outro === 'm' ? 'h' : 'a'}" aria-label="Ver a camisa do ${h(nomeDe(j, outro))}"><img src="${h(j.pub && xo.frente ? ctx.img(xo.frente, 'mini') : ctx.a('vazia.webp'))}" alt=""><span><svg><use href="#tr"/></svg>${h(nomeDe(j, outro))}</span></button>
      <div class="st" aria-hidden="true">${temCamisa ? '<canvas width="900" height="900"></canvas>' : `<img class="nd" src="${h(ctx.a('vazia.webp'))}" alt="">`}${j.pub && x.tipo === 'ESPECIAL' ? `<img class="se" src="${h(ctx.a('selo.webp'))}" alt="">` : ''}</div>
      ${temCamisa ? `<input type="range" min="0" max="95" value="48" aria-label="Girar a camisa do ${h(nome)}"><button class="lu" type="button" aria-label="Ampliar a camisa do ${h(nome)}"><svg><use href="#lu"/></svg></button>` : ''}</section>`;
  };
  const sc = (l, id) => { const t = l === 'm' ? j.m : j.v; return `<button id="${id}" type="button">${t?.escudo_id ? `<img src="${h(ctx.img(t.escudo_id, 'escudo'))}" alt="">` : '<i class="e0"></i>'}<span>${h(siglaDe(t, l === 'm' ? j.mr : j.vr))}</span><b>${j.pub ? (l === 'm' ? j.gm : j.gv) : '–'}</b></button>`; };
  const gols = [...j.gols].sort((a, b) => minutoNum(a.minuto) - minutoNum(b.minuto)).filter((g) => g.jogador);
  const golLi = (g) => { const n = `<div>${h(g.jogador)}${g.contra ? ' <small>(contra)</small>' : g.penalti ? ' <small>(pênalti)</small>' : ''}</div>`; return `<li><span class="l">${g.lado === 'mandante' ? BOLA + n : ''}</span><i>${h(g.minuto ? g.minuto + "'" : '')}</i><span>${g.lado === 'visitante' ? n + BOLA : ''}</span></li>`; };
  const quando = [semana(j.data), j.data ? `${dc(j.data)}/${j.data.slice(2, 4)}` : '', horaTx(j.hora)].filter(Boolean).join(' • ');
  const L = j.lados.mandante, V = j.lados.visitante;
  const man = (id, alt) => (id ? `<img src="${h(ctx.img(id, 'manequim'))}" alt="${h(alt)}">` : '');
  const temK = j.pub && (L.linha || L.goleiro || V.linha || V.goleiro || j.arbitragem || j.arbitro);
  const k = temK ? `<section class="k" aria-label="Uniformes completos"><div>${man(L.linha, `Uniforme de linha do ${nomeDe(j, 'm')}`)}${man(L.goleiro, `Uniforme de goleiro do ${nomeDe(j, 'm')}`)}</div>
      <div>${j.arbitragem || j.arbitro ? `<div class="ar">${j.arbitragem ? `<img class="ab2" src="${h(ctx.img(j.arbitragem, 'manequim'))}" alt="Uniforme da arbitragem">` : ''}<p>Arbitragem${j.arbitro ? `<small>${h(j.arbitro)}</small>` : ''}</p></div>` : ''}</div>
      <div>${man(V.goleiro, `Uniforme de goleiro do ${nomeDe(j, 'v')}`)}${man(V.linha, `Uniforme de linha do ${nomeDe(j, 'v')}`)}</div></section>` : '';
  const pen = j.pm != null ? `<p class="pe3 x">${j.prorrogacao ? 'Prorrogação • ' : ''}Pênaltis: ${h(siglaDe(j.m))} ${j.pm} x ${j.pv} ${h(siglaDe(j.v))}</p>` : j.prorrogacao ? '<p class="pe3 x">Decidido na prorrogação</p>' : '';
  const corpo = SIMBOLOS + migalha([['Competições', url.home(ctx.B)], [`${c.nome} ${c.ano}`, url.comp(ctx.B, c)], [rotuloFase(j), paradaDe(ctx.B, j)], [`${nomeDe(j, 'm')} x ${nomeDe(j, 'v')}`]])
    + `<div class="jg">${lado('m', 'h', 'h')}
    <section class="c"><div class="hd"><h1 class="x">${h(rotuloFase(j).toUpperCase())}</h1><p>${h(quando)}</p></div>
      <div class="sc x">${sc('m', 'sh')}${sc('v', 'sa')}</div>${pen}
      ${!j.pub ? `<p class="nt2">${j.data && j.data < ctx.hoje ? 'Os uniformes deste jogo entram em breve.' : 'Os uniformes aparecem aqui assim que forem confirmados.'}</p>` : ''}
      ${gols.length ? `<details id="dg"><summary>Gols <svg viewBox="0 0 14 9" fill="none" stroke="#131428" stroke-width="2.4"><path d="m1 1 6 6 6-6"/></svg></summary><ol class="go">${gols.map(golLi).join('')}</ol></details>` : ''}
      ${j.estadio ? `<div class="es"><div><b class="x">${h(j.estadio)}</b><span>${h(j.cidade)}</span></div>${j.estadioImg ? `<img src="${h(ctx.img(j.estadioImg, 'estadio'))}" alt="" loading="lazy">` : ''}</div>` : ''}
    </section>${lado('v', 'a', 'a')}${k}</div>
    <nav class="pe2" aria-label="Outros jogos">${vizinhos.ant ? `<a class="by" href="${h(url.jogo(ctx.B, vizinhos.ant))}">‹ Jogo anterior</a>` : '<span></span>'}<a class="by" href="${h(paradaDe(ctx.B, j))}">Todos os jogos</a><button class="by" type="button" data-sh>Compartilhar</button>${vizinhos.prox ? `<a class="by" href="${h(url.jogo(ctx.B, vizinhos.prox))}">Próximo jogo ›</a>` : '<span></span>'}</nav>
    <dialog id="zo" aria-labelledby="zn"><div id="zs"><img id="zi" alt=""></div><div id="zt"><b class="x" id="zn"></b><span id="zk"></span></div><button id="zx" type="button" aria-label="Fechar">✕</button>
    <div id="zb"><button id="ze" type="button" aria-label="Girar para a esquerda"><svg><use href="#gl"/></svg></button><button id="zm" type="button" aria-label="Diminuir">−</button><button id="zp" type="button" aria-label="Aumentar">+</button><button id="zd" type="button" aria-label="Girar para a direita"><svg style="transform:scaleX(-1)"><use href="#gl"/></svg></button></div></dialog>`;
  const titulo = `${nomeDe(j, 'm')} ${j.pub ? `${j.gm} x ${j.gv}` : 'x'} ${nomeDe(j, 'v')}`;
  const desc = j.pub ? `Os uniformes de ${nomeDe(j, 'm')} x ${nomeDe(j, 'v')}, ${rotuloFase(j)} do ${c.nome} ${c.ano}: ${j.lados.mandante.tipo || ''} e ${j.lados.visitante.tipo || ''}.` : `${nomeDe(j, 'm')} x ${nomeDe(j, 'v')}, ${rotuloFase(j)} do ${c.nome} ${c.ano}.`;
  return pagina(ctx, { titulo: `${titulo}, ${c.nome} ${c.ano}`, descricao: desc, secao: 'comp', css: ['jogo.css'], js: ['camisa2d.js', 'jogo.js'], corpo, classe: 'pj', canonico: url.jogo('', j) });
}

// ---- clubes e seleções
export function times(ctx, lista, filtro) {
  const L = lista.filter((t) => (filtro === 'selecoes' ? t.tipo === 'selecao' : filtro === 'clubes' ? t.tipo === 'clube' : true)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const temDois = lista.some((t) => t.tipo === 'selecao') && lista.some((t) => t.tipo === 'clube');
  const corpo = `<div class="tp"><div class="ds"><h1 class="x">Clubes e seleções</h1><p>Escolha um time para ver todos os uniformes dele.</p></div></div>
    ${temDois ? `<nav class="ch" style="background:var(--c1)" aria-label="Filtro">${[['', 'Todos'], ['clubes', 'Clubes'], ['selecoes', 'Seleções']].map(([k, t]) => `<a href="${h(url.times(ctx.B, k))}" ${(filtro || '') === k ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>` : ''}
    <div class="gt">${L.map((t) => `<a class="ti" href="${h(url.time(ctx.B, t))}">${escudo(ctx, t, 'e2')}${h(t.nome)}</a>`).join('')}</div>`;
  return pagina(ctx, { titulo: filtro === 'selecoes' ? 'Seleções' : filtro === 'clubes' ? 'Clubes' : 'Clubes e seleções', secao: 'times', css: ['wire.css'], corpo, canonico: url.times('', filtro) });
}

// ---- página do time: botões por torneio, arara e "Jogo a jogo"
export function time(ctx, t, comps, c) {
  const J = c.jogos.filter((j) => j.m?.id === t.id || j.v?.id === t.id);
  const ladoDe = (j) => (j.v?.id === t.id ? 'visitante' : 'mandante');
  // o que cabe no cabide vazio da arara (número grande)
  const CABIDE = { '16avos': '1/16', oitavas: '1/8', quartas: '1/4', semi: 'SEMI', terceiro: '3º', final: 'FINAL' };
  const curta = (j) => (j.fase === 'rodada' ? j.rodada : j.fase === 'grupos' ? `${j.rodada ?? ''}ª` : CABIDE[j.fase]);
  const dados = J.map((j) => {
    const l = ladoDe(j), x = j.lados[l];
    return {
      url: url.jogo(ctx.B, j), fase: rotuloFase(j), quando: dc(j.data) || 'Data a definir', casa: l === 'mandante',
      tipo: j.pub ? x.tipo || '' : 'A DEFINIR', curta: String(curta(j)), img: j.pub && x.frente ? ctx.img(x.frente, 'mini') : '',
      mandante: nomeDe(j, 'm'), visitante: nomeDe(j, 'v'), placar: j.pub ? [j.gm, j.gv] : null, hora: horaTx(j.hora),
    };
  });
  const corpo = migalha([['Clubes e seleções', url.times(ctx.B)], [t.nome]])
    + `<div class="tp">${escudo(ctx, t, 'e2')}<div class="ds"><h1 class="x">${h(t.nome)}</h1><p>${comps.length} ${comps.length > 1 ? 'competições' : 'competição'} no arquivo</p></div></div>
    <nav class="ch" style="background:var(--c1)" aria-label="Competições">${comps.map((x) => `<a href="${h(url.time(ctx.B, t, x))}" ${x === c ? 'aria-current="true"' : ''}>${h(x.nome)} ${x.ano}</a>`).join('')}</nav>
    ${J.length ? `<section class="ar" data-vazia="${h(ctx.a('wf.webp'))}" tabindex="0" aria-label="Arara: um cabide por jogo. Use as setas para passar."></section><input class="ag" type="range" min="0" step="1" value="0" aria-label="Percorrer os jogos"><section class="ai" aria-live="polite"></section>
    <script type="application/json" id="dados-arara">${JSON.stringify(dados).replace(/</g, '\\u003c')}</script>` : ''}
    <section class="bl"><h2 class="x">Jogo a jogo</h2></section>
    <div class="lj">${J.map((j, i) => { const d = dados[i]; return `<a href="${h(d.url)}"><small class="a1">${h(d.fase)} • ${h(d.quando)}</small><img src="${h(d.img || ctx.a('vazia.webp'))}" alt="" ${d.img ? '' : 'style="opacity:.4"'} loading="lazy"><span class="a2">${d.casa ? 'Em casa' : 'Fora'}: ${h(d.casa ? d.visitante : d.mandante)}</span><span class="r ${d.placar ? '' : 'h'}">${d.placar ? `${d.placar[0]} x ${d.placar[1]}` : h(d.hora || '—')}</span><small class="a3">${h(d.tipo)}</small></a>`; }).join('')}</div>`;
  return pagina(ctx, { titulo: `${t.nome}, ${c.nome} ${c.ano}`, descricao: `Todos os uniformes do ${t.nome} no ${c.nome} ${c.ano}, jogo a jogo.`, secao: 'times', css: ['wire.css'], js: ['arara.js'], corpo, canonico: url.time('', t, c) });
}

// ---- sobre e página não encontrada
export function sobre(ctx) {
  const corpo = `<div class="tt2"><h1 class="x">Sobre o projeto</h1>
    <p>O Kits do Brasileirão registra os uniformes usados em cada jogo: camisa, goleiro e arbitragem. O Instagram <a href="https://www.instagram.com/kitsbrasileirao/" rel="noopener">@kitsbrasileirao</a> é a versão de bolso; aqui fica o arquivo completo.</p>
    <h2 class="x">Quem aparece nas costas</h2><p>O jogador que fez mais gols pelo time naquele jogo. Se ninguém marcou, o jogador de linha com a maior nota no Sofascore.</p>
    <h2 class="x">Achou um erro?</h2><p>Mande uma mensagem com o jogo e o que está errado.</p>
    <p><a class="bx" href="https://www.instagram.com/kitsbrasileirao/" rel="noopener">Falar no Instagram</a></p></div>`;
  return pagina(ctx, { titulo: 'Sobre o projeto', css: ['wire.css'], corpo, canonico: url.sobre('') });
}

export function naoEncontrada(ctx) {
  const corpo = `<div class="vz" style="padding-top:90px"><h1 class="x" style="font-size:32px;color:var(--k);padding-bottom:10px">Página não encontrada</h1><p>O endereço mudou ou foi digitado errado.</p><a class="by" href="${h(url.home(ctx.B))}">Ir para a home</a></div>`;
  return pagina(ctx, { titulo: 'Página não encontrada', css: ['wire.css'], corpo });
}
