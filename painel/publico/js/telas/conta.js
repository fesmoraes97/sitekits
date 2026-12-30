import { T, h, api } from '../comum.js';

const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const aparelho = (ua) => {
  const s = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Aparelho';
  const n = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return n ? `${n} no ${s}` : s;
};

export async function tela() {
  const [eu, { aparelhos }] = await Promise.all([api('eu'), api('aparelhos')]);
  T().innerHTML = `<div class="cb"><h1>Minha conta</h1></div>
  <section><h2>E-mail</h2><p>${h(eu.email)}</p></section>
  <section><h2>Trocar senha</h2><p class="nt">A troca é feita por um comando no servidor: <code>npm run senha -- ${h(eu.email)}</code>. Ao trocar, todos os aparelhos são desconectados.</p></section>
  <section><h2>Aparelhos conectados</h2><ul class="ap">${aparelhos.map((a) => `<li><b>${h(aparelho(a.aparelho))}</b>${a.atual ? ' <span class="eu">este aparelho</span>' : ''}<small>Entrou em ${h(quando(a.criada))} · visto em ${h(quando(a.vista))} · IP ${h(a.ip)}</small></li>`).join('')}</ul>
  <p style="padding-top:12px"><button class="b2" id="todos" type="button">Sair de todos</button></p></section>`;
  document.getElementById('todos').onclick = async () => {
    if (!confirm('Desconectar todos os aparelhos, inclusive este?')) return;
    await api('sair-de-todos', {}); location.replace('entrar');
  };
}
