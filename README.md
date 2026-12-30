# Site Kits do Brasileirão

Site público (páginas prontas) e painel de cadastro. Regras, decisões e mapa do site: `CLAUDE.md`. Referência das telas: `instrucoes/prototipo/`.

## Estrutura

- `painel/` — painel de cadastro (Node 24, sem dependências externas; banco SQLite embutido no Node).
  - `src/servidor.js` servidor e rotas; `src/auth.js` senha, sessões e limite de tentativas; `src/cli.js` comandos de manutenção.
  - `src/migracoes/` estrutura do banco, aplicada sozinha ao ligar.
  - `publico/` telas do painel (HTML, CSS e JS puros).
- `dados/` — banco e imagens. Fica só no servidor, fora do git.

## Desenvolvimento (na VPS, isolado)

```
./dev.sh                                               # liga em 127.0.0.1:3000
docker exec -it sitekits-dev npm run senha -- seu@email.com   # cria o acesso / troca a senha
docker exec sitekits-dev npm run teste                 # testes
docker rm -f sitekits-dev                              # desliga
```

Para abrir no navegador do Windows: `ssh -L 3000:127.0.0.1:3000 root@IP-DA-VPS` e acesse http://localhost:3000.

Outros comandos: `node src/cli.js desbloquear` (zera o limite de tentativas) e `node src/cli.js sair-de-todos`.
