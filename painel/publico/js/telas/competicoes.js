// Competições: lista, dados, times, planilha de jogos, jogos por rodada/fase e novo jogo.
import { T, $, $$, h, api, enviaImagem, enviaArquivo, urlImg, aviso, falhou, zona, ligaZonas, confirmaDuasVezes, opcoes, leForm, dataBr, diaSemana } from '../comum.js';

const hoje = () => new Date().toISOString().slice(0, 10);
const situacaoComp = (c) => {
  if (c.no_ar) return `${c.no_ar} de ${c.jogos} jogos no ar`;
  if (!c.jogos) return 'Falta importar os jogos';
  if (c.inicio && c.inicio > hoje()) return `Começa em ${dataBr(c.inicio)}`;
  return `${c.jogos} jogos, nenhum no ar`;
};
const voltar = (href, texto) => `<a class="b2" href="${href}" style="display:inline-flex;align-items:center">‹ ${h(texto)}</a>`;
const abas = (c, atual) => `<nav class="ab" aria-label="Partes da competição">${[['', 'Jogos'], ['dados', 'Dados'], ['times', 'Times'], ['planilha', 'Planilha de jogos']]
  .map(([k, t]) => `<a href="#competicao/${c.id}${k && '/' + k}" ${k === atual ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;

export async function lista() {
  const { competicoes } = await api('competicoes');
  T().innerHTML = `<div class="cb"><h1>Competições</h1><a class="bt" href="#nova-competicao">Nova competição</a></div>
  ${competicoes.length ? `<div class="li">${competicoes.map((c) => `<a class="ln" href="#competicao/${c.id}"><small>${c.ano}</small><strong>${c.logo_id ? `<img class="ec" src="${urlImg(c.logo_id, 120)}" alt="">` : ''}${h(c.nome)}</strong>
    <span class="s1 ${c.no_ar ? 'ok' : c.jogos ? 'ra' : 'ne'}">${h(situacaoComp(c))}</span><i>›</i></a>`).join('')}</div>`
    : '<section><p class="nt">Nenhuma competição ainda. Antes, cadastre os times em <a class="lk" href="#clubes">Clubes</a>.</p></section>'}`;
}

// ---- Dados (nova ou existente) --------------------------------------------------
export async function dados(id) {
  const c = id ? await api('competicoes/' + id) : { ano: new Date().getFullYear() + 1, participantes: 'clubes', formato: 'pontos', camisas: '2d' };
  let logo = c.logo_id ?? null;
  const pinta = () => {
    T().innerHTML = `<div class="cb">${voltar('#competicoes', 'Competições')}<h1>${id ? h(c.nome + ' ' + c.ano) : 'Nova competição'}</h1></div>
    ${id ? abas(c, 'dados') : '<ol class="ps"><li aria-current="step">1. Dados</li><li>2. Times</li><li>3. Jogos</li></ol>'}
    <section><div class="g2">
      <label>Nome<input name="nome" value="${h(c.nome)}" placeholder="Brasileirão"></label>
      <label>Ano<input name="ano" type="number" min="1900" max="2100" value="${h(c.ano)}"></label>
      <label>Começa em<input name="inicio" type="date" value="${h(c.inicio)}"></label>
      <label>Termina em<input name="fim" type="date" value="${h(c.fim)}"></label>
      <label>Participantes<select name="participantes">${opcoes([['clubes', 'Clubes'], ['selecoes', 'Seleções']], c.participantes)}</select></label>
      <label>Formato<select name="formato">${opcoes([['pontos', 'Pontos corridos (rodadas)'], ['grupos', 'Grupos e mata-mata']], c.formato)}</select></label>
      <label>Camisas<select name="camisas">${opcoes([['2d', '2D carta'], ['3d', '3D']], c.camisas)}</select></label>
      <label>Endereço no site<input name="slug" value="${h(c.slug)}" placeholder="automático: brasileirao-2027"></label>
      ${zona({ chave: 'logo', titulo: 'Logo do torneio', dica: 'SVG ou PNG', imagem: logo })}
    </div>
    <p class="nt" style="padding-top:12px">As datas decidem o destaque da home: a competição que está acontecendo ou, se nenhuma, a próxima, com contagem de dias.</p>
    <p style="padding-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="bt" id="sv" type="button">${id ? 'Salvar' : 'Continuar'}</button>
    ${id && !c.no_ar ? '<button class="lk pe" id="ex" type="button">Excluir competição</button>' : ''}</p></section>`;
    ligaZonas(T(), async (_, [f]) => { Object.assign(c, leForm(T())); logo = (await enviaImagem(f)).id; pinta(); });
    $('#sv').onclick = async () => {
      try {
        const r = await api('competicoes', { ...leForm(T()), id: id ? Number(id) : undefined, logo_id: logo });
        aviso('Salvo.');
        location.hash = id ? `#competicao/${r.id}/dados` : `#competicao/${r.id}/times`;
        if (id) dados(id);
      } catch (e) { falhou(e); }
    };
    if ($('#ex')) confirmaDuasVezes($('#ex'), async () => { await api('competicoes/' + id, null, 'DELETE'); aviso('Competição excluída.'); location.hash = '#competicoes'; }, `Confirmar: excluir ${c.jogos} jogos também`);
  };
  pinta();
}

// ---- Times da competição --------------------------------------------------------
export async function times(id) {
  const [c, { times: todos }] = await Promise.all([api('competicoes/' + id), api('times')]);
  const tipo = c.participantes === 'selecoes' ? 'selecao' : 'clube';
  const doTipo = todos.filter((t) => t.tipo === tipo);
  const marcado = new Map(c.times.map((t) => [t.id, t.grupo || '']));
  const grupos = c.formato === 'grupos';
  T().innerHTML = `<div class="cb">${voltar('#competicoes', 'Competições')}<h1>${h(c.nome + ' ' + c.ano)}</h1></div>
  ${c.jogos ? abas(c, 'times') : '<ol class="ps"><li>1. Dados</li><li aria-current="step">2. Times</li><li>3. Jogos</li></ol>'}
  <section><div class="cb" style="padding-bottom:10px"><h2 style="padding:0;margin-right:auto">Times (<span id="nt">${marcado.size}</span>)</h2><button class="b2" id="tt" type="button">Marcar todos</button></div>
    <p class="nt" style="padding-bottom:12px">Marque quem participa${grupos ? ' e o grupo de cada um' : ''}. Se faltar algum, cadastre em <a class="lk" href="#clubes">Clubes</a>. Se você pular esta parte, a planilha de jogos marca os times sozinha.</p>
    ${doTipo.length ? `<div class="ts">${doTipo.map((t) => `<label><input type="checkbox" value="${t.id}" ${marcado.has(t.id) ? 'checked' : ''}>${h(t.nome)}${grupos ? `<input type="text" data-g="${t.id}" value="${h(marcado.get(t.id) || '')}" placeholder="Grupo" aria-label="Grupo do ${h(t.nome)}" maxlength="3">` : ''}</label>`).join('')}</div>`
      : `<p class="nt">Nenhum${tipo === 'selecao' ? 'a seleção' : ' clube'} cadastrado ainda.</p>`}
    <p style="padding-top:16px"><button class="bt" id="sv" type="button">${c.jogos ? 'Salvar' : 'Continuar'}</button></p></section>`;
  const conta = () => ($('#nt').textContent = $$('.ts input[type=checkbox]:checked').length);
  $$('.ts input[type=checkbox]').forEach((x) => (x.onchange = conta));
  $('#tt').onclick = () => { $$('.ts input[type=checkbox]').forEach((x) => (x.checked = true)); conta(); };
  $('#sv').onclick = async () => {
    const lista = $$('.ts input[type=checkbox]:checked').map((x) => ({ id: Number(x.value), grupo: $(`[data-g="${x.value}"]`)?.value || '' }));
    try {
      await api(`competicoes/${id}/times`, { times: lista });
      aviso('Times salvos.');
      location.hash = c.jogos ? `#competicao/${id}` : `#competicao/${id}/planilha`;
    } catch (e) { falhou(e); }
  };
}

// ---- Planilha de jogos ----------------------------------------------------------
export async function planilha(id) {
  const c = await api('competicoes/' + id);
  let arquivo = null, previa = null;
  const pinta = () => {
    T().innerHTML = `<div class="cb">${voltar('#competicoes', 'Competições')}<h1>${h(c.nome + ' ' + c.ano)}</h1></div>
    ${c.jogos ? abas(c, 'planilha') : '<ol class="ps"><li>1. Dados</li><li>2. Times</li><li aria-current="step">3. Jogos</li></ol>'}
    <section><h2>Jogos</h2>
      <p class="nt" style="padding-bottom:12px">Suba a tabela de uma vez, numa planilha com ${c.formato === 'grupos' ? '<b>fase, grupo, rodada,</b> ' : '<b>rodada,</b> '}data, horário, mandante, visitante, estádio e cidade. Os times podem vir pela sigla ou pelo nome. Data e horário podem ficar em branco e entrar depois.${c.formato === 'grupos' ? ' No mata-mata, um time ainda indefinido pode vir como texto ("1º do Grupo A").' : ''}</p>
      ${zona({ chave: 'planilha', titulo: arquivo ? arquivo.name : 'Solte a planilha aqui', dica: '.xlsx ou .csv', aceita: '.xlsx,.csv,text/csv', classe: 'dt' })}
      <p><a class="lk" href="api/planilha-modelo?formato=${c.formato}" download>Baixar planilha modelo</a></p>
      ${previa ? mostraPrevia(previa) : ''}
      ${c.jogos ? `<p class="nt" style="padding-top:8px">Esta competição já tem ${c.jogos} jogos. Os da planilha entram junto; os repetidos são apontados.</p>` : ''}
    </section>`;
    ligaZonas(T(), async (_, [f]) => {
      arquivo = f;
      previa = await enviaArquivo(`competicoes/${id}/planilha`, f);
      pinta();
    });
    const bt = $('#im');
    if (bt) bt.onclick = async () => {
      bt.disabled = true;
      try {
        const r = await enviaArquivo(`competicoes/${id}/planilha?confirmar=1`, arquivo);
        if (r.erros?.length) { previa = r; pinta(); return; }
        aviso(`${r.importados} jogos importados.`);
        location.hash = `#competicao/${id}`;
      } catch (e) { falhou(e); bt.disabled = false; }
    };
  };
  const mostraPrevia = (p) => `<div style="padding-top:14px">
    ${p.erros.length ? `<p><b>Corrija na planilha e solte de novo:</b></p><ul class="er2">${p.erros.slice(0, 40).map((e) => `<li>${h(e)}</li>`).join('')}${p.erros.length > 40 ? `<li>…e mais ${p.erros.length - 40}</li>` : ''}</ul>` : ''}
    ${p.total ? `<p><b>${p.total} jogos lidos.</b> ${p.total > 12 ? 'Os primeiros:' : ''}</p>
    <div style="overflow-x:auto"><table class="pr"><thead><tr><th>Fase</th><th>Data</th><th>Hora</th><th>Mandante</th><th>Visitante</th><th>Estádio</th></tr></thead><tbody>
    ${p.jogos.slice(0, 12).map((j) => `<tr><td>${h(j.fase_rotulo)}</td><td>${h(dataBr(j.data))}</td><td>${h(j.hora || '')}</td><td>${h(j.mandante_nome)}</td><td>${h(j.visitante_nome)}</td><td>${h(j.estadio)}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
    ${p.total && !p.erros.length ? `<p style="padding-top:14px"><button class="bt" id="im" type="button">Importar ${p.total} jogos</button></p>` : ''}</div>`;
  pinta();
}

// ---- Jogos por rodada / grupo / fase ----------------------------------------------
const rotuloSituacao = (j) => {
  if (j.situacao === 'no_ar') return ['ok', j.extra.length ? `No ar, ${j.extra.length === 1 ? 'falta ' + j.extra[0] : 'dá para completar'}` : 'No ar, completo'];
  if (j.situacao === 'rascunho') return ['ra', 'Rascunho'];
  if (j.gols_mandante == null && (!j.data || j.data >= hoje())) return ['ne', 'Ainda não aconteceu'];
  return ['', 'A preencher'];
};
const placar = (j) => {
  if (j.gols_mandante == null) return ' x ';
  const pen = j.penaltis_mandante != null ? ` (${j.penaltis_mandante} x ${j.penaltis_visitante} pên.)` : '';
  return ` ${j.gols_mandante} x ${j.gols_visitante}${pen} `;
};

export async function jogos(id, parada) {
  const r = await api(`competicoes/${id}/jogos${parada ? '?parada=' + parada : ''}`);
  const c = r.competicao;
  const i = r.paradas.findIndex((p) => p.chave === r.atual);
  const seta = (p, t, rot) => (p ? `<a class="b2" href="#competicao/${id}/${p.chave}" aria-label="${rot}" style="display:grid;place-items:center">${t}</a>` : `<span class="b2" aria-hidden="true" style="display:grid;place-items:center;opacity:.3">${t}</span>`);
  T().innerHTML = `<div class="cb">${voltar('#competicoes', 'Competições')}<h1>${h(c.nome + ' ' + c.ano)}</h1><a class="bt" href="#competicao/${id}/novo-jogo">Novo jogo</a></div>
  ${abas({ id }, '')}
  ${r.paradas.length ? `<div class="cb"><div class="ro">${seta(r.paradas[i - 1], '‹', 'Anterior')}<select id="pa" aria-label="Escolher rodada ou fase">${r.paradas.map((p) => `<option value="${p.chave}" ${p.chave === r.atual ? 'selected' : ''}>${h(p.rotulo)} · ${p.no_ar} de ${p.total} no ar</option>`).join('')}</select>${seta(r.paradas[i + 1], '›', 'Seguinte')}</div></div>
  <div class="li">${r.jogos.map((j) => { const [cl, tx] = rotuloSituacao(j); return `<a class="ln" href="#jogo/${j.id}"><small>${j.data ? `${diaSemana(j.data)} ${dataBr(j.data).slice(0, 5)}` : 'Sem data'} ${h(j.hora || '')}${r.competicao.formato === 'grupos' ? '<br>' + h(j.fase) : ''}</small><strong>${h(j.mandante)}${placar(j)}${h(j.visitante)}</strong><span class="s1 ${cl}">${h(tx)}</span><i>›</i></a>`; }).join('')}</div>`
    : `<section><h2>Nenhum jogo ainda</h2><p class="nt" style="padding-bottom:12px">Suba a planilha com todos os jogos ou cadastre um por um.</p><a class="bt" href="#competicao/${id}/planilha">Subir planilha</a></section>`}`;
  const sel = $('#pa');
  if (sel) sel.onchange = () => (location.hash = `#competicao/${id}/${sel.value}`);
}

// ---- Novo jogo ---------------------------------------------------------------------
export async function novoJogo(id) {
  const [c, { times: todos }] = await Promise.all([api('competicoes/' + id), api('times')]);
  const lista = c.times.length ? c.times : todos;
  const ops = [['', 'Escolha'], ...lista.map((t) => [t.id, t.nome])];
  const grupos = c.formato === 'grupos';
  T().innerHTML = `<div class="cb">${voltar('#competicao/' + id, 'Jogos')}<h1>Novo jogo</h1></div>
  <section><div class="g2">
    ${grupos ? `<label>Fase<select name="fase">${opcoes([['grupos', 'Fase de grupos'], ['16avos', '16 avos de final'], ['oitavas', 'Oitavas de final'], ['quartas', 'Quartas de final'], ['semi', 'Semifinal'], ['terceiro', 'Disputa do 3º lugar'], ['final', 'Final']])}</select></label>
      <label>Grupo<input name="grupo" maxlength="3" placeholder="A"></label>` : ''}
    <label>Rodada${grupos ? ' (na fase de grupos)' : ''}<input name="rodada" type="number" min="1" max="99"></label>
    <label>Estádio<input name="estadio" placeholder="Em branco: o do mandante"></label>
    <label>Mandante<select name="mandante_id">${opcoes(ops)}</select></label>
    <label>Visitante<select name="visitante_id">${opcoes(ops)}</select></label>
    ${grupos ? '<label>Mandante ainda indefinido<input name="mandante_rotulo" placeholder="1º do Grupo A"></label><label>Visitante ainda indefinido<input name="visitante_rotulo" placeholder="2º do Grupo B"></label>' : ''}
    <label>Data<input name="data" type="date"></label>
    <label>Horário<input name="hora" type="time"></label>
    <label>Cidade/UF<input name="cidade"></label>
  </div><p style="padding-top:16px"><button class="bt" id="cj" type="button">Criar jogo</button></p></section>`;
  $('#cj').onclick = async () => {
    try {
      const r = await api('jogos', { ...leForm(T()), competicao_id: Number(id) });
      aviso('Jogo criado.');
      location.hash = '#jogo/' + r.id;
    } catch (e) { falhou(e); }
  };
}
