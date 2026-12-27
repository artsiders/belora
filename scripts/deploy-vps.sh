#!/bin/bash
# Déploie la branche main sur le VPS (prestalinea.com) : push vers GitHub, puis pull sur le VPS.
# Usage : ./scripts/deploy-vps.sh
# Version en ligne : git log -1, dans /home/app/prestalinea sur le VPS.
set -euo pipefail

HOST="root@51.146.240.191"
KEY="$HOME/.ssh/prestalinea"
APP_DIR="/home/app/prestalinea"
SSH="ssh -i $KEY -o BatchMode=yes"

cd "$(dirname "$0")/.."

if [ "$(git branch --show-current)" != "main" ]; then
  echo "Déploiement annulé : placez-vous sur la branche main." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Déploiement annulé : des fichiers ne sont pas commités." >&2
  git status --short >&2
  exit 1
fi

COMMIT="$(git rev-parse HEAD)"
echo "→ Push de main (${COMMIT:0:7})"
git push origin main

echo "→ Pull, installation, schéma, build et redémarrage"
$SSH "$HOST" "sudo -u app -H bash -lc '
  set -e
  cd $APP_DIR
  # Le build peut retoucher des fichiers suivis : on repart de la version commitée
  git reset --quiet --hard
  git pull --ff-only origin main
  if [ \"\$(git rev-parse HEAD)\" != \"$COMMIT\" ]; then
    echo \"Déploiement annulé : le VPS n a pas reçu le commit attendu.\" >&2
    exit 1
  fi
  pnpm install --frozen-lockfile
  set -a && . ./.env && set +a
  pnpm exec prisma db push
  NODE_OPTIONS=--max-old-space-size=3072 pnpm build
  ./start.sh
'"

echo "→ Vérification"
curl -s -o /dev/null -w "https://prestalinea.com → HTTP %{http_code}\n" https://prestalinea.com
