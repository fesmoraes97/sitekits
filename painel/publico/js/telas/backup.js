import { T } from '../comum.js';

export async function tela() {
  T().innerHTML = `<div class="cb"><h1>Backup</h1></div>
  <section><h2>Cópia automática toda madrugada</h2><p class="nt">Vai para o seu Google Drive, guardando as 7 últimas. Entra na etapa de instalação, junto com a autorização da sua conta Google.</p></section>
  <section><h2>Baixar tudo agora</h2><p class="nt">Um arquivo com os dados e as imagens originais. Em construção.</p></section>`;
}
