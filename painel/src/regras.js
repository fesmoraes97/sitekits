// Regras de conteúdo do CLAUDE.md, num lugar só: o painel usa para avisar o que falta,
// e o site usa para decidir o que mostrar.

export const TIPOS = ['TITULAR', 'RESERVA', 'ALTERNATIVO', 'FOURTH', 'ESPECIAL'];

export const FASES = {
  rodada: 'Rodada',
  grupos: 'Fase de grupos',
  '16avos': '16 avos de final',
  oitavas: 'Oitavas de final',
  quartas: 'Quartas de final',
  semi: 'Semifinal',
  terceiro: 'Disputa do 3º lugar',
  final: 'Final',
};
export const FASES_CURTAS = { '16avos': '16 avos', oitavas: 'Oitavas', quartas: 'Quartas', semi: 'Semifinal', terceiro: '3º lugar', final: 'Final' };
export const MATA = ['16avos', 'oitavas', 'quartas', 'semi', 'terceiro', 'final'];
export const ehMata = (fase) => MATA.includes(fase);

// "Rodada 34", "Grupo C, 2ª rodada", "Oitavas de final"
export function rotuloFase(j) {
  if (j.fase === 'rodada') return `Rodada ${j.rodada ?? '?'}`;
  if (j.fase === 'grupos') return j.grupo ? `Grupo ${j.grupo}${j.rodada ? `, ${j.rodada}ª rodada` : ''}` : 'Fase de grupos';
  return FASES[j.fase] || j.fase;
}

export const nomeLado = (j, lado) => j[lado]?.nome || j[`${lado}_rotulo`] || 'A definir';

// Recebe o jogo montado (ver jogos.js: montaJogo) e diz:
//  falta: o que impede de publicar (placar, frente das duas camisas e o tipo de cada uma);
//  extra: complementos que ainda não existem e que o site simplesmente esconde.
export function analisaJogo(j) {
  const falta = [], extra = [];
  const encerrado = j.gols_mandante != null;
  const nome = (l) => nomeLado(j, l);
  if (!j.mandante || !j.visitante) falta.push('definir os dois times');
  if (!encerrado) falta.push('o placar (o jogo ainda não terminou)');
  if (encerrado) {
    if (ehMata(j.fase) && j.gols_mandante === j.gols_visitante && j.penaltis_mandante == null)
      falta.push('o resultado dos pênaltis (empate no mata-mata)');
    for (const l of ['mandante', 'visitante']) {
      const lado = j.lados[l];
      if (!lado.frente) falta.push(`a frente da camisa do ${nome(l)}`);
      if (!lado.tipo) falta.push(`o tipo da camisa do ${nome(l)}`);
    }
    for (const l of ['mandante', 'visitante']) {
      const placar = l === 'mandante' ? j.gols_mandante : j.gols_visitante;
      const comAutor = j.gols.filter((g) => g.lado === l && g.jogador).length;
      if (placar > comAutor) extra.push(`autores dos gols do ${nome(l)}`);
    }
  }
  for (const l of ['mandante', 'visitante']) {
    if (!j.lados[l].linha) extra.push(`manequim de linha do ${nome(l)}`);
    if (!j.lados[l].goleiro) extra.push(`manequim do goleiro do ${nome(l)}`);
  }
  if (!j.arbitragem_id) extra.push('manequim da arbitragem');
  if (!j.arbitro) extra.push('nome do árbitro');
  return { encerrado, falta, extra };
}

// Regra das costas: quem fez mais gols pelo time (gol contra não conta); empate, quem marcou primeiro.
// Sem gol: maior nota de linha no Sofascore (o painel só lembra a regra).
export function sugestaoCostas(j, lado) {
  const minuto = (m) => { const [a, b] = String(m || '').split('+'); return (Number(a) || 999) + (Number(b) || 0) / 100; };
  const conta = new Map();
  for (const g of j.gols) {
    if (g.lado !== lado || !g.jogador || g.contra) continue;
    const c = conta.get(g.jogador) || { gols: 0, primeiro: 999 };
    c.gols++; c.primeiro = Math.min(c.primeiro, minuto(g.minuto));
    conta.set(g.jogador, c);
  }
  const [melhor] = [...conta].sort((a, b) => b[1].gols - a[1].gols || a[1].primeiro - b[1].primeiro);
  return melhor ? { jogador: melhor[0], gols: melhor[1].gols } : null;
}
