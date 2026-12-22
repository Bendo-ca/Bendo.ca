#!/usr/bin/env bash
# Met le serveur à jour : sauvegarde, récupère le nouveau code, reconstruit, redémarre.
# Si la sauvegarde échoue, rien d'autre n'est fait.
#
#   ./deploy/update.sh
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env.production}"
PORT="${APP_PORT:-3000}"

compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.yml -f docker-compose.server.yml "$@"; }

echo "== Sauvegarde avant mise à jour"
./deploy/backup.sh

echo "== Nouveau code"
git pull --ff-only

echo "== Reconstruction et redémarrage"
compose up -d --build

echo "== Attente de l'app"
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1; then
    echo "L'app répond."
    compose ps
    exit 0
  fi
  sleep 3
done

echo "L'app ne répond pas après 3 minutes. Journal :" >&2
compose logs --tail 80 app >&2
exit 1
