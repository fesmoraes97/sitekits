#!/bin/sh
# Liga o painel em modo de desenvolvimento, só dentro da VPS (127.0.0.1:3000), sem nada no ar.
# Os dados ficam em ./dados (fora do git). Para ver no navegador do Windows, abra um túnel:
#   ssh -L 3000:127.0.0.1:3000 root@IP-DA-VPS    e acesse http://localhost:3000
# Criar o acesso / trocar a senha (com o painel ligado):
#   docker exec -it sitekits-dev npm run senha -- seu@email.com
cd "$(dirname "$0")"
docker rm -f sitekits-dev >/dev/null 2>&1
docker run -d --name sitekits-dev --restart unless-stopped \
  -v "$PWD":/app -e DADOS=/app/dados -w /app/painel \
  -p 127.0.0.1:3000:3000 node:24-alpine npm run dev >/dev/null
sleep 1 && docker logs sitekits-dev 2>&1 | tail -3
