#!/usr/bin/env bash
# Crée le tout premier administrateur, puis ferme la porte de création.
# Le mot de passe se tape ici, sur le serveur, et n'est jamais affiché ni enregistré.
#
#   ./deploy/create-admin.sh
#
# Une fois l'administrateur créé, la ligne SETUP_SECRET est retirée de .env.production
# et l'app est redémarrée : la route de création est alors fermée.
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env.production}"
PORT="${APP_PORT:-3000}"

compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.yml -f docker-compose.server.yml "$@"; }

if [ ! -f "$ENV_FILE" ]; then
  echo "$ENV_FILE introuvable." >&2
  exit 1
fi
setup_secret="$(grep -E '^SETUP_SECRET=' "$ENV_FILE" | head -n 1 | cut -d= -f2-)"
if [ -z "$setup_secret" ]; then
  echo "Pas de SETUP_SECRET : l'administrateur a probablement déjà été créé." >&2
  exit 1
fi
if ! curl -fsS "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1; then
  echo "L'app ne répond pas sur le port $PORT : la démarrer d'abord (docker compose ... up -d)." >&2
  exit 1
fi

read -r -p "Courriel de l'administrateur : " email
read -r -p "Prénom : " first_name
read -r -p "Nom : " last_name
read -r -s -p "Mot de passe (12 caractères minimum, rien ne s'affiche) : " password
echo
read -r -s -p "Confirmer le mot de passe : " password_again
echo
if [ "$password" != "$password_again" ]; then
  echo "Les deux mots de passe sont différents." >&2
  exit 1
fi

umask 077
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Le JSON est construit par Python : aucun caractère spécial ne peut le casser.
EMAIL="$email" FIRST="$first_name" LAST="$last_name" PASSWORD="$password" python3 -c '
import json, os
print(json.dumps({
    "email": os.environ["EMAIL"],
    "password": os.environ["PASSWORD"],
    "firstName": os.environ["FIRST"],
    "lastName": os.environ["LAST"],
}))' > "$work/body.json"
printf 'x-setup-secret: %s\n' "$setup_secret" > "$work/headers.txt"

status="$(curl -sS -o "$work/response.json" -w '%{http_code}' -X POST \
  "http://127.0.0.1:$PORT/api/setup/create-admin" \
  -H "Content-Type: application/json" -H "@$work/headers.txt" \
  --data-binary "@$work/body.json")"

if [ "$status" != "200" ]; then
  echo "Échec (code $status) :" >&2
  # Le message d'erreur du serveur ne contient ni mot de passe ni secret.
  python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d.get("message") or d.get("error") or d)' "$work/response.json" >&2 || true
  exit 1
fi

echo "Administrateur créé."
sed -i '/^SETUP_SECRET=/d' "$ENV_FILE"
compose up -d --force-recreate --no-deps app > /dev/null
echo "La création d'administrateur est maintenant fermée (SETUP_SECRET retiré, app redémarrée)."
