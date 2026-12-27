#!/bin/bash
# Déploie la version locale sur le VPS de production (prestalinea.com).
# Usage : ./scripts/deploy-vps.sh
# Refuse de partir si du code n'est pas commité et poussé : ce qui est en ligne doit exister sur GitHub.
set -euo pipefail

HOST="root@51.146.240.191"
KEY="$HOME/.ssh/prestalinea"
APP_DIR="/home/app/prestalinea"
SSH="ssh -i $KEY -o BatchMode=yes"

cd "$(dirname "$0")/.."

if [ -n "$(git status --porcelain)" ]; then
  echo "Déploiement annulé : des fichiers ne sont pas commités." >&2
  git status --short >&2
  exit 1
fi
git fetch --quiet origin
COMMIT="$(git rev-parse HEAD)"
if [ -z "$(git branch -r --contains "$COMMIT")" ]; then
  echo "Déploiement annulé : le commit ${COMMIT:0:7} n'est pas poussé sur GitHub." >&2
  exit 1
fi

echo "→ Envoi du code (${COMMIT:0:7})"
rsync -az --delete -e "$SSH" \
  --exclude node_modules --exclude .next --exclude .git --exclude 'audit/' \
  --exclude '.env*' --exclude '*.docx' --exclude '.claude' --exclude .uploads --exclude '*.log' \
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

# Version en ligne : cat /home/app/prestalinea/REVISION
$SSH "$HOST" "echo '$COMMIT' > $APP_DIR/REVISION && chown app:app $APP_DIR/REVISION"

echo "→ Vérification"
curl -s -o /dev/null -w "https://prestalinea.com → HTTP %{http_code}\n" https://prestalinea.com
