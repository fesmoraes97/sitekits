// Lê o banco e organiza o que o site mostra. Só jogo "no ar" mostra placar e camisas;
// os outros aparecem como jogo marcado (data, horário, camisa "A definir").
import { montaJogo } from '../jogos.js';
import { MATA, ehMata } from '../regras.js';
import { sem } from '../planilha.js';

const ordemFase = (f) => (f === 'rodada' ? 0 : f === 'grupos' ? 1 : 2 + MATA.indexOf(f));
const comparaJogos = (a, b) =>
  ordemFase(a.fase) - ordemFase(b.fase) || (a.rodada ?? 0) - (b.rodada ?? 0) ||
  (a.data ?? '9999').localeCompare(b.data ?? '9999') || (a.hora ?? '99').localeCompare(b.hora ?? '99') || a.numero - b.numero;

export function carrega(db, { previa = null } = {}) {
  const times = new Map(db.prepare('SELECT id, sigla, nome, tipo, escudo_id FROM times').all().map((t) => [t.id, t]));
  const estadios = new Map(db.prepare('SELECT chave, imagem_id FROM estadios WHERE imagem_id IS NOT NULL').all().map((e) => [e.chave, e.imagem_id]));
  const comps = db.prepare('SELECT * FROM competicoes').all();
  for (const c of comps) {
    c.grupos = db.prepare("SELECT DISTINCT grupo FROM competicao_times WHERE competicao_id = ? AND grupo IS NOT NULL AND grupo <> '' ORDER BY grupo").all(c.id).map((r) => r.grupo);
    c.timesGrupo = db.prepare('SELECT time_id, grupo FROM competicao_times WHERE competicao_id = ?').all(c.id);
    c.jogos = db.prepare('SELECT id FROM jogos WHERE competicao_id = ?').all(c.id)
      .map(({ id }) => vista(montaJogo(db, id), c, times, previa === id, estadios))
      .sort(comparaJogos);
    for (const g of new Set(c.jogos.filter((j) => j.fase === 'grupos').map((j) => j.grupo))) if (g && !c.grupos.includes(g)) c.grupos.push(g);
    c.grupos.sort();
  }
  // mais recente primeiro
  comps.sort((a, b) => b.ano - a.ano || (b.inicio ?? '').localeCompare(a.inicio ?? '') || a.nome.localeCompare(b.nome));
  return { times, comps };
}

function vista(j, comp, times, forcaPublicado, estadios) {
  const pub = (j.situacao === 'no_ar' || forcaPublicado) && j.gols_mandante != null;
  const lado = (l) => {
    const x = j.lados[l];
    return pub ? { frente: x.frente, costas: x.costas, tipo: x.tipo, linha: x.linha, goleiro: x.goleiro } : {};
  };
  return {
    id: j.id, numero: j.numero, comp, fase: j.fase, rodada: j.rodada, grupo: j.grupo,
    data: j.data, hora: j.hora, estadio: j.estadio, cidade: j.cidade, estadioImg: j.estadio ? estadios.get(sem(j.estadio)) ?? null : null,
    m: j.mandante_id ? times.get(j.mandante_id) : null, v: j.visitante_id ? times.get(j.visitante_id) : null,
    mr: j.mandante_rotulo, vr: j.visitante_rotulo,
    pub, mata: ehMata(j.fase),
    gm: pub ? j.gols_mandante : null, gv: pub ? j.gols_visitante : null,
    pm: pub ? j.penaltis_mandante : null, pv: pub ? j.penaltis_visitante : null, prorrogacao: pub && !!j.prorrogacao,
    gols: pub ? j.gols : [],
    lados: { mandante: lado('mandante'), visitante: lado('visitante') },
    arbitro: pub ? j.arbitro : '', arbitragem: pub ? j.arbitragem_id : null,
  };
}

// Situação de cada competição em relação a hoje (AAAA-MM-DD, horário de Brasília).
export function situacoes(comps, hoje) {
  const andando = (c) => c.inicio && c.fim && c.inicio <= hoje && hoje <= c.fim;
  const r = new Map();
  for (const c of comps) {
    const n = c.jogos.length;
    if (c.fim && hoje > c.fim) r.set(c, { texto: `Encerrado • ${n} jogos`, on: false });
    else if (c.inicio && hoje < c.inicio) r.set(c, { texto: `Começa em ${dataExtenso(c.inicio)}`, on: false, futuro: true });
    else if (andando(c)) {
      // clube parado enquanto acontece um torneio de seleções (ex.: Brasileirão durante a Copa)
      const copa = c.participantes === 'clubes' && comps.find((o) => o !== c && o.participantes === 'selecoes' && andando(o));
      r.set(c, copa ? { texto: `Em pausa até o fim da ${copa.nome}`, on: false } : { texto: 'Acontecendo agora', on: true });
    } else r.set(c, { texto: n ? `${n} jogos` : 'Em breve', on: false });
  }
  return r;
}

export function destaque(comps, sit, hoje) {
  const on = comps.filter((c) => sit.get(c).on).sort((a, b) => (b.inicio ?? '').localeCompare(a.inicio ?? ''))[0];
  if (on) return on;
  const prox = comps.filter((c) => c.inicio && c.inicio > hoje).sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
  return prox || comps[0] || null;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const dataExtenso = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };
export const hojeBrasilia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
export { comparaJogos };
