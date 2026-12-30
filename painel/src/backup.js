// Backup. Três coisas:
//  1. "Baixar tudo": um .tar.gz com o banco e todas as imagens originais, gerado na hora.
//  2. Cópia diária do banco aqui na VPS (pasta dados/backups), guardando as 7 últimas.
//  3. A mesma cópia vai para o Google Drive (via rclone), também guardando 7; as imagens vão para
//     a subpasta "imagens" do Drive, só as novas (o nome de cada imagem é o próprio conteúdo, nunca muda).
// O acesso ao Drive (rclone.conf) fica fora do projeto e fora do git: só no servidor.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';

export const GUARDA = 7;
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const horaBr = () => Number(new Date().toLocaleString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hour12: false }));
const HORA = 4; // madrugada, horário de Brasília

// roda um programa sem shell (nada de texto do usuário vira comando)
export function roda(cmd, args, { timeout = 30 * 60 * 1000 } = {}) {
  return new Promise((ok, falha) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let saida = '', erro = '';
    const t = setTimeout(() => p.kill('SIGKILL'), timeout);
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (erro += d));
    p.on('error', (e) => { clearTimeout(t); falha(e); });
    p.on('close', (c) => { clearTimeout(t); c === 0 ? ok(saida) : falha(new Error((erro || saida).trim().split('\n').slice(-3).join(' ') || `${cmd} saiu com código ${c}`)); });
  });
}

// cópia consistente do banco, mesmo com o painel em uso
export function fotografa(db, destino) {
  fs.rmSync(destino, { force: true });
  db.prepare('VACUUM INTO ?').run(destino);
}

const tamanhoPasta = (p) => {
  let t = 0;
  if (!fs.existsSync(p)) return 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) t += e.isDirectory() ? tamanhoPasta(path.join(p, e.name)) : fs.statSync(path.join(p, e.name)).size;
  return t;
};

const LEIAME = `Backup do Kits do Brasileirão

kits.db     o banco: competições, times, jogos, camisas, usuários
originais/  todas as imagens exatamente como foram enviadas

Para restaurar, veja "Restaurar um backup" no README do projeto.
`;

export function criaBackup(db, pastaDados, { destino = process.env.BACKUP_DESTINO || '', rclone = 'rclone', executa = roda } = {}) {
  const LOCAL = path.join(pastaDados, 'backups');
  const ESTADO = path.join(LOCAL, 'estado.json');
  const ORIGINAIS = path.join(pastaDados, 'originais');
  let rodando = null;

  const leEstado = () => { try { return JSON.parse(fs.readFileSync(ESTADO, 'utf8')); } catch { return {}; } };
  const gravaEstado = (e) => { fs.mkdirSync(LOCAL, { recursive: true }); fs.writeFileSync(ESTADO, JSON.stringify(e, null, 1)); };
  const locais = () => (fs.existsSync(LOCAL) ? fs.readdirSync(LOCAL).filter((f) => /^kits-\d{4}-\d\d-\d\d\.db\.gz$/.test(f)).sort() : []);

  // 1. cópia do dia, comprimida, aqui na VPS
  async function copiaLocal(dia) {
    fs.mkdirSync(LOCAL, { recursive: true });
    const tmp = path.join(LOCAL, `.kits-${process.pid}.db`);
    fotografa(db, tmp);
    const nome = `kits-${dia}.db.gz`;
    await pipeline(fs.createReadStream(tmp), zlib.createGzip({ level: 9 }), fs.createWriteStream(path.join(LOCAL, nome + '.tmp')));
    fs.renameSync(path.join(LOCAL, nome + '.tmp'), path.join(LOCAL, nome));
    fs.rmSync(tmp, { force: true });
    for (const v of locais().slice(0, -GUARDA)) fs.rmSync(path.join(LOCAL, v));
    return nome;
  }

  // 2. envio para o Drive e rodízio das 7
  async function enviaDrive(nome) {
    const dst = (f) => `${destino.replace(/\/+$/, '')}/${f}`;
    await executa(rclone, ['copyto', path.join(LOCAL, nome), dst(nome)]);
    if (fs.existsSync(ORIGINAIS)) await executa(rclone, ['copy', ORIGINAIS, dst('imagens'), '--ignore-existing']);
    const la = (await executa(rclone, ['lsf', destino, '--files-only', '--include', 'kits-*.db.gz'])).split('\n').map((s) => s.trim()).filter(Boolean).sort();
    const apagar = la.slice(0, -GUARDA);
    for (const f of apagar) await executa(rclone, ['deletefile', dst(f)]);
    return { noDrive: la.length - apagar.length };
  }

  async function faz(motivo = 'automático') {
    if (rodando) return rodando;
    rodando = (async () => {
      const e = leEstado(), dia = hoje(), quando = new Date().toISOString();
      try {
        const nome = await copiaLocal(dia);
        e.local = { quando, arquivo: nome };
        if (destino) {
          const r = await enviaDrive(nome);
          e.drive = { quando, arquivo: nome, ...r };
        }
        e.ultimo = { quando, ok: true, motivo, dia };
        delete e.erro;
      } catch (err) {
        console.error('Backup falhou:', err);
        e.ultimo = { quando, ok: false, motivo, dia };
        e.erro = { quando, mensagem: String(err.message || err).slice(0, 400) };
      }
      gravaEstado(e);
      return e;
    })().finally(() => { rodando = null; });
    return rodando;
  }

  // Confere a cada 10 min: depois das 4h, se o backup de hoje ainda não deu certo, faz.
  // Se o painel estava desligado às 4h, faz assim que voltar. Se falhar, tenta de novo na hora seguinte.
  let tentouHora = null;
  function agenda() {
    const confere = () => {
      const e = leEstado(), d = hoje(), h = horaBr();
      if (h < HORA || (e.ultimo?.ok && e.ultimo.dia === d)) return;
      const chave = `${d}-${h}`;
      if (tentouHora === chave) return;
      tentouHora = chave;
      faz();
    };
    setTimeout(confere, 30 * 1000).unref();
    setInterval(confere, 10 * 60 * 1000).unref();
  }

  // "Baixar tudo": .tar.gz gerado na hora e enviado direto, sem ocupar espaço extra no disco
  async function baixaTudo(res, extra = {}) {
    const tmp = fs.mkdtempSync(path.join(pastaDados, '.baixar-'));
    try {
      fotografa(db, path.join(tmp, 'kits.db'));
      fs.writeFileSync(path.join(tmp, 'LEIA-ME.txt'), LEIAME);
      const itens = ['LEIA-ME.txt', 'kits.db'];
      if (fs.existsSync(ORIGINAIS)) { fs.symlinkSync(ORIGINAIS, path.join(tmp, 'originais')); itens.push('originais'); }
      const t = spawn('tar', ['-czhf', '-', '-C', tmp, ...itens], { stdio: ['ignore', 'pipe', 'pipe'] });
      res.writeHead(200, { ...extra, 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="kits-backup-${hoje()}.tar.gz"`, 'Cache-Control': 'no-store' });
      res.on('close', () => t.kill());
      await pipeline(t.stdout, res).catch(() => res.destroy());
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  const estado = () => {
    const e = leEstado();
    return {
      ...e,
      driveLigado: !!destino,
      guarda: GUARDA,
      hora: HORA,
      rodando: !!rodando,
      locais: locais().reverse().map((f) => ({ arquivo: f, tamanho: fs.statSync(path.join(LOCAL, f)).size })),
      tamanhoTudo: (fs.existsSync(path.join(pastaDados, 'kits.db')) ? fs.statSync(path.join(pastaDados, 'kits.db')).size : 0) + tamanhoPasta(ORIGINAIS),
    };
  };

  const caminhoLocal = (nome) => (locais().includes(nome) ? path.join(LOCAL, nome) : null);

  return { faz, agenda, baixaTudo, estado, caminhoLocal };
}
