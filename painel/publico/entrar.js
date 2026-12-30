const fo = document.getElementById('fo'), er = document.getElementById('er');
fo.onsubmit = async (e) => {
  e.preventDefault();
  const email = document.getElementById('em').value.trim(), senha = document.getElementById('se').value;
  if (!email || !senha) { er.textContent = 'Preencha o e-mail e a senha.'; er.hidden = false; return; }
  const bt = fo.querySelector('button');
  bt.disabled = true; er.hidden = true;
  try {
    const r = await fetch('api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha }) });
    if (r.ok) { location.replace('./'); return; }
    er.textContent = (await r.json().catch(() => ({}))).erro || 'Não foi possível entrar.';
  } catch { er.textContent = 'Sem conexão com o painel.'; }
  er.hidden = false; bt.disabled = false;
};
