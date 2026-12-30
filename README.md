# Site Kits do Brasileirão

Site público (páginas prontas) e painel de cadastro. Regras, decisões e mapa do site: `CLAUDE.md`. Referência das telas: `instrucoes/prototipo/`.

## Estrutura

- `painel/` — painel de cadastro (Node 24; banco SQLite embutido no Node; sharp para as imagens).
  - `src/servidor.js` servidor e rotas; `src/auth.js` senha, sessões e limite de tentativas; `src/cli.js` comandos de manutenção.
  - `src/migracoes/` estrutura do banco, aplicada sozinha ao ligar.
  - `publico/` telas do painel (HTML, CSS e JS puros).
  - `src/site/` gera o site público em páginas prontas; `site/a/` são o CSS, o JS e os ícones do site.
  - `src/backup.js` cópia diária, envio ao Google Drive e "Baixar tudo".
- `site/` — configuração do nginx que serve o site público (só arquivos, independe do painel).
- `dados/` — banco e imagens. Fica só no servidor, fora do git.

## Desenvolvimento (na VPS, isolado)

```
./dev.sh                                               # liga o painel (3000) e o site (3001)
docker exec -it sitekits-dev npm run senha -- seu@email.com   # cria o acesso / troca a senha
docker exec sitekits-dev npm run teste                 # testes
docker rm -f sitekits-dev sitekits-site-dev           # desliga
```

Para abrir no navegador do Windows: `ssh -L 3000:127.0.0.1:3000 -L 3001:127.0.0.1:3001 root@IP-DA-VPS` e acesse http://localhost:3000 (painel) e http://localhost:3001 (site).

Outros comandos: `node src/cli.js desbloquear` (zera o limite de tentativas) e `node src/cli.js sair-de-todos`.

## Backup

Todo dia a partir das 4h (Brasília) o painel copia o banco para `dados/backups/` (guarda 7) e, se o Drive estiver ligado, envia a mesma cópia para o Google Drive (guarda 7; a oitava apaga a mais antiga). As imagens originais vão para a subpasta `imagens` do Drive, só as novas: o nome de cada uma é o próprio conteúdo, então nunca muda. Sete cópias completas com imagens não caberiam nos 15 GB grátis do Drive.

O status fica na tela Backup do painel, que também tem "Fazer uma cópia agora" e "Baixar tudo" (banco + imagens originais, .tar.gz).

### Ligar o Google Drive (na instalação)

O acesso ao Drive fica num arquivo **fora do projeto e fora do git**: `/root/kits-segredos/rclone.conf`. Ninguém precisa copiar senha ou código para a conversa.

1. No Windows, abra um túnel extra: `ssh -L 53682:127.0.0.1:53682 root@IP-DA-VPS`
2. Na VPS: `docker run --rm -it --network host -v /root/kits-segredos:/config/rclone rclone/rclone config`
   - `n` (novo), nome `drive`, tipo `drive`, client_id e secret em branco, escopo `drive.file` (o rclone só enxerga o que ele mesmo criou),
   - "Use web browser to automatically authenticate?" `y`: abra o endereço que aparecer no navegador do Windows e autorize com a conta Google.
3. No serviço do painel: `BACKUP_DESTINO=drive:Kits do Brasileirão - backup`, `RCLONE_CONFIG=/segredos/rclone.conf` e a pasta `/root/kits-segredos` montada em `/segredos` (com escrita: o rclone renova o acesso sozinho). A imagem do painel precisa do `rclone` instalado.
4. No painel, Backup → "Fazer uma cópia agora" e confira no Drive.

### Restaurar um backup

1. Desligue o painel (o site continua no ar).
2. Guarde a pasta `dados` atual com outro nome, por segurança.
3. Cópia diária (`kits-AAAA-MM-DD.db.gz`): descompacte (`gunzip`) e coloque como `dados/kits.db`. As imagens já estão em `dados/originais`; se a VPS tiver sido perdida, baixe a pasta `imagens` do Drive para `dados/originais`.
   "Baixar tudo" (`.tar.gz`): `tar -xzf kits-backup-AAAA-MM-DD.tar.gz -C dados` repõe `kits.db` e `originais/`.
4. Ligue o painel. Ele refaz o site sozinho.
