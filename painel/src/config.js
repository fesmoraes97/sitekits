// Configuração lida do ambiente. Nada de senha ou chave aqui: o painel não precisa de nenhuma.
import { fileURLToPath } from 'node:url';

export const config = {
  porta: Number(process.env.PORTA || 3000),
  // Pasta com o banco e as imagens. Fica fora do git (ver .gitignore).
  dados: process.env.DADOS || fileURLToPath(new URL('../../dados/', import.meta.url)),
  // Caminho do painel no endereço, ex.: /painel. Vazio = raiz.
  base: (process.env.BASE || '').replace(/\/+$/, ''),
  // 1 quando o painel estiver atrás do Traefik com https: o cookie só viaja criptografado.
  https: process.env.HTTPS === '1',
  // 1 quando houver um proxy (Traefik) na frente: o IP do visitante vem no X-Forwarded-For.
  confiaProxy: process.env.CONFIA_PROXY === '1',
};
