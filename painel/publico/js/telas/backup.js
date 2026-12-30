import { T, h, api, aviso, falhou } from '../comum.js';

const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const peso = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const diaDe = (f) => f.slice(5, 15).split('-').reverse().join('/');

export async function tela() {
  const e = await api('backup');
  const ok = e.ultimo?.ok;
  const drive = e.driveLigado
    ? (e.drive ? `<p><b>Última cópia no Drive:</b> ${h(quando(e.drive.quando))}. Há ${e.drive.noDrive} cópia${e.drive.noDrive > 1 ? 's' : ''} lá (no máximo ${e.guarda}); as imagens ficam na subpasta "imagens".</p>` : '<p>Ligada. A primeira cópia no Drive ainda não foi feita.</p>')
    : `<p class="nt">Ainda não ligada. A ligação com o seu Google Drive é feita na instalação, com a autorização da sua conta Google. Até lá, as cópias ficam só aqui no servidor.</p>`;
  T().innerHTML = `<div class="cb"><h1>Backup</h1></div>
  <section><h2>Cópia automática</h2>
    <p class="nt">Todo dia, a partir das ${e.hora}h (horário de Brasília). Guarda as ${e.guarda} últimas: a oitava substitui a mais antiga.</p>
    ${e.ultimo ? `<p class="sb ${ok ? 'ok' : 'er'}">${ok ? 'Tudo certo.' : 'A última cópia falhou.'} Última tentativa: ${h(quando(e.ultimo.quando))}.</p>` : '<p class="sb">Nenhuma cópia feita ainda.</p>'}
    ${!ok && e.erro ? `<p class="nt">Motivo: ${h(e.erro.mensagem)}. O painel tenta de novo sozinho na próxima hora.</p>` : ''}
    <h3>Google Drive</h3>${drive}
    <p style="padding-top:12px"><button class="b2" id="agora" type="button">Fazer uma cópia agora</button></p></section>
  <section><h2>Cópias guardadas no servidor</h2>
    ${e.locais.length ? `<ul class="ap">${e.locais.map((c) => `<li><b>${h(diaDe(c.arquivo))}</b> <small>${h(peso(c.tamanho))} · só os dados, sem as imagens</small> <a href="api/backup/copia/${encodeURIComponent(c.arquivo)}" download>Baixar</a></li>`).join('')}</ul>` : '<p class="nt">Nenhuma ainda.</p>'}</section>
  <section><h2>Baixar tudo agora</h2>
    <p class="nt">Um arquivo .tar.gz com os dados e todas as imagens originais, do jeito que foram enviadas. Hoje são cerca de ${h(peso(e.tamanhoTudo))} antes de comprimir. Bom para guardar no seu computador de vez em quando.</p>
    <p style="padding-top:12px"><a class="bt" href="api/backup/baixar" download>Baixar tudo</a></p></section>`;
  const b = document.getElementById('agora');
  b.onclick = async () => {
    b.disabled = true; b.textContent = 'Copiando…';
    try { await api('backup/agora', {}); aviso('Cópia feita.'); await tela(); } catch (err) { falhou(err); b.disabled = false; b.textContent = 'Fazer uma cópia agora'; }
  };
}
