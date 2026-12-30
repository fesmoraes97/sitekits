// Funções usadas por todas as telas do painel.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const sem = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const T = () => document.getElementById('tl');

export class Sessao extends Error {}

async function resposta(r) {
  if (r.status === 401) { location.replace('entrar'); throw new Sessao('sessão'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || 'Algo deu errado. Tente de novo.');
  return d;
}

// api('times') lê; api('times', {...}) grava; api('times/3', null, 'DELETE') apaga
export async function api(caminho, corpo, metodo) {
  const op = metodo ? { method: metodo } : corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo ?? {}) };
  return resposta(await fetch('api/' + caminho, op));
}

// Envia um arquivo cru (imagem ou planilha)
export async function enviaArquivo(caminho, arquivo) {
  return resposta(await fetch('api/' + caminho, {
    method: 'POST',
    headers: { 'Content-Type': arquivo.type || 'application/octet-stream', 'X-Nome-Arquivo': encodeURIComponent(arquivo.name || '') },
    body: arquivo,
  }));
}
export const enviaImagem = (arquivo) => enviaArquivo('imagens', arquivo);
export const urlImg = (id, w = 240) => (id ? `api/imagens/${id}?w=${w}` : '');

let avT;
export function aviso(t) {
  let e = document.getElementById('av');
  if (!e) { e = document.createElement('div'); e.id = 'av'; e.setAttribute('role', 'status'); document.body.append(e); }
  e.hidden = false; e.textContent = t; clearTimeout(avT); avT = setTimeout(() => (e.hidden = true), 3600);
}

// Erros de tela: o de sessão já foi tratado (volta ao login); os outros viram aviso.
export const falhou = (e) => { if (!(e instanceof Sessao)) aviso(e.message); };

// Área de soltar arquivo. Uso: zona({ chave, titulo, dica, imagem }) no HTML; depois ligaZonas(raiz, aoReceber).
export const zona = ({ chave, titulo, dica = 'Solte o PNG ou toque', imagem, multiplo = false, aceita = 'image/png,image/jpeg,image/webp,image/svg+xml', classe = '' }) =>
  `<label class="dz ${imagem ? 'te' : ''} ${classe}" data-zona="${h(chave)}">${imagem ? `<img src="${h(urlImg(imagem, 240))}" alt="">` : ''}${h(titulo)}<span>${imagem ? 'Trocar' : h(dica)}</span><input type="file" accept="${aceita}" ${multiplo ? 'multiple' : ''} aria-label="${h(titulo)}"></label>`;

export function ligaZonas(raiz, aoReceber) {
  for (const z of $$('[data-zona]', raiz)) {
    const recebe = async (lista) => {
      const arquivos = [...lista];
      if (!arquivos.length) return;
      z.classList.add('ca');
      try { await aoReceber(z.dataset.zona, arquivos, z); } catch (e) { falhou(e); } finally { z.classList.remove('ca'); }
    };
    $('input', z).onchange = (e) => { recebe(e.target.files); e.target.value = ''; };
    z.ondragover = (e) => { e.preventDefault(); z.classList.add('so'); };
    z.ondragleave = () => z.classList.remove('so');
    z.ondrop = (e) => { e.preventDefault(); z.classList.remove('so'); recebe(e.dataTransfer.files); };
  }
}

// Botão que pede um segundo clique para confirmar (ex.: Excluir → Confirmar exclusão)
export function confirmaDuasVezes(botao, acao, texto = 'Confirmar exclusão') {
  const original = botao.textContent;
  botao.onclick = async () => {
    if (botao.dataset.armado !== '1') {
      botao.dataset.armado = '1'; botao.textContent = texto;
      setTimeout(() => { botao.dataset.armado = ''; botao.textContent = original; }, 4000);
      return;
    }
    try { await acao(); } catch (e) { falhou(e); botao.dataset.armado = ''; botao.textContent = original; }
  };
}

export const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
export const diaSemana = (iso) => (iso ? SEMANA[new Date(iso + 'T12:00:00').getDay()] : '');

export const TIPOS = ['TITULAR', 'RESERVA', 'ALTERNATIVO', 'FOURTH', 'ESPECIAL'];
export const opcoes = (lista, atual) => lista.map(([v, t]) => `<option value="${h(v)}" ${String(v) === String(atual ?? '') ? 'selected' : ''}>${h(t)}</option>`).join('');

// Lê os campos [name] de um formulário num objeto
export function leForm(raiz) {
  const o = {};
  for (const e of $$('[name]', raiz)) o[e.name] = e.type === 'checkbox' ? e.checked : e.value;
  return o;
}

// Tela com mudanças não salvas registra aqui uma função que diz se pode sair.
export const navegacao = { podeSair: null };
