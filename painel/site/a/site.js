// Menu, busca de time, seletores de rodada, compartilhar e contagem de dias. Comum a todas as páginas.
(() => {
  const $ = (i) => document.getElementById(i);
  const B = document.documentElement.dataset.base || '';
  const sem = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const h = (t) => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const fecha = () => { $('bx').hidden = true; $('bh').setAttribute('aria-expanded', false); $('nv').classList.remove('ab'); $('mn').setAttribute('aria-expanded', false); };
  let T = null;
  const busca = async () => {
    T ||= await fetch(B + '/busca.json').then((r) => r.json()).catch(() => []);
    const q = sem($('bi').value.trim());
    const r = q ? T.filter((t) => sem(t.n).includes(q) || t.s.toLowerCase() === q)
      .sort((a, b) => sem(b.n).startsWith(q) - sem(a.n).startsWith(q) || a.n.length - b.n.length).slice(0, 8) : T.slice(0, 6);
    $('br').innerHTML = r.length ? r.map((t) => `<a href="${h(t.u)}"><strong>${h(t.n)}</strong><span>${h(t.c.join(' • '))}</span></a>`).join('')
      : `<p style="padding:8px">Nenhum time com "${h($('bi').value)}".</p><a href="${B}/times/"><strong>Ver todos os times</strong></a>`;
  };
  $('bh').onclick = () => { const abre = $('bx').hidden; fecha(); if (abre) { $('bx').hidden = false; $('bh').setAttribute('aria-expanded', true); $('bi').value = ''; busca(); $('bi').focus({ preventScroll: true }); } };
  $('bi').oninput = busca;
  $('bi').onkeydown = (e) => { if (e.key === 'Enter') { const a = $('br').querySelector('a'); if (a) location.href = a.href; } };
  $('mn').onclick = () => { const a = !$('nv').classList.contains('ab'); fecha(); $('nv').classList.toggle('ab', a); $('mn').setAttribute('aria-expanded', a); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') fecha(); });
  addEventListener('click', (e) => { if (!e.target.closest('#bx,#bh,#mn,#nv')) { if (!$('bx').hidden || $('nv').classList.contains('ab')) fecha(); } });

  // <select data-ir>: cada opção é um endereço
  document.querySelectorAll('select[data-ir]').forEach((s) => (s.onchange = () => (location.href = s.value)));

  // compartilhar: menu do celular ou copia o link
  document.querySelectorAll('[data-sh]').forEach((b) => (b.onclick = async () => {
    const d = { title: document.title, url: location.href };
    if (navigator.share) { try { await navigator.share(d); } catch { /* cancelado */ } return; }
    try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copiado'; setTimeout(() => (b.textContent = 'Compartilhar'), 2200); } catch { prompt('Copie o link:', location.href); }
  }));

  // "Faltam N dias": a página é gerada uma vez por dia; isto corrige se ficar em cache
  document.querySelectorAll('[data-comeca]').forEach((e) => {
    const n = Math.round((new Date(e.dataset.comeca + 'T00:00:00-03:00') - new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) + 'T00:00:00-03:00')) / 864e5);
    if (n > 1) e.textContent = `Faltam ${n} dias`; else if (n === 1) e.textContent = 'Começa amanhã'; else if (n === 0) e.textContent = 'Começa hoje';
  });
  // imagem que ainda não chegou: pisca suave no lugar (camisa com o desenho da camisa) e entra esmaecendo
  const carrega = (r = document) => r.querySelectorAll('img').forEach((m) => {
    if (m.complete) return;
    m.classList.add('cg');
    m.addEventListener('load', () => { m.classList.remove('cg'); m.classList.add('ok'); }, { once: true });
    m.addEventListener('error', () => m.classList.remove('cg'), { once: true });
  });
  window.kitsCarrega = carrega; carrega();
  // abas com rolagem: a atual fica à vista
  document.querySelectorAll('.ch').forEach((c) => { const a = c.querySelector('[aria-current]'); if (a) c.scrollLeft = a.offsetLeft - c.clientWidth / 2 + a.offsetWidth / 2; });
})();
