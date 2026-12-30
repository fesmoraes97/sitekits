#!/bin/sh
# Liga o painel (127.0.0.1:3000) e o site público gerado (127.0.0.1:3001) em modo de desenvolvimento,
# só dentro da VPS, sem nada no ar. Os dados ficam em ./dados (fora do git).
# Para ver no navegador do Windows, abra um túnel:
#   ssh -L 3000:127.0.0.1:3000 -L 3001:127.0.0.1:3001 root@IP-DA-VPS
#   painel: http://localhost:3000    site: http://localhost:3001
# Criar o acesso / trocar a senha (com o painel ligado):
#   docker exec -it sitekits-dev npm run senha -- seu@email.com
cd "$(dirname "$0")"
docker rm -f sitekits-dev sitekits-site-dev >/dev/null 2>&1
docker run -d --name sitekits-dev --restart unless-stopped \
  -v "$PWD":/app -e DADOS=/app/dados -w /app/painel \
  -p 127.0.0.1:3000:3000 node:24-alpine npm run dev >/dev/null
docker run -d --name sitekits-site-dev --restart unless-stopped \
  -v "$PWD/dados":/dados:ro -v "$PWD/site/nginx.conf":/etc/nginx/conf.d/default.conf:ro \
  -v "$PWD/site/seguranca.inc":/etc/nginx/conf.d/seguranca.inc:ro \
  -p 127.0.0.1:3001:80 nginx:alpine >/dev/null
sleep 2 && docker logs sitekits-dev 2>&1 | tail -3
