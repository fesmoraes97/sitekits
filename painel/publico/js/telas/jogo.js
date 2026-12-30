// Editor do jogo: placar e gols, camisas (do acervo ou próprias), manequins, dados e publicação.
import { T, $, $$, h, sem, api, enviaImagem, urlImg, aviso, falhou, zona, ligaZonas, confirmaDuasVezes, opcoes, TIPOS, navegacao } from '../comum.js';
import { analisaJogo, sugestaoCostas, ehMata, rotuloFase } from './../regras.js';

const LADOS = ['mandante', 'visitante'];

export async function editor(id) {
  const j = await api('jogos/' + id);
  // estado da tela (o que ainda não foi salvo)
  const E = {
    encerrado: j.gols_mandante != null,
    gols_mandante: j.gols_mandante ?? 0, gols_visitante: j.gols_visitante ?? 0,
    prorrogacao: !!j.prorrogacao, penaltis: j.penaltis_mandante != null,
    penaltis_mandante: j.penaltis_mandante ?? 0, penaltis_visitante: j.penaltis_visitante ?? 0,
    gols: { mandante: j.gols.filter((g) => g.lado === 'mandante'), visitante: j.gols.filter((g) => g.lado === 'visitante') },
    lados: Object.fromEntries(LADOS.map((l) => { const x = j.lados[l]; return [l, { versao_id: x.versao_id, frente_propria_id: x.frente_propria_id, costas_propria_id: x.costas_propria_id, tipo: x.tipo, linha: x.linha, goleiro: x.goleiro }]; })),
    arbitro: j.arbitro, arbitragem_id: j.arbitragem_id,
    data: j.data, hora: j.hora, estadio: j.estadio, cidade: j.cidade, rodada: j.rodada, grupo: j.grupo,
    mandante_id: j.mandante_id, visitante_id: j.visitante_id, mandante_rotulo: j.mandante_rotulo, visitante_rotulo: j.visitante_rotulo,
  };
  let mexeu = false, cel = false;
  onresize = () => mede();
  const mata = ehMata(j.fase);
  const nome = (l) => j[l]?.nome || E[`${l}_rotulo`] || (l === 'mandante' ? 'Mandante' : 'Visitante');
  const versaoPorId = (l, vid) => j.acervo[l].flatMap((c) => c.versoes.map((v) => ({ ...v, camisa: c }))).find((v) => v.id === vid);

  // o jogo como as regras esperam, montado com o que está na tela
  const comoRegras = () => {
    const lados = {};
    for (const l of LADOS) {
      const x = E.lados[l], v = versaoPorId(l, x.versao_id);
      lados[l] = { ...x, frente: x.frente_propria_id ?? v?.frente_id ?? null, costas: x.costas_propria_id ?? (x.frente_propria_id ? null : v?.costas_id) ?? null };
    }
    const enc = E.encerrado && j.mandante && j.visitante;
    return {
      fase: j.fase, mandante: j.mandante, visitante: j.visitante, mandante_rotulo: E.mandante_rotulo, visitante_rotulo: E.visitante_rotulo,
      gols_mandante: enc ? E.gols_mandante : null, gols_visitante: enc ? E.gols_visitante : null,
      penaltis_mandante: enc && E.penaltis ? E.penaltis_mandante : null, arbitro: E.arbitro, arbitragem_id: E.arbitragem_id,
      gols: enc ? LADOS.flatMap((l) => E.gols[l].slice(0, E[`gols_${l}`]).map((g) => ({ ...g, lado: l }))) : [], lados,
    };
  };

  const payload = (acao) => ({
    acao, ...E,
    gols: LADOS.flatMap((l) => E.gols[l].slice(0, E[`gols_${l}`]).map((g) => ({ ...g, lado: l }))),
  });

  // ---------- partes da tela
  const placarHtml = () => `<div class="pp x"><span>${h(nome('mandante'))}</span>
      <input id="g1" type="number" min="0" max="30" inputmode="numeric" value="${E.gols_mandante}" aria-label="Gols do ${h(nome('mandante'))}">
      <input id="g2" type="number" min="0" max="30" inputmode="numeric" value="${E.gols_visitante}" aria-label="Gols do ${h(nome('visitante'))}">
      <span>${h(nome('visitante'))}</span></div>
    ${mata ? `<div class="fl" style="padding-top:6px"><label class="ck"><input type="checkbox" id="pr" ${E.prorrogacao ? 'checked' : ''}>Teve prorrogação</label>
      <label class="ck" ${E.gols_mandante === E.gols_visitante ? '' : 'hidden'}><input type="checkbox" id="pe" ${E.penaltis ? 'checked' : ''}>Decidido nos pênaltis</label></div>
      <div class="pp x" id="pen" ${E.penaltis && E.gols_mandante === E.gols_visitante ? '' : 'hidden'}><span>Pênaltis</span>
        <input id="p1" type="number" min="0" max="50" value="${E.penaltis_mandante}" aria-label="Pênaltis do ${h(nome('mandante'))}">
        <input id="p2" type="number" min="0" max="50" value="${E.penaltis_visitante}" aria-label="Pênaltis do ${h(nome('visitante'))}"><span></span></div>` : ''}
    <div class="gl" id="gl"></div>`;

  const golsHtml = () => LADOS.map((l) => {
    const n = E[`gols_${l}`];
    while (E.gols[l].length < n) E.gols[l].push({ minuto: '', jogador: '', contra: 0, penalti: 0 });
    return n ? `<h3>Gols do ${h(nome(l))}</h3>` + E.gols[l].slice(0, n).map((g, i) => `<div class="gr" data-l="${l}" data-i="${i}">
      <input data-f="minuto" value="${h(g.minuto)}" placeholder="Min" aria-label="Minuto do gol ${i + 1}" inputmode="numeric">
      <input data-f="jogador" value="${h(g.jogador)}" placeholder="Autor" aria-label="Autor do gol ${i + 1}">
      <select data-f="tipo" aria-label="Tipo do gol ${i + 1}">${opcoes([['', 'Normal'], ['penalti', 'Pênalti'], ['contra', 'Contra']], g.contra ? 'contra' : g.penalti ? 'penalti' : '')}</select></div>`).join('') : '';
  }).join('');

  const camisaHtml = (l) => {
    const x = E.lados[l], ac = j.acervo[l];
    return `<div class="tm"><h3>${h(nome(l))}</h3>
      ${ac.length ? `<p class="nt" style="padding-bottom:8px"><b>Do acervo</b></p><div class="ac" data-l="${l}">${ac.flatMap((c) => c.versoes.map((v) => `<button type="button" data-v="${v.id}" aria-pressed="${x.versao_id === v.id}"><img src="${urlImg(v.frente_id, 240)}" alt="">${h(c.tipo)} ${c.ano}<small>${h(c.nome || (c.versoes.length > 1 ? 'versão ' + v.numero : ''))}${v.descricao ? ' · ' + h(v.descricao) : ''}</small></button>`)).join('')}</div>`
        : `<p class="nt" style="padding-bottom:8px">${j[l] ? `Nenhuma camisa do ${h(nome(l))} no acervo. Cadastre em <a class="lk" href="#camisas/time/${j[l].id}">Camisas</a> ou suba uma frente só deste jogo.` : 'Defina o time em "Dados do jogo" para escolher a camisa.'}</p>`}
      <details ${x.frente_propria_id ? 'open' : ''} style="padding-top:10px"><summary class="lk" style="display:flex;align-items:center">Frente e costas só deste jogo</summary>
        <p class="nt" style="padding:6px 0 10px">Para quando a arte traz os dados da partida (como na Copa). Vale no lugar da do acervo.</p>
        <div class="g2">${zona({ chave: `${l}.frente_propria_id`, titulo: 'Frente', dica: 'obrigatória • PNG', imagem: x.frente_propria_id })}${zona({ chave: `${l}.costas_propria_id`, titulo: 'Costas', dica: 'opcional • PNG', imagem: x.costas_propria_id })}</div>
        ${x.frente_propria_id || x.costas_propria_id ? `<button class="lk" type="button" data-limpa="${l}">Remover as artes próprias</button>` : ''}
      </details>
      <div class="g2" style="padding-top:12px"><label>Tipo<select data-tp="${l}">${opcoes([['', 'Escolha'], ...TIPOS.map((t) => [t, t])], x.tipo)}</select></label></div>
      <p class="nt" style="padding-top:8px" id="cr-${l}"></p></div>`;
  };

  const timeSel = (l) => `<label>${l === 'mandante' ? 'Mandante' : 'Visitante'}<select name="${l}_id">${opcoes([['', mata ? 'A definir' : 'Escolha'], ...j.times.map((t) => [t.id, t.nome])], E[`${l}_id`])}</select></label>`;

  function pinta() {
    const y = scrollY;
    T().innerHTML = `<div class="cb"><a class="b2" href="#competicao/${j.competicao_id}/${j.fase === 'rodada' ? 'r' + j.rodada : j.fase === 'grupos' ? 'g' + j.grupo : j.fase}" style="display:inline-flex;align-items:center">‹ ${h(rotuloFase(j))}</a>
      <h1>${h(nome('mandante'))} x ${h(nome('visitante'))}</h1><span class="st ${j.situacao}">${{ no_ar: 'No ar', rascunho: 'Rascunho', a_preencher: 'A preencher' }[j.situacao]}</span></div>
    <div class="ed"><div>
      ${zona({ chave: 'lote', titulo: 'Solte todas as imagens do jogo aqui', dica: 'O painel separa pelo nome: pal-frente, pal-costas, pal-linha, pal-goleiro, arbitragem…', multiplo: true, classe: 'dt' })}
      <section><h2>Placar e gols</h2>
        ${j.mandante && j.visitante ? `<label class="ck"><input type="checkbox" id="fi" ${E.encerrado ? 'checked' : ''}>Jogo encerrado</label><div id="pg" ${E.encerrado ? '' : 'hidden'}>${placarHtml()}</div>`
          : '<p class="nt">O placar entra quando os dois times estiverem definidos (em "Dados do jogo").</p>'}
      </section>
      <section><h2>Camisas</h2>${LADOS.map(camisaHtml).join('')}</section>
      <section><h2>Uniformes completos</h2><div class="g3">
        ${zona({ chave: 'mandante.linha', titulo: nome('mandante') + ' linha', imagem: E.lados.mandante.linha })}
        ${zona({ chave: 'mandante.goleiro', titulo: nome('mandante') + ' goleiro', imagem: E.lados.mandante.goleiro })}
        ${zona({ chave: 'arbitragem_id', titulo: 'Arbitragem', imagem: E.arbitragem_id })}
        ${zona({ chave: 'visitante.linha', titulo: nome('visitante') + ' linha', imagem: E.lados.visitante.linha })}
        ${zona({ chave: 'visitante.goleiro', titulo: nome('visitante') + ' goleiro', imagem: E.lados.visitante.goleiro })}
      </div><p style="padding-top:8px" id="rm-uni"></p></section>
      <section><h2>Dados do jogo</h2><div class="g2">
        ${mata ? timeSel('mandante') + timeSel('visitante') + `<label>Mandante, enquanto indefinido<input name="mandante_rotulo" value="${h(E.mandante_rotulo)}" placeholder="1º do Grupo A"></label><label>Visitante, enquanto indefinido<input name="visitante_rotulo" value="${h(E.visitante_rotulo)}" placeholder="2º do Grupo B"></label>` : ''}
        <label>Data<input name="data" type="date" value="${h(E.data)}"></label><label>Horário<input name="hora" type="time" value="${h(E.hora)}"></label>
        <label>Estádio<input name="estadio" value="${h(E.estadio)}"></label><label>Cidade/UF<input name="cidade" value="${h(E.cidade)}"></label>
        ${j.fase === 'rodada' || j.fase === 'grupos' ? `<label>Rodada<input name="rodada" type="number" min="1" max="99" value="${h(E.rodada)}"></label>` : ''}
        ${j.fase === 'grupos' ? `<label>Grupo<input name="grupo" maxlength="3" value="${h(E.grupo)}"></label>` : ''}
      </div><label style="padding-top:12px">Árbitro<input name="arbitro" value="${h(E.arbitro)}" placeholder="Nome (UF)"></label>
      ${j.situacao !== 'no_ar' ? '<p style="padding-top:14px"><button class="lk pe" id="ex" type="button">Excluir este jogo</button></p>' : ''}</section>
    </div>
    <div class="pv"><div class="h"><strong>Prévia${mexeu ? ' (do que já foi salvo)' : ''}</strong><div class="tg"><button id="t1" type="button" aria-pressed="${!cel}">Desktop</button><button id="t2" type="button" aria-pressed="${cel}">Celular</button></div></div>
    <div class="w"><iframe title="Prévia da página do jogo" src="previa/jogo/${id}"></iframe></div><div class="fa"><div id="fl"></div><div class="ro2">
      ${j.situacao === 'no_ar' ? '<button class="b2" id="tr" type="button">Tirar do ar</button><button class="bt" id="sv" type="button">Salvar</button>'
        : '<button class="b2" id="sv" type="button">Salvar rascunho</button><button class="bt" id="pb" type="button">Publicar</button>'}
    </div></div></div></div>`;
    liga();
    muda();
    mede();
    scrollTo(0, y);
  }

  // prévia: a página do jogo em tamanho real (1440 ou 390 de largura), reduzida para caber
  function mede() {
    const w = $('.pv .w'); if (!w) return;
    const i = w.firstElementChild, [a, b] = cel ? [390, 844] : [1440, 900];
    $('#t1').setAttribute('aria-pressed', !cel); $('#t2').setAttribute('aria-pressed', cel);
    w.style.width = cel ? 'min(100%,320px)' : '100%'; w.style.margin = '0 auto';
    const z = w.clientWidth / a; w.style.height = b * z + 'px'; i.style.width = a + 'px'; i.style.height = b + 'px'; i.style.transform = `scale(${z})`;
  }

  function muda() {
    const r = comoRegras(), a = analisaJogo(r);
    for (const l of LADOS) {
      const x = r.lados[l], s = r.gols_mandante != null ? sugestaoCostas(r, l) : null;
      const el = $('#cr-' + l);
      if (el) el.innerHTML = (x.costas ? 'No site, a camisa gira.' : x.frente ? 'Sem costas: no site aparece só a frente, parada.' : '')
        + (r.gols_mandante != null ? `<br>Costas, pela sua regra: ${s ? `<b>${h(s.jogador)}</b> (${s.gols} ${s.gols > 1 ? 'gols' : 'gol'})` : E[`gols_${l}`] ? 'preencha os gols para eu sugerir o jogador' : 'sem gol, a maior nota de linha no Sofascore'}.` : '');
    }
    const ul = (l) => `<ul>${l.map((t) => `<li>${h(t)}</li>`).join('')}</ul>`;
    $('#fl').innerHTML = (a.falta.length ? `<strong>Falta para publicar</strong>${ul(a.falta)}` : `<strong>${j.situacao === 'no_ar' ? 'No ar' : 'Pode publicar'}</strong>`)
      + (a.extra.length ? `<p class="nt" style="padding-top:10px"><b>Dá para completar depois.</b> Enquanto isso, não aparece no site:</p>${ul(a.extra)}` : '');
  }

  function liga() {
    const R = T();
    const marca = () => { mexeu = true; muda(); };
    const fi = $('#fi');
    if (fi) fi.onchange = () => { E.encerrado = fi.checked; $('#pg').hidden = !fi.checked; marca(); };
    const ligaPlacar = () => {
      for (const [sel, k] of [['#g1', 'gols_mandante'], ['#g2', 'gols_visitante'], ['#p1', 'penaltis_mandante'], ['#p2', 'penaltis_visitante']]) {
        const e = $(sel); if (!e) continue;
        e.oninput = () => {
          E[k] = Math.max(0, Math.min(k.startsWith('gols') ? 30 : 50, Number(e.value) || 0));
          if (k.startsWith('gols')) {
            $('#gl').innerHTML = golsHtml(); ligaGols();
            const empate = E.gols_mandante === E.gols_visitante, pe = $('#pe');
            if (pe) { pe.closest('label').hidden = !empate; $('#pen').hidden = !(empate && E.penaltis); }
          }
          marca();
        };
      }
      const pr = $('#pr'), pe = $('#pe');
      if (pr) pr.onchange = () => { E.prorrogacao = pr.checked; marca(); };
      if (pe) pe.onchange = () => { E.penaltis = pe.checked; $('#pen').hidden = !pe.checked; marca(); };
    };
    const ligaGols = () => $$('.gr', R).forEach((r) => (r.oninput = (e) => {
      const g = E.gols[r.dataset.l][r.dataset.i], f = e.target.dataset.f;
      if (f === 'tipo') { g.contra = e.target.value === 'contra' ? 1 : 0; g.penalti = e.target.value === 'penalti' ? 1 : 0; } else g[f] = e.target.value;
      marca();
    }));
    if ($('#gl')) { $('#gl').innerHTML = golsHtml(); ligaGols(); ligaPlacar(); }

    $$('.ac button', R).forEach((b) => (b.onclick = () => {
      const l = b.closest('.ac').dataset.l, vid = Number(b.dataset.v), x = E.lados[l];
      x.versao_id = x.versao_id === vid ? null : vid;
      const v = versaoPorId(l, x.versao_id);
      if (v) x.tipo = v.camisa.tipo;
      mexeu = true; pinta();
    }));
    $$('[data-tp]', R).forEach((s) => (s.onchange = () => { E.lados[s.dataset.tp].tipo = s.value || null; marca(); }));
    $$('[data-limpa]', R).forEach((b) => (b.onclick = () => { Object.assign(E.lados[b.dataset.limpa], { frente_propria_id: null, costas_propria_id: null }); mexeu = true; pinta(); }));
    $$('[name]', R).forEach((e) => (e.oninput = e.onchange = () => {
      E[e.name] = e.name.endsWith('_id') ? (e.value ? Number(e.value) : null) : e.value;
      if (e.name === 'arbitro') muda();
      mexeu = true;
    }));

    // imagens: uma zona por lugar, ou a zona do lote que separa pelo nome do arquivo
    ligaZonas(R, async (chave, arquivos) => {
      if (chave !== 'lote') { poe(chave, (await enviaImagem(arquivos[0])).id); mexeu = true; pinta(); return; }
      let n = 0; const nao = [];
      for (const f of arquivos) {
        const k = lugarDoArquivo(f.name);
        if (!k) { nao.push(f.name); continue; }
        poe(k, (await enviaImagem(f)).id); n++;
      }
      mexeu = true; pinta();
      aviso(nao.length ? `${n} no lugar. Não reconheci: ${nao.join(', ')}` : `${n} ${n === 1 ? 'imagem' : 'imagens'} no lugar.`);
    });

    $('#t1').onclick = () => { cel = false; mede(); };
    $('#t2').onclick = () => { cel = true; mede(); };
    const pb = $('#pb'), sv = $('#sv'), tr = $('#tr');
    const envia = (acao) => async () => {
      try {
        Object.assign(E, Object.fromEntries($$('[name]', R).map((e) => [e.name, e.name.endsWith('_id') ? (e.value ? Number(e.value) : null) : e.value])));
        const r = await api('jogos/' + id, payload(acao));
        mexeu = false;
        aviso(acao === 'publicar' ? 'Publicado.' : acao === 'tirar' ? 'Saiu do ar. Agora é rascunho.' : r.situacao === 'no_ar' ? 'Salvo.' : 'Rascunho salvo.');
        editor(id);
      } catch (e) { falhou(e); }
    };
    if (pb) pb.onclick = envia('publicar');
    if (sv) sv.onclick = envia('salvar');
    if (tr) confirmaDuasVezes(tr, envia('tirar'), 'Confirmar: tirar do ar');
    if ($('#ex')) confirmaDuasVezes($('#ex'), async () => { await api('jogos/' + id, null, 'DELETE'); aviso('Jogo excluído.'); location.hash = '#competicao/' + j.competicao_id; });
  }

  function poe(chave, imagemId) {
    const [a, b] = chave.split('.');
    if (b) E.lados[a][b] = imagemId; else E[a] = imagemId;
  }

  // "pal-frente.png" → mandante.frente_propria_id; "arbitragem.png" → arbitragem_id
  function lugarDoArquivo(nomeArq) {
    const n = sem(nomeArq.replace(/\.[a-z0-9]+$/i, '')).replace(/[-_.]+/g, ' ');
    if (/arbitr|juiz/.test(n)) return 'arbitragem_id';
    const palavras = n.split(' ');
    const l = LADOS.find((x) => j[x] && (palavras.includes(sem(j[x].sigla)) || n.includes(sem(j[x].nome))));
    if (!l) return null;
    const parte = /frente/.test(n) ? 'frente_propria_id' : /costas/.test(n) ? 'costas_propria_id' : /goleiro|\bgol\b/.test(n) ? 'goleiro' : /linha|jogador/.test(n) ? 'linha' : null;
    return parte && `${l}.${parte}`;
  }

  // avisa ao sair sem salvar
  navegacao.podeSair = (silencioso) => !mexeu || (!silencioso && confirm('Sair sem salvar as mudanças deste jogo?'));
  pinta();
}
