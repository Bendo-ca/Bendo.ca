#!/usr/bin/env bash
# Crée .env.production avec des secrets aléatoires neufs. Rien n'est affiché à l'écran.
#
#   ./deploy/make-env.sh test.exemple.ca vous@exemple.ca
#
# 1er argument : l'adresse du site, sans https:// (ex. test.bendo.ca)
# 2e argument  : un courriel qui reçoit les avis de Let's Encrypt (expiration du certificat)
#
# Refuse d'écraser un fichier existant : le perdre ferait perdre l'accès aux données chiffrées.
set -euo pipefail

cd "$(dirname "$0")/.."

site="${1:-}"
email="${2:-}"

if [ -z "$site" ] || [ -z "$email" ]; then
  echo "Usage : $0 <adresse-du-site> <courriel>   (ex. $0 test.exemple.ca vous@exemple.ca)" >&2
  exit 2
fi
if ! [[ "$site" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]]; then
  echo "L'adresse doit ressembler à test.exemple.ca (sans https://, sans barre oblique)." >&2
  exit 2
fi
if ! [[ "$email" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; then
  echo "Le courriel ne semble pas valide." >&2
  exit 2
fi
if [ -e .env.production ]; then
  echo ".env.production existe déjà : rien n'a été modifié." >&2
  exit 1
fi

umask 077
secret() { openssl rand -hex 32; }

cat > .env.production <<EOF
# Créé par deploy/make-env.sh le $(date +%Y-%m-%d). Contient des secrets :
# ne jamais le copier dans un courriel, un chat ou le dépôt de code.

SITE_ADDRESS=$site
ACME_EMAIL=$email

BETTER_AUTH_URL=https://$site
APP_URL=https://$site
NEXT_PUBLIC_APP_URL=https://$site

BETTER_AUTH_SECRET=$(secret)
DATA_ENCRYPTION_KEY=$(secret)
SETUP_SECRET=$(secret)
MYSQL_PASSWORD=$(secret)
CRON_SECRET=$(secret)

# Paiements simulés : un locataire peut marquer une facture comme payée.
# Réservé à un serveur de test, jamais avec de vrais locataires.
PAYMENT_PROVIDER=simulated

# Courriels : remplir avec les informations SMTP du service choisi
# (ex. Brevo : smtp-relay.brevo.com, port 587). Tant que c'est vide, aucun courriel ne part.
ENABLE_EMAIL_NOTIFICATIONS=true
EMAIL_SERVER_HOST=
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=
EMAIL_SERVER_PASSWORD=
EMAIL_FROM=Bendo <noreply@$site>
EOF

echo ".env.production créé (lisible par vous seul)."
echo
echo "À FAIRE MAINTENANT : copier ces deux valeurs dans votre gestionnaire de mots de passe."
echo "Les perdre, c'est perdre l'accès aux données chiffrées et aux sauvegardes."
echo "  grep -E '^(DATA_ENCRYPTION_KEY|MYSQL_PASSWORD)=' .env.production"
echo
echo "Ensuite, remplir les lignes EMAIL_SERVER_* avec le service de courriels."
