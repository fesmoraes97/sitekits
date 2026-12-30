// Recebe imagens, confere se são imagens de verdade, limpa SVG e guarda o original.
// As versões leves (WebP) saem daqui, sob demanda, e ficam guardadas em dados/cache.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { optimize } from 'svgo';

export const LIMITE_IMAGEM = 60 * 1024 * 1024; // PNG de 2778x2500 costuma ficar bem abaixo disso
sharp.cache(false);

// --- SVG: só passa o que é desenho. Nada de script, eventos, links externos ou HTML embutido.
const PERMITIDOS = new Set(('svg g a path rect circle ellipse line polyline polygon text tspan textPath defs use symbol title desc style ' +
  'linearGradient radialGradient stop clipPath mask pattern marker image filter feBlend feColorMatrix feComponentTransfer feComposite ' +
  'feFlood feGaussianBlur feMerge feMergeNode feOffset feFuncA feFuncR feFuncG feFuncB feDropShadow feMorphology switch').split(' '));
const linkSeguro = (v) => /^#/.test(v) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v);

const limpador = {
  name: 'limpaKits',
  fn: () => ({
    element: {
      enter: (no, pai) => {
        if (!PERMITIDOS.has(no.name)) { pai.children = pai.children.filter((c) => c !== no); return; }
        for (const k of Object.keys(no.attributes)) {
          const v = String(no.attributes[k]);
          const nome = k.toLowerCase();
          if (nome.startsWith('on')) delete no.attributes[k];
          else if ((nome === 'href' || nome === 'xlink:href' || nome.endsWith(':href')) && !linkSeguro(v.trim())) delete no.attributes[k];
          else if (/javascript:|url\(\s*(?!['"]?#)/i.test(v)) delete no.attributes[k];
        }
        if (no.name === 'style') {
          const css = no.children.map((c) => c.value || '').join('');
          if (/@import|javascript:|url\(\s*(?!['"]?#)|expression\(/i.test(css)) pai.children = pai.children.filter((c) => c !== no);
        }
      },
    },
  }),
};

export function limpaSvg(texto) {
  if (/<!ENTITY/i.test(texto)) throw erro('SVG com entidades externas não é aceito.');
  const r = optimize(texto, {
    multipass: false,
    plugins: [{ name: 'preset-default', params: { overrides: { cleanupIds: false } } }, 'removeScripts', limpador],
  });
  if (!/^<svg[\s>]/.test(r.data.trim())) throw erro('Esse SVG não parece um desenho válido.');
  return r.data;
}

const erro = (m, status = 400) => Object.assign(new Error(m), { status });

// Descobre o formato pelos primeiros bytes (não confia no nome nem no tipo informado).
function formatoDe(buf) {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  const ini = buf.subarray(0, 2048).toString('utf8').replace(/^﻿/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(ini)) return 'svg';
  return null;
}

export function criaImagens(db, pastaDados) {
  const ORIG = path.join(pastaDados, 'originais');
  const CACHE = path.join(pastaDados, 'cache');

  async function guarda(buf, nomeEnviado = '') {
    const formato = formatoDe(buf);
    if (!formato) throw erro('Esse arquivo não é uma imagem PNG, JPG, WebP ou SVG.');
    let dados = buf, largura = null, altura = null;
    if (formato === 'svg') dados = Buffer.from(limpaSvg(buf.toString('utf8')));
    try {
      const m = await sharp(dados, { limitInputPixels: 80e6 }).metadata();
      largura = m.width ?? null; altura = m.height ?? null;
    } catch { throw erro('Não consegui abrir essa imagem. O arquivo pode estar corrompido.'); }
    const hash = crypto.createHash('sha256').update(dados).digest('hex');
    const ja = db.prepare('SELECT id FROM imagens WHERE hash = ?').get(hash);
    if (ja) return descreve(ja.id);
    const rel = path.posix.join('originais', hash.slice(0, 2), `${hash}.${formato}`);
    fs.mkdirSync(path.join(ORIG, hash.slice(0, 2)), { recursive: true });
    fs.writeFileSync(path.join(pastaDados, rel), dados);
    const r = db.prepare('INSERT INTO imagens (hash, original, nome_enviado, formato, largura, altura) VALUES (?, ?, ?, ?, ?, ?)')
      .run(hash, rel, String(nomeEnviado).slice(0, 200), formato, largura, altura);
    return descreve(Number(r.lastInsertRowid));
  }

  function descreve(id) {
    const i = db.prepare('SELECT id, hash, formato, largura, altura, nome_enviado FROM imagens WHERE id = ?').get(id);
    return i && { id: i.id, formato: i.formato, largura: i.largura, altura: i.altura, nome: i.nome_enviado };
  }

  const original = (id) => {
    const i = db.prepare('SELECT hash, original, formato FROM imagens WHERE id = ?').get(id);
    return i && { ...i, caminho: path.join(pastaDados, i.original) };
  };

  // Versão leve em WebP com a largura pedida (sem aumentar a original). Fica em cache.
  async function leve(id, largura) {
    const o = original(id);
    if (!o) return null;
    const destino = path.join(CACHE, o.hash.slice(0, 2), `${o.hash}-${largura}.webp`);
    if (!fs.existsSync(destino)) {
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      const tmp = destino + '.' + process.pid + '.tmp';
      await sharp(o.caminho, { limitInputPixels: 80e6, density: o.formato === 'svg' ? 300 : undefined })
        .resize({ width: largura, withoutEnlargement: o.formato !== 'svg' })
        .webp({ quality: 86, alphaQuality: 100, effort: 4 })
        .toFile(tmp);
      fs.renameSync(tmp, destino);
    }
    return { caminho: destino, hash: o.hash };
  }

  return { guarda, descreve, original, leve };
}
