// Monta um jogo completo a partir do banco (times, camisas usadas, gols), no formato que o painel
// e o site usam.
import { analisaJogo } from './regras.js';

const LADOS = ['mandante', 'visitante'];

export function montaJogo(db, id) {
  const j = db.prepare('SELECT * FROM jogos WHERE id = ?').get(id);
  if (!j) return null;
  const time = (tid) => tid && db.prepare('SELECT id, sigla, nome, tipo, escudo_id, estadio, cidade FROM times WHERE id = ?').get(tid);
  const jogo = { ...j, mandante: time(j.mandante_id) || null, visitante: time(j.visitante_id) || null, lados: {} };
  for (const l of LADOS) {
    const r = db.prepare('SELECT * FROM jogo_lados WHERE jogo_id = ? AND lado = ?').get(id, l) || {};
    const v = r.versao_id
      ? db.prepare(`SELECT v.id, v.numero, v.descricao, v.frente_id, v.costas_id, c.id AS camisa_id, c.tipo, c.ano, c.nome
                    FROM camisa_versoes v JOIN camisas c ON c.id = v.camisa_id WHERE v.id = ?`).get(r.versao_id)
      : null;
    jogo.lados[l] = {
      versao_id: r.versao_id ?? null,
      versao: v || null,
      frente_propria_id: r.frente_propria_id ?? null,
      costas_propria_id: r.costas_propria_id ?? null,
      tipo: r.tipo ?? null,
      linha: r.linha_id ?? null,
      goleiro: r.goleiro_id ?? null,
      // o que vale no site: a própria do jogo, senão a do acervo
      frente: r.frente_propria_id ?? v?.frente_id ?? null,
      costas: r.costas_propria_id ?? (r.frente_propria_id ? null : v?.costas_id) ?? null,
    };
  }
  jogo.gols = db.prepare('SELECT lado, jogador, minuto, contra, penalti FROM gols WHERE jogo_id = ? ORDER BY ordem').all(id);
  jogo.analise = analisaJogo(jogo);
  return jogo;
}

export { LADOS };
