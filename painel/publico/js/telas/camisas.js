// Acervo de camisas: lista (por time), nova camisa, e a ficha com as versões.
import { T, $, $$, h, api, enviaImagem, urlImg, aviso, falhou, zona, ligaZonas, confirmaDuasVezes, opcoes, leForm, TIPOS } from '../comum.js';

export async function lista(timeId) {
  const [{ times }, { camisas }] = await Promise.all([api('times'), api('camisas' + (timeId ? '?time=' + timeId : ''))]);
  const nova = { time_id: timeId ? Number(timeId) : '', ano: new Date().getFullYear(), tipo: 'TITULAR', nome: '', frente_id: null, costas_id: null };
  const pinta = () => {
    T().innerHTML = `<div class="cb"><h1>Camisas</h1><label style="min-width:240px">Time<select id="ft">${opcoes([['', 'Todos'], ...times.map((t) => [t.id, t.nome])], timeId)}</select></label></div>
    <section><h2>Nova camisa</h2>
      <div class="g4" style="align-items:end">
        <label>Time<select name="time_id">${opcoes([['', 'Escolha'], ...times.map((t) => [t.id, t.nome])], nova.time_id)}</select></label>
        <label>Ano<input name="ano" type="number" min="1900" max="2100" value="${h(nova.ano)}"></label>
        <label>Tipo<select name="tipo">${opcoes(TIPOS.map((t) => [t, t]), nova.tipo)}</select></label>
        <label>Nome (opcional)<input name="nome" value="${h(nova.nome)}" placeholder="Ex.: Outubro Rosa"></label>
      </div>
      <div class="g2" style="padding-top:14px">${zona({ chave: 'frente_id', titulo: 'Frente', dica: 'obrigatória • PNG 2778x2500', imagem: nova.frente_id })}${zona({ chave: 'costas_id', titulo: 'Costas', dica: 'opcional • mesma prancheta da frente', imagem: nova.costas_id })}</div>
      <p class="nt" style="padding-top:8px">Com costas, a camisa gira no site. Sem costas, aparece só a frente, parada.</p>
      <p style="padding-top:14px"><button class="bt" id="na" type="button">Adicionar ao acervo</button></p></section>
    ${camisas.length ? `<div class="cm">${camisas.map((c) => { const v = c.versoes.at(-1); return `<a href="#camisa/${c.id}"><img src="${urlImg(v?.frente_id, 480)}" alt="">${h(c.time_nome)}<small>${h(c.tipo)} ${c.ano}${c.nome ? ' · ' + h(c.nome) : ''}</small><small>${c.versoes.length > 1 ? c.versoes.length + ' versões' : ''}${v?.costas_id ? (c.versoes.length > 1 ? ' · ' : '') + 'com costas' : ''}</small></a>`; }).join('')}</div>`
      : `<p class="vz">Nenhuma camisa${timeId ? ' deste time' : ''} no acervo ainda.</p>`}`;
    $('#ft').onchange = (e) => (location.hash = e.target.value ? '#camisas/time/' + e.target.value : '#camisas');
    ligaZonas(T(), async (chave, [f]) => { Object.assign(nova, leForm($('section'))); nova[chave] = (await enviaImagem(f)).id; pinta(); });
    $('#na').onclick = async () => {
      Object.assign(nova, leForm($('section')));
      try {
        await api('camisas', nova);
        aviso('Camisa no acervo. Ela já aparece na hora de cadastrar o jogo.');
        const t = nova.time_id;
        location.hash === '#camisas/time/' + t ? lista(t) : (location.hash = '#camisas/time/' + t);
      } catch (e) { falhou(e); }
    };
  };
  pinta();
}

export async function detalhe(id) {
  const { times } = await api('times');
  const carrega = async () => (await api('camisas')).camisas.find((c) => c.id === Number(id));
  let c = await carrega();
  if (!c) { T().innerHTML = '<p class="vz">Camisa não encontrada.</p>'; return; }
  const nova = { descricao: '', frente_id: null, costas_id: null };
  const edita = {}; // versões sendo trocadas: { [versaoId]: {frente_id, costas_id, descricao} }
  const usos = c.versoes.reduce((s, v) => s + v.usos, 0);

  const pinta = () => {
    T().innerHTML = `<div class="cb"><a class="b2" href="#camisas/time/${c.time_id}" style="display:inline-flex;align-items:center">‹ Camisas</a><h1>${h(c.time_nome)} · ${h(c.tipo)} ${c.ano}</h1></div>
    <section><h2>Dados</h2><div class="g4" style="align-items:end">
      <label>Time<select name="time_id" ${usos ? 'disabled' : ''}>${opcoes(times.map((t) => [t.id, t.nome]), c.time_id)}</select></label>
      <label>Ano<input name="ano" type="number" value="${h(c.ano)}"></label>
      <label>Tipo<select name="tipo">${opcoes(TIPOS.map((t) => [t, t]), c.tipo)}</select></label>
      <label>Nome (opcional)<input name="nome" value="${h(c.nome)}"></label></div>
      ${usos ? `<p class="nt" style="padding-top:8px">Usada em ${usos} ${usos === 1 ? 'jogo' : 'jogos'}. Mudar o tipo aqui muda nesses jogos também.</p>` : ''}
      <p style="padding-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button class="bt" id="sd" type="button">Salvar</button>${usos ? '' : '<button class="lk pe" id="ex" type="button">Excluir camisa</button>'}</p></section>
    <section><h2>Versões</h2><p class="nt" style="padding-bottom:12px">Mudou o patrocínio (na frente ou nas costas)? Crie uma nova versão: os jogos antigos continuam com a versão que usaram.</p>
      <div class="vs">${c.versoes.map((v) => { const e = edita[v.id] || v; return `<div data-v="${v.id}"><strong>Versão ${v.numero}${v.descricao ? ' · ' + h(v.descricao) : ''}</strong>
        <div class="g2">${zona({ chave: `v${v.id}.frente_id`, titulo: 'Frente', imagem: e.frente_id })}${zona({ chave: `v${v.id}.costas_id`, titulo: 'Costas', dica: 'opcional', imagem: e.costas_id })}</div>
        <small class="nt">${v.usos ? `Em ${v.usos} ${v.usos === 1 ? 'jogo' : 'jogos'}` : 'Ainda em nenhum jogo'}</small>
        <div style="display:flex;gap:10px;flex-wrap:wrap">${edita[v.id] ? `<button class="bt" type="button" data-sv="${v.id}">Salvar versão</button>` : ''}
        ${e.costas_id ? `<button class="lk" type="button" data-sc="${v.id}">Tirar costas</button>` : ''}
        ${!v.usos && c.versoes.length > 1 ? `<button class="lk pe" type="button" data-xv="${v.id}">Excluir versão</button>` : ''}</div></div>`; }).join('')}</div></section>
    <section><h2>Nova versão</h2>
      <label>O que mudou<input id="nd" value="${h(nova.descricao)}" placeholder="Ex.: novo patrocínio nas costas"></label>
      <div class="g2" style="padding-top:12px">${zona({ chave: 'nova.frente_id', titulo: 'Frente', dica: 'obrigatória', imagem: nova.frente_id })}${zona({ chave: 'nova.costas_id', titulo: 'Costas', dica: 'opcional', imagem: nova.costas_id })}</div>
      <p style="padding-top:14px"><button class="bt" id="nv" type="button">Adicionar versão</button></p></section>`;

    ligaZonas(T(), async (chave, [f]) => {
      nova.descricao = $('#nd').value;
      const [alvo, campo] = chave.split('.'), im = (await enviaImagem(f)).id;
      if (alvo === 'nova') nova[campo] = im;
      else { const vid = Number(alvo.slice(1)), v = c.versoes.find((x) => x.id === vid); edita[vid] = { ...(edita[vid] || v), [campo]: im }; }
      pinta();
    });
    $('#sd').onclick = async () => {
      try { await api('camisas', { ...c, ...leForm($('section')), time_id: Number($('[name=time_id]').value), id: c.id }); aviso('Salvo.'); c = await carrega(); pinta(); } catch (e) { falhou(e); }
    };
    if ($('#ex')) confirmaDuasVezes($('#ex'), async () => { await api('camisas/' + c.id, null, 'DELETE'); aviso('Camisa excluída.'); location.hash = '#camisas/time/' + c.time_id; });
    $$('[data-sv]').forEach((b) => (b.onclick = async () => {
      const vid = Number(b.dataset.sv);
      try { await api(`camisas/${c.id}/versoes`, { ...edita[vid], id: vid }); delete edita[vid]; aviso('Versão salva.'); c = await carrega(); pinta(); } catch (e) { falhou(e); }
    }));
    $$('[data-sc]').forEach((b) => (b.onclick = () => { const vid = Number(b.dataset.sc), v = c.versoes.find((x) => x.id === vid); edita[vid] = { ...(edita[vid] || v), costas_id: null }; pinta(); }));
    $$('[data-xv]').forEach((b) => confirmaDuasVezes(b, async () => { await api('versoes/' + b.dataset.xv, null, 'DELETE'); aviso('Versão excluída.'); c = await carrega(); pinta(); }));
    $('#nv').onclick = async () => {
      nova.descricao = $('#nd').value;
      try { await api(`camisas/${c.id}/versoes`, nova); Object.assign(nova, { descricao: '', frente_id: null, costas_id: null }); aviso('Versão adicionada.'); c = await carrega(); pinta(); } catch (e) { falhou(e); }
    };
  };
  pinta();
}
