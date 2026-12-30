// Esqueleto do painel: menu, "Minha conta" funcionando e as outras telas a construir.
const T = document.getElementById('tl');
const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

async function api(caminho, corpo) {
  const r = await fetch('api/' + caminho, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  if (r.status === 401) { location.replace('entrar'); throw new Error('sessão'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || 'Algo deu errado.');
  return d;
}

let avT;
function aviso(t) {
  let e = document.getElementById('av');
  if (!e) { e = document.createElement('div'); e.id = 'av'; e.setAttribute('role', 'status'); document.body.append(e); }
  e.hidden = false; e.textContent = t; clearTimeout(avT); avT = setTimeout(() => (e.hidden = true), 2800);
}

const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const aparelho = (ua) => {
  const s = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Aparelho';
  const n = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return n ? `${n} no ${s}` : s;
};

const TITULOS = { competicoes: 'Competições', camisas: 'Camisas', clubes: 'Clubes', backup: 'Backup', conta: 'Minha conta' };

async function conta() {
  const [eu, { aparelhos }] = await Promise.all([api('eu'), api('aparelhos')]);
  T.innerHTML = `<h1 class="x">Minha conta</h1>
  <section class="cx"><h2>E-mail</h2><p>${h(eu.email)}</p></section>
  <section class="cx"><h2>Trocar senha</h2><p class="nt">A troca é feita por um comando no servidor: <code>npm run senha -- ${h(eu.email)}</code>. Ao trocar, todos os aparelhos são desconectados.</p></section>
  <section class="cx"><h2>Aparelhos conectados</h2><ul class="ap">${aparelhos.map((a) => `<li><b>${h(aparelho(a.aparelho))}</b>${a.atual ? ' <span class="eu">este aparelho</span>' : ''}<small>Entrou em ${h(quando(a.criada))} · visto em ${h(quando(a.vista))} · IP ${h(a.ip)}</small></li>`).join('')}</ul>
  <button class="b2" id="todos" type="button">Sair de todos</button></section>`;
  document.getElementById('todos').onclick = async () => {
    if (!confirm('Desconectar todos os aparelhos, inclusive este?')) return;
    await api('sair-de-todos', {}); location.replace('entrar');
  };
}

async function pinta() {
  const tela = location.hash.slice(1) || 'competicoes';
  document.querySelectorAll('aside nav a').forEach((a) => (a.getAttribute('href') === '#' + tela ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.querySelector('aside nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  try {
    if (tela === 'conta') return await conta();
    T.innerHTML = `<h1 class="x">${h(TITULOS[tela] || 'Página não encontrada')}</h1><p class="nt">Esta tela entra nas próximas etapas.</p>`;
  } catch (e) { if (e.message !== 'sessão') aviso(e.message); }
}

document.getElementById('sair').onclick = async () => { await api('sair', {}).catch(() => {}); location.replace('entrar'); };
addEventListener('hashchange', pinta);
pinta();
