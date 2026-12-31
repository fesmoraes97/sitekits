// Menu e navegação do painel. Cada tela fica em telas/*.js.
import { $, $$, T, api, falhou, navegacao } from './comum.js';
import * as conta from './telas/conta.js';
import * as clubes from './telas/clubes.js';
import * as competicoes from './telas/competicoes.js';
import * as camisas from './telas/camisas.js';
import * as jogo from './telas/jogo.js';
import * as backup from './telas/backup.js';
import * as estadios from './telas/estadios.js';

// endereço → [item do menu, função que desenha]
const ROTAS = [
  [/^competicoes$/, 'competicoes', () => competicoes.lista()],
  [/^nova-competicao$/, 'competicoes', () => competicoes.dados(null)],
  [/^competicao\/(\d+)$/, 'competicoes', (id) => competicoes.jogos(id)],
  [/^competicao\/(\d+)\/(r\d+|g\w+|16avos|oitavas|quartas|semi|terceiro|final)$/, 'competicoes', (id, p) => competicoes.jogos(id, p)],
  [/^competicao\/(\d+)\/dados$/, 'competicoes', (id) => competicoes.dados(id)],
  [/^competicao\/(\d+)\/times$/, 'competicoes', (id) => competicoes.times(id)],
  [/^competicao\/(\d+)\/planilha$/, 'competicoes', (id) => competicoes.planilha(id)],
  [/^competicao\/(\d+)\/novo-jogo$/, 'competicoes', (id) => competicoes.novoJogo(id)],
  [/^jogo\/(\d+)$/, 'competicoes', (id) => jogo.editor(id)],
  [/^camisas$/, 'camisas', () => camisas.lista()],
  [/^camisas\/time\/(\d+)$/, 'camisas', (t) => camisas.lista(t)],
  [/^camisa\/(\d+)$/, 'camisas', (id) => camisas.detalhe(id)],
  [/^clubes$/, 'clubes', () => clubes.lista()],
  [/^clube\/(\d+|novo)$/, 'clubes', (id) => clubes.ficha(id)],
  [/^estadios$/, 'estadios', () => estadios.tela()],
  [/^backup$/, 'backup', () => backup.tela()],
  [/^conta$/, 'conta', () => conta.tela()],
];

async function pinta() {
  const hash = decodeURIComponent(location.hash.slice(1)) || 'competicoes';
  const achou = ROTAS.map(([re, menu, fn]) => [re.exec(hash), menu, fn]).find(([m]) => m);
  const menu = achou?.[1];
  for (const a of $$('aside nav a')) a.getAttribute('href') === '#' + menu ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  $('aside nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (!achou) { T().innerHTML = '<h1 class="x">Página não encontrada</h1>'; return; }
  T().innerHTML = '<p class="vz">Carregando…</p>';
  try { await achou[2](...achou[0].slice(1)); } catch (e) { falhou(e); T().innerHTML = '<p class="vz">Não foi possível abrir esta tela.</p>'; }
  const h1 = $('h1', T());
  document.title = (h1 ? h1.textContent + ' · ' : '') + 'Painel do Kits';
}

$('#sair').onclick = async () => { await api('sair', {}).catch(() => {}); location.replace('entrar'); };
let atual = location.hash;
addEventListener('hashchange', () => {
  if (navegacao.podeSair && !navegacao.podeSair()) { history.replaceState(null, '', atual || '#'); return; }
  navegacao.podeSair = null; atual = location.hash;
  pinta(); scrollTo(0, 0);
});
addEventListener('beforeunload', (e) => { if (navegacao.podeSair && !navegacao.podeSair(true)) { e.preventDefault(); e.returnValue = ''; } });
pinta();
