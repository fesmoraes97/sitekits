// Senha, sessões (aparelhos conectados) e limite de tentativas de login.
import crypto from 'node:crypto';

// --- Senha -----------------------------------------------------------------
// scrypt: embaralha a senha de um jeito caro de adivinhar. Só o resultado vai para o banco.
const N = 2 ** 15, R = 8, P = 1, TAM = 32, MEMORIA = 64 * 1024 * 1024;
export const SENHA_MIN = 12;
const SENHA_MAX = 1024;

function scrypt(senha, sal, n = N, r = R, p = P) {
  return new Promise((ok, falha) =>
    crypto.scrypt(senha.normalize('NFKC'), sal, TAM, { N: n, r, p, maxmem: MEMORIA }, (e, k) => (e ? falha(e) : ok(k))),
  );
}

export async function embaralhaSenha(senha) {
  const sal = crypto.randomBytes(16);
  const k = await scrypt(senha, sal);
  return ['scrypt', N, R, P, sal.toString('base64'), k.toString('base64')].join('$');
}

export async function confereSenha(senha, guardada) {
  const [alg, n, r, p, sal, h] = String(guardada).split('$');
  if (alg !== 'scrypt' || !sal || !h) return false;
  const k = await scrypt(senha, Buffer.from(sal, 'base64'), Number(n), Number(r), Number(p));
  const esperado = Buffer.from(h, 'base64');
  return esperado.length === k.length && crypto.timingSafeEqual(esperado, k);
}

// Quando o e-mail não existe, compara mesmo assim com uma senha falsa:
// o tempo de resposta não denuncia quais e-mails estão cadastrados.
let falsa;
export async function confereLogin(db, email, senha) {
  if (typeof senha !== 'string' || senha.length > SENHA_MAX) return null;
  const u = db.prepare('SELECT id, email, senha FROM usuarios WHERE email = ?').get(email);
  falsa ??= await embaralhaSenha(crypto.randomBytes(16).toString('hex'));
  const ok = await confereSenha(senha, u ? u.senha : falsa);
  return u && ok ? { id: u.id, email: u.email } : null;
}

// --- Sessões ---------------------------------------------------------------
export const DIAS_SESSAO = 30;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const agora = () => new Date().toISOString();

export function criaSessao(db, usuarioId, ip = '', aparelho = '') {
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString();
  db.prepare('INSERT INTO sessoes (token, usuario_id, criada, vista, expira, ip, aparelho) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(sha(token), usuarioId, agora(), agora(), expira, String(ip).slice(0, 64), String(aparelho).slice(0, 300));
  return token;
}

export function leSessao(db, token) {
  if (!token || token.length > 100) return null;
  const s = db.prepare(
    'SELECT s.token, s.usuario_id, s.expira, s.vista, u.email FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?',
  ).get(sha(token));
  if (!s) return null;
  if (s.expira < agora()) {
    db.prepare('DELETE FROM sessoes WHERE token = ?').run(s.token);
    return null;
  }
  // Atualiza o "visto por último" no máximo a cada 10 minutos, para não gravar a cada clique.
  if (Date.now() - Date.parse(s.vista) > 10 * 6e4) db.prepare('UPDATE sessoes SET vista = ? WHERE token = ?').run(agora(), s.token);
  return { chave: s.token, usuarioId: s.usuario_id, email: s.email };
}

export const encerraSessao = (db, chave) => db.prepare('DELETE FROM sessoes WHERE token = ?').run(chave);
export const encerraTodas = (db, usuarioId) => db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(usuarioId);

export function aparelhos(db, usuarioId, chaveAtual) {
  return db.prepare('SELECT token, criada, vista, ip, aparelho FROM sessoes WHERE usuario_id = ? AND expira > ? ORDER BY vista DESC')
    .all(usuarioId, agora())
    .map((s) => ({ criada: s.criada, vista: s.vista, ip: s.ip, aparelho: s.aparelho, atual: s.token === chaveAtual }));
}

// --- Limite de tentativas ----------------------------------------------------
// Errou 5 vezes do mesmo lugar (IP) em 15 minutos: espera. 10 erros no mesmo e-mail, de qualquer lugar: espera também.
export const JANELA_MS = 15 * 6e4;
const MAX_POR_IP = 5, MAX_POR_EMAIL = 10;

// Devolve quantos segundos faltam para poder tentar de novo (0 = liberado).
export function espera(db, ip, email, agoraMs = Date.now()) {
  const desde = new Date(agoraMs - JANELA_MS).toISOString();
  const conta = (campo, valor) =>
    db.prepare(`SELECT count(*) AS n, min(quando) AS primeira FROM tentativas WHERE ${campo} = ? AND ok = 0 AND quando > ?`).get(valor, desde);
  let ms = 0;
  for (const [r, max] of [[conta('ip', ip), MAX_POR_IP], [email ? conta('email', email) : { n: 0 }, MAX_POR_EMAIL]]) {
    if (r.n >= max) ms = Math.max(ms, Date.parse(r.primeira) + JANELA_MS - agoraMs);
  }
  return Math.max(0, Math.ceil(ms / 1000));
}

export function registraTentativa(db, ip, email, ok) {
  db.prepare('INSERT INTO tentativas (ip, email, quando, ok) VALUES (?, ?, ?, ?)').run(ip, email, agora(), ok ? 1 : 0);
  if (ok) db.prepare('DELETE FROM tentativas WHERE ok = 0 AND (ip = ? OR email = ?)').run(ip, email);
  // Faxina: tentativas com mais de um dia e sessões vencidas.
  db.prepare('DELETE FROM tentativas WHERE quando < ?').run(new Date(Date.now() - 864e5).toISOString());
  db.prepare('DELETE FROM sessoes WHERE expira < ?').run(agora());
}
