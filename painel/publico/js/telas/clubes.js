// Clubes e seleções: lista, ficha, vários de uma vez e escudos em lote.
import { T, $, h, sem, api, enviaImagem, urlImg, aviso, falhou, zona, ligaZonas, confirmaDuasVezes, opcoes, leForm } from '../comum.js';

export async function lista() {
  const { times } = await api('times');
  T().innerHTML = `<div class="cb"><h1>Clubes e seleções</h1><a class="bt" href="#clube/novo">Novo time</a></div>
  ${times.length ? `<div class="li">${times.map((t) => `<a class="ln" href="#clube/${t.id}"><small>${h(t.sigla)} · ${t.tipo === 'selecao' ? 'Seleção' : 'Clube'}</small>
    <strong>${t.escudo_id ? `<img class="ec" src="${urlImg(t.escudo_id, 120)}" alt="">` : ''}${h(t.nome)}</strong>
    <span class="s1 ${t.escudo_id ? 'ok' : ''}">${t.escudo_id ? 'Escudo pronto' : 'Falta o escudo'}</span><i>›</i></a>`).join('')}</div>`
    : '<section><p class="nt">Nenhum time ainda. Cadastre um por um ou vários de uma vez, logo abaixo.</p></section>'}
  <section><h2>Vários de uma vez</h2>
    <p class="nt" style="padding-bottom:10px">Um time por linha: <b>sigla;nome</b>. Exemplo: <code>PAL;Palmeiras</code>. Os que já existem (mesma sigla) ficam como estão.</p>
    <div class="fl"><label style="flex:3">Times<textarea id="va" rows="6" placeholder="PAL;Palmeiras&#10;FLA;Flamengo"></textarea></label>
    <label>Tipo<select id="vt">${opcoes([['clube', 'Clubes'], ['selecao', 'Seleções']])}</select></label></div>
    <p style="padding-top:12px"><button class="bt" id="vc" type="button">Cadastrar</button></p></section>
  <section><h2>Escudos em lote</h2><p class="nt" style="padding-bottom:10px">Solte vários arquivos de uma vez. O painel acha o time pelo nome do arquivo: a sigla (<code>pal.svg</code>) ou o nome (<code>palmeiras.png</code>).</p>
    ${zona({ chave: 'lote', titulo: 'Solte os escudos aqui', dica: 'SVG (de preferência) ou PNG', multiplo: true, classe: 'dt' })}</section>`;

  $('#vc').onclick = async () => {
    const linhas = $('#va').value.split('\n').map((l) => l.trim()).filter(Boolean);
    const tipo = $('#vt').value;
    let novos = 0; const erros = [];
    const siglas = new Set(times.map((t) => t.sigla));
    for (const l of linhas) {
      const [sigla, ...resto] = l.split(/[;,\t]/);
      const nome = resto.join(' ').trim();
      if (siglas.has(sigla.trim().toUpperCase())) continue;
      try { await api('times', { sigla, nome, tipo }); novos++; siglas.add(sigla.trim().toUpperCase()); } catch (e) { erros.push(`${l}: ${e.message}`); }
    }
    aviso(`${novos} ${novos === 1 ? 'time cadastrado' : 'times cadastrados'}.${erros.length ? ' Com problema: ' + erros.join(' | ') : ''}`);
    if (novos) lista();
  };

  ligaZonas(T(), async (_, arquivos) => {
    const acha = (nomeArq) => {
      const base = sem(nomeArq.replace(/\.[a-z0-9]+$/i, '')).replace(/[-_]+/g, ' ').replace(/\b(escudo|logo)\b/g, '').trim();
      return times.find((t) => sem(t.sigla) === base) || times.find((t) => sem(t.nome) === base);
    };
    let n = 0; const nao = [];
    for (const f of arquivos) {
      const t = acha(f.name);
      if (!t) { nao.push(f.name); continue; }
      const im = await enviaImagem(f);
      await api('times', { ...t, escudo_id: im.id });
      n++;
    }
    aviso(`${n} ${n === 1 ? 'escudo no lugar' : 'escudos no lugar'}.${nao.length ? ' Não reconheci: ' + nao.join(', ') : ''}`);
    lista();
  });
}

export async function ficha(id) {
  const novo = id === 'novo';
  const t = novo ? { tipo: 'clube' } : (await api('times')).times.find((x) => x.id === Number(id));
  if (!t) { T().innerHTML = '<p class="vz">Time não encontrado.</p>'; return; }
  let escudo = t.escudo_id ?? null;
  const pinta = () => {
    T().innerHTML = `<div class="cb"><a class="b2" href="#clubes" style="display:inline-flex;align-items:center">‹ Clubes</a><h1>${novo ? 'Novo time' : h(t.nome)}</h1></div>
    <section><div class="g2">
      <label>Nome<input name="nome" value="${h(t.nome)}" required></label>
      <label>Sigla (3 letras)<input name="sigla" value="${h(t.sigla)}" maxlength="3" style="text-transform:uppercase"></label>
      <label>Tipo<select name="tipo">${opcoes([['clube', 'Clube'], ['selecao', 'Seleção']], t.tipo)}</select></label>
      <label>Estádio padrão<input name="estadio" value="${h(t.estadio)}" placeholder="Usado ao criar jogo em casa"></label>
      <label>Cidade/UF<input name="cidade" value="${h(t.cidade)}"></label>
      ${zona({ chave: 'escudo', titulo: 'Escudo', dica: 'SVG ou PNG', imagem: escudo })}
    </div>
    <p style="padding-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="bt" id="sv" type="button">Salvar</button>
    ${!novo && !t.jogos && !t.camisas ? '<button class="lk pe" id="ex" type="button">Excluir</button>' : ''}</p></section>`;
    ligaZonas(T(), async (_, [f]) => { escudo = (await enviaImagem(f)).id; Object.assign(t, leForm(T())); pinta(); });
    $('#sv').onclick = async () => {
      try {
        const r = await api('times', { ...leForm(T()), id: novo ? undefined : t.id, escudo_id: escudo });
        aviso('Salvo.');
        location.hash = novo ? '#clubes' : '#clube/' + r.id;
      } catch (e) { falhou(e); }
    };
    if ($('#ex')) confirmaDuasVezes($('#ex'), async () => { await api('times/' + t.id, null, 'DELETE'); aviso('Time excluído.'); location.hash = '#clubes'; });
  };
  pinta();
}
