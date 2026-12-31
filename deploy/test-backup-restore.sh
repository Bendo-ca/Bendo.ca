#!/usr/bin/env bash
# Test de bout en bout des sauvegardes : écrire des données, sauvegarder, tout effacer,
# restaurer, puis comparer. Vérifie aussi qu'une sauvegarde abîmée est refusée.
#
# Utilise de VRAIES bases (MySQL 8.4 et MongoDB 7 via docker compose). Réservé aux postes
# jetables (intégration continue) : il refuse de tourner si .env.production existe.
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -e .env.production ]; then
  echo "Refus : .env.production existe, ce test est réservé à un poste jetable." >&2
  exit 1
fi

work="$(mktemp -d)"
printf 'MYSQL_PASSWORD=%s\nCRON_SECRET=%s\n' "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" > .env.production

compose() { docker compose --env-file .env.production -f docker-compose.yml "$@"; }

cleanup() {
  compose down -v > /dev/null 2>&1 || true
  docker volume rm -f bendo_uploads bendo_private-uploads > /dev/null 2>&1 || true
  rm -rf "$work" .env.production
}
trap cleanup EXIT

fail() { echo "ÉCHEC : $*" >&2; exit 1; }

# shellcheck disable=SC2016  # voulu : ces variables sont lues par le shell du conteneur, pas par celui-ci
sql() { compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --default-character-set=utf8mb4 -N -B -u"$MYSQL_USER" "$MYSQL_DATABASE"'; }
mongo_eval() { compose exec -T mongo mongosh --quiet bendo --eval "$1"; }

echo "== Démarrage des bases"
compose up -d --wait --wait-timeout 240 mysql mongo

echo "== Données de départ"
sql <<'SQL'
CREATE TABLE backup_probe (id INT PRIMARY KEY, label VARCHAR(80) CHARACTER SET utf8mb4);
INSERT INTO backup_probe VALUES (1,'Québec'),(2,'Locataire à Montréal'),(3,'été');
SQL
mongo_eval 'db.backup_probe.createIndex({label:1},{unique:true}); db.backup_probe.insertMany([{_id:1,label:"Québec"},{_id:2,label:"Propriétaire é"}])' > /dev/null
for volume in bendo_uploads bendo_private-uploads; do
  docker run --rm -v "$volume:/data" alpine:3 sh -c "echo contenu-$volume > /data/fichier.txt"
done

expected_sql='Québec|Locataire à Montréal|été'
expected_mongo='Québec|Propriétaire é'

echo "== Sauvegarde"
BACKUP_DIR="$work/backups" ./deploy/backup.sh
backup="$(find "$work/backups" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
[ -n "$backup" ] || fail "aucune sauvegarde produite"
for expected in mysql.sql.gz mongo.archive.gz files-uploads.tar.gz files-private-uploads.tar.gz SHA256SUMS; do
  [ -s "$backup/$expected" ] || fail "fichier manquant ou vide : $expected"
done

echo "== Effacement de tout"
echo 'DROP TABLE backup_probe;' | sql
mongo_eval 'db.dropDatabase()' > /dev/null
for volume in bendo_uploads bendo_private-uploads; do
  docker run --rm -v "$volume:/data" alpine:3 sh -c 'rm -rf /data/*'
done
if echo 'SELECT COUNT(*) FROM backup_probe;' | sql > /dev/null 2>&1; then
  fail "la table MySQL existe encore après l'effacement"
fi

echo "== Une sauvegarde abîmée doit être refusée"
cp -R "$backup" "$work/abimee"
printf 'x' >> "$work/abimee/mysql.sql.gz"
if RESTORE_START_SERVICES=0 ./deploy/restore.sh "$work/abimee" --yes > "$work/abimee.log" 2>&1; then
  fail "une sauvegarde abîmée a été acceptée"
fi

echo "== Restauration"
RESTORE_START_SERVICES=0 ./deploy/restore.sh "$backup" --yes

echo "== Comparaison"
got_sql="$(echo "SELECT GROUP_CONCAT(label ORDER BY id SEPARATOR '|') FROM backup_probe;" | sql)"
[ "$got_sql" = "$expected_sql" ] || fail "MySQL : attendu « $expected_sql », obtenu « $got_sql »"

mongo_eval 'if (!db.backup_probe.getIndexes().some(i => i.name === "label_1" && i.unique)) throw Error("missing unique index")' > /dev/null
got_mongo="$(mongo_eval 'db.backup_probe.find().sort({_id:1}).toArray().map(d => d.label).join("|")')"
[ "$got_mongo" = "$expected_mongo" ] || fail "MongoDB : attendu « $expected_mongo », obtenu « $got_mongo »"

for volume in bendo_uploads bendo_private-uploads; do
  got_file="$(docker run --rm -v "$volume:/data:ro" alpine:3 cat /data/fichier.txt)"
  [ "$got_file" = "contenu-$volume" ] || fail "fichier $volume : obtenu « $got_file »"
done

echo "OK : sauvegarde, effacement et restauration donnent exactement les mêmes données."
