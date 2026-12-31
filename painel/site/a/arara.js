// Arara: um cabide por jogo; o do centro vira de frente. Dados no <script type="application/json" id="dados-arara">.
(() => {
  const A = document.querySelector('.ar'); if (!A) return;
  const J = JSON.parse(document.getElementById('dados-arara').textContent);
  const G = A.nextElementSibling, I = G.nextElementSibling;
  const RED = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const h = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const GAN = '<svg viewBox="0 0 44 76" fill="none" stroke="#24252c" stroke-width="4" stroke-linecap="round"><path d="M14 18a9 9 0 1 1 14 7c-5 3-6 5-6 10v18M22 53 2 72M22 53l20 19"/></svg>';
  A.innerHTML = J.map((j) => `<div class="it ${j.img ? 'cm' : 'fu'}">${GAN}<span><img src="${h(j.img || A.dataset.vazia)}" alt="" ${j.img ? '' : 'loading="lazy"'}>${j.img ? '' : `<em>${h(j.tipo)}<b ${String(j.curta).length > 3 ? 'class="lg"' : ''}>${h(j.curta)}</b></em>`}</span></div>`).join('');
  window.kitsCarrega?.(A);
  const E = [...A.children], n = E.length, lim = (x) => Math.max(0, Math.min(n - 1, x));
  let to = 0, pos = 0, down = false, lx = 0, sx = 0, mv = 0, v = 0, raf = 0, cur = -1;
  G.max = n - 1;
  const info = (i) => {
    if (i === cur) return; cur = i; const j = J[i]; G.value = i;
    G.setAttribute('aria-valuetext', `${j.fase}, ${j.mandante} x ${j.visitante}`);
    I.innerHTML = `<div><h2>${h(j.fase)}</h2><p>${h(j.quando)} • ${j.casa ? 'Em casa' : 'Fora'} • ${h(j.tipo)}</p></div><div class="tm2"><span class="x">${h(j.mandante)}</span>${j.placar ? `<span class="pn x"><b>${h(j.placar[0])}</b><b>${h(j.placar[1])}</b></span>` : `<span class="hr x" style="text-align:center">${h(j.hora || '—')}</span>`}<span class="x">${h(j.visitante)}</span></div><a class="bx" href="${h(j.url)}">Ver o jogo</a>`;
  };
  const pinta = () => {
    const w = E[0].offsetWidth;
    E.forEach((e, i) => { const d = i - pos, a = Math.abs(d), s = Math.sign(d), q = Math.min(a, 1);
      e.style.transform = `translateX(${s * (q * w * 0.66 + Math.max(0, a - 1) * w * 0.27)}px) translateZ(${-q * 90}px) rotateY(${s * q * -66}deg)`;
      e.style.zIndex = 100 - Math.round(a * 2); e.style.visibility = a > 10 ? 'hidden' : ''; });
    info(lim(Math.round(pos)));
  };
  const tick = () => {
    if (!down && v) { to = lim(to + v); v *= 0.92; if (Math.abs(v) < 0.02) { v = 0; to = Math.round(to); } }
    pos += (to - pos) * (RED ? 1 : 0.18);
    if (!down && !v && Math.abs(to - pos) < 0.002) { pos = to; pinta(); raf = 0; return; }
    pinta(); raf = requestAnimationFrame(tick);
  };
  const run = () => { if (!raf) raf = requestAnimationFrame(tick); };
  A.onpointerdown = (e) => { if (e.button) return; down = true; sx = lx = e.clientX; mv = v = 0; to = pos; A.setPointerCapture(e.pointerId); run(); };
  A.onpointermove = (e) => { if (!down) return; const d = -(e.clientX - lx) / (E[0].offsetWidth * 0.42); lx = e.clientX; mv = Math.max(mv, Math.abs(lx - sx)); to = lim(to + d); v = v * 0.5 + d * 0.5; };
  A.onpointerup = A.onpointercancel = (e) => {
    if (!down) return; down = false;
    if (mv < 6 && e.type === 'pointerup') {
      v = 0; const b = A.getBoundingClientRect(), w = E[0].offsetWidth, x = e.clientX - b.left - b.width / 2, a = Math.abs(x);
      if (a < w * 0.42 && Math.abs(Math.round(pos) - pos) < 0.05) { location.href = J[lim(Math.round(pos))].url; return; }
      to = lim(Math.round(pos) + (a < w * 0.42 ? 0 : Math.sign(x) * (1 + Math.max(0, Math.round((a - w * 0.62) / (w * 0.25))))));
    } else { v = Math.max(-0.6, Math.min(0.6, v)); if (!v || RED) { v = 0; to = Math.round(to); } }
    run();
  };
  A.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); to = lim(to + e.deltaX / 160); v = 0.021 * Math.sign(e.deltaX); run(); } }, { passive: false });
  A.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); to = lim(Math.round(to) + d); run(); } });
  G.oninput = () => { v = 0; to = Number(G.value); run(); };
  addEventListener('resize', pinta);
  pinta();
})();
