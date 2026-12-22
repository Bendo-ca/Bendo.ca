#!/usr/bin/env bash
# Restaure une sauvegarde faite par deploy/backup.sh.
#
#   ./deploy/restore.sh /var/backups/bendo/20261222-030000
#
# ATTENTION : cette opération REMPLACE les données actuelles (MySQL, MongoDB, fichiers
# téléversés) par celles de la sauvegarde. Les sommes de contrôle sont vérifiées d'abord :
# si un fichier est abîmé, rien n'est touché.
#
# Réglages possibles :
#   ENV_FILE, COMPOSE_PROJECT_NAME   comme pour backup.sh
#   RESTORE_START_SERVICES=0         ne pas redémarrer l'app et les tâches planifiées à la fin
#   deuxième argument --yes          ne pas demander de confirmation (pour les tests)
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env.production}"
PROJECT="${COMPOSE_PROJECT_NAME:-bendo}"
src="${1:-}"

compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.yml "$@"; }

if [ -z "$src" ] || [ ! -d "$src" ]; then
  echo "Usage : $0 <dossier-de-sauvegarde> [--yes]" >&2
  exit 2
fi
if [ ! -f "$ENV_FILE" ]; then
  echo "Fichier $ENV_FILE introuvable : lancer ce script depuis le dossier du projet." >&2
  exit 1
fi

echo "Vérification des sommes de contrôle..."
(cd "$src" && sha256sum -c SHA256SUMS)

if [ "${2:-}" != "--yes" ]; then
  echo
  echo "Les données actuelles vont être REMPLACÉES par celles de : $src"
  read -r -p "Tapez RESTAURER pour continuer : " answer
  if [ "$answer" != "RESTAURER" ]; then
    echo "Annulé, rien n'a été modifié."
    exit 1
  fi
fi

running="$(compose ps --status running --services)"
for service in mysql mongo; do
  if ! grep -qx "$service" <<<"$running"; then
    echo "Le service $service ne tourne pas : démarrer d'abord les bases (docker compose up -d mysql mongo)." >&2
    exit 1
  fi
done

echo "Arrêt de l'app et des tâches planifiées..."
compose stop app cron > /dev/null 2>&1 || true

echo "MySQL..."
# shellcheck disable=SC2016  # voulu : ces variables sont lues par le shell du conteneur, pas par celui-ci
gunzip -c "$src/mysql.sql.gz" \
  | compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" "$MYSQL_DATABASE"'

echo "MongoDB..."
compose exec -T mongo mongorestore --quiet --archive --gzip --drop < "$src/mongo.archive.gz"

for archive in "$src"/files-*.tar.gz; do
  [ -e "$archive" ] || continue
  volume="$(basename "$archive" .tar.gz)"
  volume="${volume#files-}"
  echo "Fichiers ($volume)..."
  docker run --rm -i -v "${PROJECT}_${volume}:/data" alpine:3 sh -c 'find /data -mindepth 1 -delete && tar -xzf - -C /data' < "$archive"
done

if [ "${RESTORE_START_SERVICES:-1}" = "1" ]; then
  echo "Redémarrage de l'app..."
  compose start app cron > /dev/null 2>&1 || echo "L'app n'a pas pu être redémarrée automatiquement : docker compose --env-file $ENV_FILE up -d"
fi

echo "Restauration terminée."
