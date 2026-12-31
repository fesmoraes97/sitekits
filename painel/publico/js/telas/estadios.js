// Estádios: a lista sai sozinha dos jogos. Aqui só entra a imagem de cada um (vale para todos os jogos lá).
import { T, $, $$, h, sem, api, enviaImagem, urlImg, aviso, zona, ligaZonas } from '../comum.js';

// "Estádio Banorte", "estadio-banorte.png" e "banorte.png" viram a mesma coisa
const limpa = (t) => sem(t).replace(/[^a-z0-9]+/g, ' ').trim();
const semPalavras = (t) => limpa(t).replace(/\b(estadio|stadium|arena|imagem)\b/g, ' ').replace(/\s+/g, ' ').trim();

export async function tela() {
  const { estadios } = await api('estadios');
  const prontos = estadios.filter((e) => e.imagem_id).length;
  T().innerHTML = `<div class="cb"><h1>Estádios</h1></div>
  <section><p class="nt">A lista sai dos jogos: todo estádio que aparece na planilha entra aqui sozinho. A imagem vale para todos os jogos naquele estádio, em qualquer competição. Sem imagem, o site mostra só o nome e a cidade.</p>
    <p class="nt" style="padding-top:6px"><b>${prontos} de ${estadios.length}</b> com imagem.</p></section>
  ${estadios.length ? `<section><h2>Imagens em lote</h2><p class="nt" style="padding-bottom:10px">Solte vários arquivos de uma vez. O painel acha o estádio pelo nome do arquivo: <code>sofi-stadium.png</code>, <code>estadio-banorte.png</code> ou só <code>banorte.png</code>.</p>
    ${zona({ chave: 'lote', titulo: 'Solte as imagens aqui', dica: 'PNG com fundo transparente', multiplo: true, classe: 'dt' })}</section>
  <div class="li">${estadios.map((e, i) => `<div class="ln es2"><small>${h(e.cidade || '—')}<br>${e.jogos} ${e.jogos === 1 ? 'jogo' : 'jogos'}</small>
    <strong>${h(e.nome)}</strong>
    ${zona({ chave: 'e' + i, titulo: e.imagem_id ? 'Imagem' : 'Falta a imagem', dica: 'Solte ou toque', imagem: e.imagem_id, classe: 'mi2' })}</div>`).join('')}</div>`
    : '<section><p class="nt">Nenhum estádio ainda. Eles aparecem aqui quando os jogos tiverem estádio (pela planilha ou no jogo).</p></section>'}`;

  ligaZonas(T(), async (chave, arquivos) => {
    if (chave !== 'lote') {
      const e = estadios[Number(chave.slice(1))];
      const im = await enviaImagem(arquivos[0]);
      await api('estadios', { nome: e.nome, imagem_id: im.id });
      aviso('Imagem no lugar.');
      return tela();
    }
    const acha = (nomeArq) => {
      const base = nomeArq.replace(/\.[a-z0-9]+$/i, '');
      return estadios.find((e) => limpa(e.nome) === limpa(base)) || estadios.find((e) => semPalavras(e.nome) === semPalavras(base) && semPalavras(base));
    };
    let n = 0; const nao = [];
    for (const f of arquivos) {
      const e = acha(f.name);
      if (!e) { nao.push(f.name); continue; }
      const im = await enviaImagem(f);
      await api('estadios', { nome: e.nome, imagem_id: im.id });
      n++;
    }
    aviso(`${n} ${n === 1 ? 'imagem no lugar' : 'imagens no lugar'}.${nao.length ? ' Não reconheci: ' + nao.join(', ') : ''}`);
    tela();
  });
}
