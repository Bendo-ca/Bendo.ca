#!/usr/bin/env bash
# Prépare un serveur Ubuntu neuf : Docker, pare-feu, protection contre les tentatives
# de connexion répétées, mises à jour de sécurité automatiques, mémoire d'appoint.
#
#   sudo bash deploy/bootstrap-server.sh
#
# Ne touche pas à la configuration SSH : elle reste celle du fournisseur.
# Sans danger si relancé.
set -euo pipefail

if [ "$(id -u)" != 0 ]; then
  echo "À lancer avec sudo : sudo bash $0" >&2
  exit 1
fi

# shellcheck disable=SC1091
. /etc/os-release
if [ "${ID:-}" != "ubuntu" ]; then
  echo "Ce script est prévu pour Ubuntu (24.04 recommandé), pas pour ${ID:-ce système}." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "== Paquets de base"
apt-get update -y
apt-get install -y ca-certificates curl git ufw fail2ban unattended-upgrades

echo "== Docker"
if ! command -v docker > /dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME:-$VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ]; then
  usermod -aG docker "$SUDO_USER"
fi

echo "== Mémoire d'appoint"
# La compilation de l'app demande plus de mémoire que l'app en marche.
mem_mb="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ -z "$(swapon --show --noheadings)" ] && [ "$mem_mb" -lt 6000 ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Swap de 2 Go ajouté (mémoire : ${mem_mb} Mo)."
else
  echo "Rien à faire (mémoire : ${mem_mb} Mo)."
fi

echo "== Pare-feu"
# Docker contourne ufw pour les ports qu'il publie ; docker-compose.server.yml ne publie
# que 80 et 443 (les bases de données ne sont jamais exposées).
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "== Protection contre les connexions répétées et mises à jour de sécurité"
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Dossier des sauvegardes"
install -d -m 700 /var/backups/bendo

echo
echo "Serveur prêt. Fermer la session SSH et la rouvrir pour que le droit d'utiliser Docker s'applique,"
echo "puis suivre la suite dans docs/server-deployment.md."
