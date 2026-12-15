#!/bin/bash
# Déploie la version locale sur le VPS de production (prestalinea.com).
# Usage : ./scripts/deploy-vps.sh
set -euo pipefail

HOST="root@51.146.240.191"
KEY="$HOME/.ssh/prestalinea"
APP_DIR="/home/app/prestalinea"
SSH="ssh -i $KEY -o BatchMode=yes"

cd "$(dirname "$0")/.."

echo "→ Envoi du code"
rsync -az --delete -e "$SSH" \
  --exclude node_modules --exclude .next --exclude .git --exclude 'audit/' \
  --exclude '.env*' --exclude '*.docx' --exclude '.claude' \
  --exclude ecosystem.config.cjs --exclude start.sh \
  ./ "$HOST:$APP_DIR/"

echo "→ Installation, schéma, build et redémarrage"
$SSH "$HOST" "chown -R app:app $APP_DIR && sudo -u app -H bash -lc '
  set -e
  cd ~/prestalinea
  pnpm install --frozen-lockfile
  set -a && . ./.env && set +a
  pnpm exec prisma db push
  NODE_OPTIONS=--max-old-space-size=3072 pnpm build
  ./start.sh
'"

echo "→ Vérification"
curl -s -o /dev/null -w "https://prestalinea.com → HTTP %{http_code}\n" https://prestalinea.com
