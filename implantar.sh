#!/bin/sh
# Instala ou atualiza o site novo (pilha "sitekits": painel + site), SEM tocar na retrospectiva (kits_kits).
# Uso, na VPS:   ./implantar.sh            constrói as imagens e sobe/atualiza
#                ./implantar.sh --so-construir   só constrói as imagens (não muda nada no ar)
# Antes da primeira vez: snapshot da VPS na Hostinger (ver README, "Instalação").
set -eu
cd "$(dirname "$0")"

DADOS=/root/kits-dados
SEGREDOS=/root/kits-segredos
VERSAO=$(git rev-parse --short HEAD)

# Só instala o que está no git: nada de mudança solta indo para o ar sem registro.
if [ -n "$(git status --porcelain)" ]; then
  echo "Há mudanças não salvas no git. Faça o commit antes de instalar." >&2
  exit 1
fi

echo "Construindo as imagens (versão $VERSAO)..."
docker build -q -t sitekits-painel:"$VERSAO" -t sitekits-painel:latest painel
docker build -q -t sitekits-site:"$VERSAO" -t sitekits-site:latest site

if [ "${1:-}" = "--so-construir" ]; then
  echo "Imagens prontas. Nada foi colocado no ar."
  exit 0
fi

# Pastas do servidor (fora do projeto e do git). O painel roda como o usuário 1000 (node).
[ -d "$DADOS" ] || { mkdir -p "$DADOS"; chown 1000:1000 "$DADOS"; chmod 755 "$DADOS"; echo "Criei $DADOS"; }
[ -d "$SEGREDOS" ] || { mkdir -p "$SEGREDOS"; chown 1000:1000 "$SEGREDOS"; chmod 700 "$SEGREDOS"; echo "Criei $SEGREDOS"; }

# Destino do backup no Drive (não é segredo; o acesso fica no rclone.conf ao lado)
BACKUP_DESTINO=""
[ -f "$SEGREDOS/ambiente" ] && . "$SEGREDOS/ambiente"
export VERSAO BACKUP_DESTINO

echo "Subindo a pilha sitekits..."
docker stack deploy --resolve-image never -c docker-compose.yml sitekits
echo
echo "Pronto. Em 1 a 2 minutos:"
echo "  painel: https://kitsdobrasileirao.com/painel"
echo "  site:   https://kitsdobrasileirao.com/provisorio"
echo "Situação: docker service ls | grep sitekits"
