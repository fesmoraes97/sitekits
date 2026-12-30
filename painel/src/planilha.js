// Lê a planilha de jogos (.xlsx ou .csv) e transforma em jogos, apontando o erro de cada linha.
import lerXlsx from 'read-excel-file/node';
import { MATA } from './regras.js';

export const sem = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// --- leitura bruta: lista de linhas, cada linha uma lista de células
export async function leLinhas(buf) {
  if (buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    const r = await lerXlsx(buf);
    return Array.isArray(r?.[0]?.data) ? r[0].data : r; // versões novas devolvem as abas; usa a primeira
  }
  let texto = buf.toString('utf8');
  if (texto.includes('�')) texto = buf.toString('latin1'); // CSV salvo pelo Excel em Windows
  return leCsv(texto.replace(/^﻿/, ''));
}

export function leCsv(texto) {
  const primeira = texto.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].sort((a, b) => primeira.split(b).length - primeira.split(a).length)[0];
  const linhas = []; let linha = [], cel = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { cel += '"'; i++; }
      else if (c === '"') aspas = false;
      else cel += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(cel); cel = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(cel); linhas.push(linha); linha = []; cel = '';
    } else cel += c;
  }
  if (cel || linha.length) { linha.push(cel); linhas.push(linha); }
  return linhas;
}

// --- colunas aceitas (o nome pode variar um pouco)
const COLUNAS = {
  fase: ['fase', 'etapa'],
  grupo: ['grupo'],
  rodada: ['rodada', 'rod'],
  data: ['data', 'dia'],
  hora: ['horario', 'hora'],
  mandante: ['mandante', 'casa', 'time 1', 'time1', 'time da casa'],
  visitante: ['visitante', 'fora', 'time 2', 'time2'],
  estadio: ['estadio', 'local'],
  cidade: ['cidade', 'cidade/uf', 'cidade uf'],
};

const FASE_TEXTO = [
  [/^grupo|fase de grupos/, 'grupos'], [/16|segunda fase|32 avos|dezesseis/, '16avos'], [/oitava/, 'oitavas'],
  [/quarta/, 'quartas'], [/semi/, 'semi'], [/3|terceiro/, 'terceiro'], [/^final/, 'final'],
];

const pad = (n) => String(n).padStart(2, '0');

function leData(v, anoPadrao) {
  if (v == null || v === '') return { valor: null };
  if (v instanceof Date && !isNaN(v)) return { valor: `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}` };
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let a, mes, d;
  if (m) [, a, mes, d] = m;
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/))) {
    [, d, mes, a] = m;
    a = a ? (a.length === 2 ? '20' + a : a) : anoPadrao;
  } else return { erro: `data "${s}" não entendida (use dd/mm/aaaa)` };
  const iso = `${a}-${pad(mes)}-${pad(d)}`;
  const t = new Date(iso + 'T12:00:00Z');
  if (isNaN(t) || t.getUTCDate() !== Number(d)) return { erro: `data "${s}" não existe` };
  return { valor: iso };
}

function leHora(v) {
  if (v == null || v === '') return { valor: null };
  if (v instanceof Date && !isNaN(v)) return { valor: `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}` };
  if (typeof v === 'number' && v >= 0 && v < 1) { const min = Math.round(v * 1440); return { valor: `${pad(Math.floor(min / 60))}:${pad(min % 60)}` }; }
  const m = String(v).trim().toLowerCase().match(/^(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?\s*(?:min)?$/);
  if (!m || Number(m[1]) > 23 || Number(m[2] || 0) > 59) return { erro: `horário "${v}" não entendido (use 16:00)` };
  return { valor: `${pad(m[1])}:${m[2] || '00'}` };
}

// times: [{id, sigla, nome}]; comp: {formato, ano}
export function interpreta(linhas, { times, comp }) {
  const iCab = linhas.findIndex((l) => l.some((c) => COLUNAS.mandante.includes(sem(c))));
  if (iCab < 0) return { jogos: [], erros: ['Não achei a linha de títulos. A planilha precisa das colunas mandante e visitante (veja a planilha modelo).'] };
  const cab = linhas[iCab].map(sem);
  const col = {};
  for (const [k, nomes] of Object.entries(COLUNAS)) { const i = cab.findIndex((c) => nomes.includes(c)); if (i >= 0) col[k] = i; }
  if (comp.formato === 'pontos' && col.rodada == null) return { jogos: [], erros: ['Falta a coluna rodada.'] };

  const porSigla = new Map(times.map((t) => [t.sigla.toUpperCase(), t]));
  const porNome = new Map(times.map((t) => [sem(t.nome), t]));
  const achaTime = (v) => porSigla.get(String(v).trim().toUpperCase()) || porNome.get(sem(v));

  const jogos = [], erros = [];
  for (let i = iCab + 1; i < linhas.length; i++) {
    const l = linhas[i], n = i + 1;
    const cel = (k) => (col[k] == null ? '' : l[col[k]] ?? '');
    if (l.every((c) => c == null || String(c).trim() === '')) continue;
    const problemas = [];
    const j = { linha: n, estadio: String(cel('estadio')).trim().slice(0, 120), cidade: String(cel('cidade')).trim().slice(0, 80) };

    // fase e rodada
    if (comp.formato === 'pontos') j.fase = 'rodada';
    else {
      const f = sem(cel('fase'));
      j.fase = f ? FASE_TEXTO.find(([re]) => re.test(f))?.[1] : String(cel('grupo')).trim() ? 'grupos' : null;
      if (!j.fase) problemas.push(f ? `fase "${cel('fase')}" não reconhecida` : 'falta a fase');
    }
    const r = String(cel('rodada')).trim();
    j.rodada = r ? Number(r) : null;
    if (r && !(Number.isInteger(j.rodada) && j.rodada >= 1 && j.rodada <= 99)) problemas.push(`rodada "${r}" inválida`);
    if (j.fase === 'rodada' && !r) problemas.push('falta a rodada');
    j.grupo = j.fase === 'grupos' ? String(cel('grupo')).trim().toUpperCase().replace(/^GRUPO\s*/, '').slice(0, 3) || null : null;
    if (j.fase === 'grupos' && !j.grupo) problemas.push('falta o grupo');

    const d = leData(cel('data'), comp.ano), h = leHora(cel('hora'));
    if (d.erro) problemas.push(d.erro); else j.data = d.valor;
    if (h.erro) problemas.push(h.erro); else j.hora = h.valor;

    for (const lado of ['mandante', 'visitante']) {
      const v = String(cel(lado)).trim();
      const t = v ? achaTime(v) : null;
      j[`${lado}_id`] = t?.id ?? null;
      j[`${lado}_rotulo`] = '';
      j[`${lado}_nome`] = t?.nome ?? v;
      if (t) continue;
      // No mata-mata o time pode não estar definido: o texto vira o rótulo ("1º do Grupo A").
      if (MATA.includes(j.fase)) j[`${lado}_rotulo`] = v.slice(0, 60);
      else problemas.push(v ? `time "${v}" não cadastrado` : `falta o ${lado}`);
    }
    if (j.mandante_id && j.mandante_id === j.visitante_id) problemas.push('mandante e visitante são o mesmo time');

    if (problemas.length) erros.push(`Linha ${n}: ${problemas.join('; ')}.`);
    else jogos.push(j);
  }
  if (!jogos.length && !erros.length) erros.push('A planilha não tem jogos abaixo da linha de títulos.');
  return { jogos, erros };
}

export function modeloCsv(formato) {
  const linhas = formato === 'grupos'
    ? [['fase', 'grupo', 'rodada', 'data', 'horario', 'mandante', 'visitante', 'estadio', 'cidade'],
       ['grupos', 'C', '1', '13/06/2026', '19:00', 'BRA', 'MAR', 'MetLife Stadium', 'Nova Jersey'],
       ['oitavas', '', '', '04/07/2026', '17:00', '1º do Grupo C', '2º do Grupo F', 'Estádio', 'Cidade']]
    : [['rodada', 'data', 'horario', 'mandante', 'visitante', 'estadio', 'cidade'],
       ['34', '05/11/2026', '19:30', 'PAL', 'REM', 'Nubank Parque', 'São Paulo/SP'],
       ['34', '05/11/2026', '21:30', 'Cruzeiro', 'Bahia', 'Mineirão', 'Belo Horizonte/MG']];
  // ponto e vírgula + BOM: o Excel em português abre direto, com acentos
  return '﻿' + linhas.map((l) => l.join(';')).join('\r\n') + '\r\n';
}
