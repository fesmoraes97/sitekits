// Comandos de manutenção, rodados no servidor. Substituem o "esqueci a senha" por e-mail.
//   npm run senha -- seu@email.com    cria o acesso ou troca a senha (desconecta todos os aparelhos)
//   node src/cli.js desbloquear       zera o limite de tentativas de login
//   node src/cli.js sair-de-todos     desconecta todos os aparelhos
import path from 'node:path';
import { config } from './config.js';
import { abreBanco } from './db.js';
import * as auth from './auth.js';

const fim = (msg, codigo = 1) => { console.log(msg); process.exit(codigo); };

// Lê a senha sem mostrar na tela. Sem terminal (testes, pipe), lê linha a linha.
let resto = '';
function pergunta(texto) {
  process.stdout.write(texto);
  const ent = process.stdin;
  ent.setEncoding('utf8');
  return new Promise((ok) => {
    if (!ent.isTTY) {
      const tenta = () => {
        const i = resto.indexOf('\n');
        if (i < 0) return false;
        const linha = resto.slice(0, i).replace(/\r$/, '');
        resto = resto.slice(i + 1);
        ent.off('data', chega); ent.pause(); process.stdout.write('\n'); ok(linha);
        return true;
      };
      const chega = (d) => { resto += d; tenta(); };
      ent.on('data', chega);
      if (!tenta()) ent.resume();
      return;
    }
    let s = '';
    ent.setRawMode(true);
    const tecla = (c) => {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') { ent.setRawMode(false); ent.off('data', tecla); ent.pause(); process.stdout.write('\n'); return ok(s); }
        if (ch === '\u0003') { ent.setRawMode(false); process.stdout.write('\n'); process.exit(1); }
        if (ch === '\u007f' || ch === '\b') { s = s.slice(0, -1); continue; }
        s += ch;
      }
    };
    ent.on('data', tecla);
    ent.resume();
  });
}

const [comando, argumento] = process.argv.slice(2);
const db = abreBanco(path.join(config.dados, 'kits.db'));

if (comando === 'senha') {
  const email = String(argumento || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fim('Diga o e-mail. Exemplo: npm run senha -- seu@email.com');
  const s1 = await pergunta(`Nova senha para ${email} (não aparece enquanto digita): `);
  if (s1.length < auth.SENHA_MIN) fim(`A senha precisa de pelo menos ${auth.SENHA_MIN} caracteres. Nada foi alterado.`);
  const s2 = await pergunta('Repita a senha: ');
  if (s1 !== s2) fim('As duas senhas não batem. Nada foi alterado.');
  const embaralhada = await auth.embaralhaSenha(s1);
  const u = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
  if (u) {
    db.prepare("UPDATE usuarios SET senha = ?, senha_trocada = datetime('now') WHERE id = ?").run(embaralhada, u.id);
    auth.encerraTodas(db, u.id);
    fim('Senha trocada. Todos os aparelhos foram desconectados.', 0);
  }
  db.prepare('INSERT INTO usuarios (email, senha) VALUES (?, ?)').run(email, embaralhada);
  fim(`Acesso criado para ${email}.`, 0);
} else if (comando === 'desbloquear') {
  db.prepare('DELETE FROM tentativas').run();
  fim('Limite de tentativas zerado. Já dá para entrar de novo.', 0);
} else if (comando === 'sair-de-todos') {
  db.prepare('DELETE FROM sessoes').run();
  fim('Todos os aparelhos foram desconectados.', 0);
} else {
  fim('Comandos: senha <e-mail>, desbloquear, sair-de-todos');
}
