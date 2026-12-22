#!/usr/bin/env bash
# Sauvegarde complète de Bendo.ca : base MySQL, base MongoDB et fichiers téléversés.
#
# À lancer depuis le dossier du projet, sur le serveur où tourne docker compose :
#   ./deploy/backup.sh
#
# Chaque sauvegarde va dans son propre dossier daté (BACKUP_DIR/AAAAMMJJ-HHMMSS), avec
# une somme de contrôle par fichier. Les sauvegardes de plus de KEEP_DAYS jours sont supprimées.
#
# Réglages possibles (variables d'environnement) :
#   ENV_FILE           fichier de secrets de compose        (défaut : .env.production)
#   BACKUP_DIR         où écrire les sauvegardes            (défaut : /var/backups/bendo)
#   KEEP_DAYS          durée de conservation en jours       (défaut : 14)
#   COMPOSE_PROJECT_NAME  nom du projet compose             (défaut : bendo)
#   BACKUP_SKIP_FILES  mettre 1 pour ne pas copier les fichiers téléversés
#
# NE CONTIENT PAS le fichier de secrets. La clé DATA_ENCRYPTION_KEY doit être gardée
# à part (gestionnaire de mots de passe) : sans elle, les données chiffrées sont illisibles.
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env.production}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/bendo}"
KEEP_DAYS="${KEEP_DAYS:-14}"
PROJECT="${COMPOSE_PROJECT_NAME:-bendo}"
SKIP_FILES="${BACKUP_SKIP_FILES:-0}"

compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.yml "$@"; }

if [ ! -f "$ENV_FILE" ]; then
  echo "Fichier $ENV_FILE introuvable : lancer ce script depuis le dossier du projet." >&2
  exit 1
fi

running="$(compose ps --status running --services)"
for service in mysql mongo; do
  if ! grep -qx "$service" <<<"$running"; then
    echo "Le service $service ne tourne pas : sauvegarde annulée." >&2
    exit 1
  fi
done

umask 077
stamp="$(date +%Y%m%d-%H%M%S)"
dest="$BACKUP_DIR/$stamp"
mkdir -p "$dest"
trap 'echo "Échec : la sauvegarde incomplète est supprimée ($dest)." >&2; rm -rf -- "$dest"' ERR

echo "MySQL..."
# MYSQL_PWD évite d'écrire le mot de passe dans la ligne de commande.
# shellcheck disable=SC2016  # voulu : ces variables sont lues par le shell du conteneur, pas par celui-ci
compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump --single-transaction --routines --triggers --no-tablespaces --default-character-set=utf8mb4 -u"$MYSQL_USER" "$MYSQL_DATABASE"' \
  | gzip -9 > "$dest/mysql.sql.gz"

echo "MongoDB..."
compose exec -T mongo mongodump --quiet --db=bendo --archive --gzip > "$dest/mongo.archive.gz"

if [ "$SKIP_FILES" != "1" ]; then
  echo "Fichiers téléversés..."
  found=0
  for volume in uploads private-uploads; do
    if docker volume inspect "${PROJECT}_${volume}" > /dev/null 2>&1; then
      found=1
      docker run --rm -v "${PROJECT}_${volume}:/data:ro" alpine:3 tar -czf - -C /data . > "$dest/files-${volume}.tar.gz"
    fi
  done
  if [ "$found" = 0 ]; then
    echo "Aucun volume de fichiers trouvé (normal si personne n'a encore téléversé quoi que ce soit)."
  fi
fi

echo "Vérification..."
for file in "$dest"/*.gz; do
  gzip -t "$file"
done
# La dernière ligne d'un export MySQL complet : sa présence prouve que rien n'a été coupé.
dump_end="$(zcat "$dest/mysql.sql.gz" | tail -n 3)"
if ! grep -q "Dump completed" <<<"$dump_end"; then
  echo "L'export MySQL semble incomplet." >&2
  false
fi
(cd "$dest" && sha256sum ./*.gz > SHA256SUMS)
{
  echo "date=$(date -Is)"
  echo "projet=$PROJECT"
  git rev-parse --short HEAD 2>/dev/null | sed 's/^/version=/' || true
} > "$dest/INFO.txt"

trap - ERR

# Rotation : seuls les dossiers au nom de sauvegarde sont touchés.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20??????-??????' -mtime +"$KEEP_DAYS" -exec rm -rf -- {} +

echo
echo "Sauvegarde terminée : $dest"
du -sh "$dest"/* | sed 's/^/  /'
echo
echo "Rappels :"
echo "  - copier ce dossier hors du serveur (ordinateur personnel, stockage distant) ;"
echo "  - garder DATA_ENCRYPTION_KEY ailleurs que dans la sauvegarde ;"
echo "  - essayer une restauration de temps en temps (deploy/restore.sh)."
