// Tela do jogo (visual aprovado em jogo.html#carta): camisa que gira como carta, zoom e troca de time no celular.
// Cada camisa vem em <section class="t" data-frente data-costas>. Sem costas: parada, só com zoom.
(() => {
  const $ = (i) => document.getElementById(i), N = 96, H = document.documentElement;
  const M = matchMedia('(prefers-reduced-motion:reduce)').matches;

  // celular: um time por vez
  const sel = (v, an) => {
    H.dataset.v = v;
    $('sh').setAttribute('aria-pressed', v === 'h'); $('sa').setAttribute('aria-pressed', v === 'a');
    document.querySelectorAll('.t').forEach((t) => { t.classList.toggle('on', !!an && t.classList.contains(v)); t.style.setProperty('--d', v === 'a' ? '70px' : '-70px'); });
  };
  sel('h');
  $('sh').onclick = () => sel('h', 1); $('sa').onclick = () => sel('a', 1);
  document.querySelectorAll('.mi').forEach((b) => (b.onclick = () => sel(b.dataset.vai, 1)));

  // zoom: abre o ângulo atual em alta; arrastar move, roda ou pinça amplia
  const Z = (() => {
    const D = $('zo'), S = $('zs'), I = $('zi'); if (!D) return null;
    let an, alta, z, mn, mx, X, Y, pt = new Map(), ds = 0, back = () => {}, so = false;
    const lim = () => { const w = S.clientWidth, h = S.clientHeight, q = 1800 * z, f = (p, v) => (q <= v ? (v - q) / 2 : Math.min(v * 0.35, Math.max(v * 0.65 - q, p))); X = f(X, w); Y = f(Y, h); I.style.transform = `translate(${X}px,${Y}px) scale(${z})`; };
    const to = (k, cx = S.clientWidth / 2, cy = S.clientHeight / 2) => { const n = Math.min(mx, Math.max(mn, k)); X = cx - (cx - X) * n / z; Y = cy - (cy - Y) * n / z; z = n; lim(); };
    const show = () => { if (alta) I.src = alta(an); };
    const turn = (d) => { if (so) return; an = (an + d + 16) % 16; show(); };
    $('ze').onclick = () => turn(-1); $('zd').onclick = () => turn(1); $('zp').onclick = () => to(z * 1.4); $('zm').onclick = () => to(z / 1.4); $('zx').onclick = () => D.close(); D.onclose = () => back(an * 6);
    D.addEventListener('keydown', (e) => { const k = { ArrowLeft: () => turn(-1), ArrowRight: () => turn(1), '+': () => to(z * 1.4), '=': () => to(z * 1.4), '-': () => to(z / 1.4) }[e.key]; if (k) { e.preventDefault(); k(); } });
    S.addEventListener('wheel', (e) => { e.preventDefault(); to(z * Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
    S.addEventListener('pointerdown', (e) => { S.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); ds = 0; });
    S.addEventListener('pointermove', (e) => {
      const p = pt.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; pt.set(e.pointerId, [e.clientX, e.clientY]);
      if (pt.size === 1) { X += dx; Y += dy; lim(); } else { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (ds) to(z * d / ds, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ds = d; }
    });
    for (const t of ['pointerup', 'pointercancel']) S.addEventListener(t, (e) => { pt.delete(e.pointerId); ds = 0; });
    addEventListener('resize', () => D.open && lim());
    return (o, cb) => {
      so = !!o.so; $('ze').hidden = $('zd').hidden = so; alta = o.alta; an = Math.round(o.pos / 6) % 16; back = cb;
      $('zn').textContent = o.n; $('zk').textContent = o.k; I.src = o.src; I.style.width = I.style.height = '1800px'; D.showModal();
      const w = S.clientWidth, h = S.clientHeight; mn = Math.min(w, h) / 1800 * 0.92; mx = Math.max(1.3, mn * 2);
      z = Math.max(mn, Math.min(mx, o.w * 2.2 / 1800)); X = w / 2 - o.fx * 1800 * z; Y = h / 2 - o.fy * 1800 * z; lim(); show();
    };
  })();

  document.querySelectorAll('.t[data-frente]').forEach((s) => {
    const cv = s.querySelector('canvas'), R = s.querySelector('input'), S = s.querySelector('.st');
    const frente = s.dataset.frente, costas = s.dataset.costas || frente, so = !s.dataset.costas;
    if (so) s.setAttribute('data-so', '');
    let pos = 0, to = 0, down = false, lx = 0, sx = 0, sy = 0, v = 0, raf = 0, touched = false;
    const hint = () => { if (touched || M || so) return; const t0 = performance.now(); const q = (n) => { const t = Math.min(1, (n - t0) / 1400); if (touched) return; pos = to = Math.sin(t * Math.PI * 2) * 9 * (1 - t); draw(); if (t < 1) requestAnimationFrame(q); }; requestAnimationFrame(q); };
    S.classList.add('cg');
    const C2 = typeof camisa2d === 'function' && camisa2d(cv, frente, costas, 'carta', () => { S.classList.remove('cg'); cv.classList.add('ok'); if (!M) setTimeout(hint, 300); });
    if (!C2) { S.classList.remove('cg'); // navegador sem WebGL2: a frente, parada
      const im = document.createElement('img'); im.src = frente; im.alt = ''; im.className = 'sem-gl'; cv.replaceWith(im); window.kitsCarrega?.(S); if (R) R.hidden = true; return;
    }
    const mod = (i) => ((Math.round(i) % N) + N) % N;
    const draw = () => { C2.desenha(pos / N * Math.PI * 2); const w = mod(pos); R.value = (w + N / 2) % N; const g = w * 360 / N; R.setAttribute('aria-valuetext', g > 90 && g < 270 ? 'costas' : 'frente'); };
    const tick = () => { if (!down) { to += v; v *= 0.93; } pos += (to - pos) * (M ? 1 : 0.28); draw(); raf = Math.abs(to - pos) > 0.05 || Math.abs(v) > 0.02 || down ? requestAnimationFrame(tick) : 0; };
    const run = () => { if (!raf) raf = requestAnimationFrame(tick); };
    S.addEventListener('pointerdown', (e) => { if (e.button) return; touched = down = true; v = 0; to = pos; sx = lx = e.clientX; sy = e.clientY; S.setPointerCapture(e.pointerId); run(); });
    S.addEventListener('pointermove', (e) => { if (!down || so) return; const d = (e.clientX - lx) / Math.min(S.clientWidth, 560) * N * 0.75; lx = e.clientX; to += d; v = v * 0.5 + d * 0.5; });
    const zoom = (fx, fy) => {
      if (!Z) return; touched = true; v = 0; to = pos;
      Z({ so, pos: mod(pos), fx, fy, w: Math.min(S.clientWidth, S.clientHeight), src: C2.foto(pos / N * Math.PI * 2, 900), alta: (a) => C2.foto(a * Math.PI / 8, 1800), n: s.querySelector('h2').textContent, k: s.querySelector('.tt span').textContent },
        (p) => { let d = p - mod(to); d -= Math.round(d / N) * N; pos = to += d; draw(); });
    };
    s.querySelector('.lu').onclick = () => zoom(0.5, 0.42);
    const up = (e) => {
      if (down && e.type === 'pointerup' && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) {
        down = false; v = 0; const q = cv.getBoundingClientRect(), m = Math.min(q.width, q.height), fx = (e.clientX - q.left - (q.width - m) / 2) / m, fy = (e.clientY - q.top - (q.height - m) / 2) / m;
        if (fx > 0.02 && fx < 0.98 && fy > 0.02 && fy < 0.98) zoom(fx, fy); return;
      }
      down = false; v = M ? 0 : Math.max(-2.2, Math.min(2.2, v));
    };
    S.addEventListener('pointerup', up); S.addEventListener('pointercancel', up);
    R.addEventListener('input', () => { touched = true; v = 0; const w = (Number(R.value) + N / 2) % N; let d = w - mod(to); d -= Math.round(d / N) * N; to += d; run(); });
  });
})();
