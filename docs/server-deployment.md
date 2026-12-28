# Mettre Bendo.ca sur un serveur

Ce guide mène d'un serveur vide à l'app en ligne en HTTPS, avec sauvegardes. Tout est conçu pour un
seul serveur (Docker Compose). Les fichiers utilisés :

| Fichier | Rôle |
| --- | --- |
| `docker-compose.yml` | L'app, MySQL, MongoDB, les migrations et les tâches planifiées |
| `docker-compose.server.yml` | Ajoute Caddy : HTTPS automatique et seul point d'entrée (ports 80 et 443) |
| `deploy/bootstrap-server.sh` | Prépare un Ubuntu neuf (Docker, pare-feu, mises à jour de sécurité, mémoire d'appoint) |
| `deploy/make-env.sh` | Crée `.env.production` avec des secrets aléatoires neufs |
| `deploy/create-admin.sh` | Crée le premier administrateur, puis ferme la porte de création |
| `deploy/backup.sh`, `deploy/restore.sh` | Sauvegarde et restauration (MySQL, MongoDB, fichiers) |
| `deploy/update.sh` | Mise à jour : sauvegarde, nouveau code, reconstruction |

## Ce qu'il faut

- Un serveur **Ubuntu 24.04** avec au moins **4 Go de mémoire** (8 Go est plus confortable ; sous 6 Go le
  script ajoute 2 Go d'espace d'échange, car la compilation de l'app est gourmande). Les images utilisées
  existent aussi pour les processeurs ARM, mais cette combinaison n'a pas été essayée.
- Pour un essai sur un ordinateur avec **Docker Desktop** (Windows ou Mac) : la compilation de l'image peut
  utiliser jusqu'à environ 4 Go de mémoire. Dans Docker Desktop, *Settings > Resources*, laisser au moins
  **6 Go** à Docker (sous Windows avec WSL 2 : `memory=6GB` dans `%UserProfile%\.wslconfig`, puis `wsl --shutdown`).
  Un message `JavaScript heap out of memory` ou un code de sortie `137` pendant la compilation signale un
  manque de mémoire.
- Une **adresse** qui pointe vers ce serveur (ligne `A` dans la zone DNS du domaine). Prendre un
  sous-domaine (`test.exemple.ca`) évite de toucher au site existant du domaine principal.
- Un **courriel** qui reçoit les avis de Let's Encrypt.
- Un service de **courriels sortants** (SMTP). Exemple gratuit : Brevo, 300 courriels par jour.

## Étapes

1. **DNS.** Dans la zone DNS du domaine, ajouter une ligne `A` : sous-domaine `test`, cible = l'adresse IPv4
   du serveur. Ajouter une ligne ne modifie aucune des lignes existantes. Vérifier : `nslookup test.exemple.ca`.
2. **Connexion** au serveur en SSH (clé SSH choisie à la commande du serveur, pas de mot de passe).
3. **Préparer le serveur** :
   ```bash
   sudo apt-get update && sudo apt-get install -y git
   git clone https://github.com/Bendo-ca/Bendo.ca.git bendo && cd bendo
   sudo bash deploy/bootstrap-server.sh
   ```
   Fermer la session SSH et la rouvrir (le droit d'utiliser Docker s'applique à la reconnexion).
4. **Créer les secrets** (rien ne s'affiche) :
   ```bash
   cd bendo
   ./deploy/make-env.sh test.exemple.ca vous@exemple.ca
   grep -E '^(DATA_ENCRYPTION_KEY|MYSQL_PASSWORD)=' .env.production
   ```
   Copier les deux valeurs affichées dans un gestionnaire de mots de passe. **Les perdre rend les données
   chiffrées illisibles.**
5. **Démarrer** (la première fois, compter 10 à 20 minutes de compilation) :
   ```bash
   docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.server.yml up -d --build
   ```
   Suivre : `docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.server.yml ps`.
   Quand tout est `healthy`, `https://test.exemple.ca` répond (le certificat prend quelques secondes).
6. **Premier administrateur** : `./deploy/create-admin.sh`. Le mot de passe se tape sur le serveur et n'est pas
   enregistré. Ensuite la création d'administrateur est fermée.
7. **Courriels** : dans l'app (réglages d'administration, courriel) ou en remplissant les lignes `EMAIL_SERVER_*`
   de `.env.production` puis en redémarrant l'app. Brevo : hôte `smtp-relay.brevo.com`, port `587`, identifiant et
   clé SMTP du compte Brevo. L'adresse d'expédition doit être vérifiée chez le service. Pour une bonne
   délivrabilité, vérifier aussi le domaine (lignes DNS SPF et DKIM fournies par le service).
8. **Sauvegardes automatiques** : `crontab -e`, puis ajouter
   ```
   0 3 * * * cd /home/ubuntu/bendo && ./deploy/backup.sh >> /var/log/bendo-backup.log 2>&1
   ```
   (adapter le chemin). Voir la section suivante.

**Ne jamais lancer `npm run db:seed` sur un serveur** : il crée des comptes de démonstration avec des mots de
passe connus.

## Sauvegardes et restauration

`./deploy/backup.sh` crée `/var/backups/bendo/AAAAMMJJ-HHMMSS/` avec :

- `mysql.sql.gz` : la base MySQL (comptes, sessions) ;
- `mongo.archive.gz` : la base MongoDB (propriétés, baux, factures, etc.) ;
- `files-uploads.tar.gz`, `files-private-uploads.tar.gz` : photos publiques et documents privés ;
- `SHA256SUMS` : une somme de contrôle par fichier.

Elle vérifie ses propres fichiers, supprime une sauvegarde incomplète et efface celles de plus de 14 jours
(`KEEP_DAYS`). Elle **ne copie pas** `.env.production` : la clé `DATA_ENCRYPTION_KEY` doit vivre ailleurs,
sinon une sauvegarde volée donnerait aussi la clé.

**Une sauvegarde qui reste sur le serveur ne protège pas contre la perte du serveur.** Copier régulièrement
le dossier ailleurs, par exemple depuis un ordinateur personnel :
`scp -r ubuntu@test.exemple.ca:/var/backups/bendo/AAAAMMJJ-HHMMSS .`

**Restaurer** : `./deploy/restore.sh /var/backups/bendo/AAAAMMJJ-HHMMSS`. L'opération remplace les données
actuelles ; elle demande de taper `RESTAURER`, vérifie les sommes de contrôle avant de toucher à quoi que ce
soit et redémarre l'app à la fin. Sur un serveur neuf : démarrer d'abord les bases
(`docker compose ... up -d mysql mongo`), restaurer, puis démarrer le reste.

**Test automatique** : la CI exécute `deploy/test-backup-restore.sh` à chaque envoi sur de vraies bases
MySQL 8.4 et MongoDB 7 : il écrit des données (accents compris) et des fichiers, sauvegarde, efface tout,
restaure, compare, et vérifie qu'une sauvegarde abîmée est refusée. Essayer aussi une restauration
sur le vrai serveur après la première sauvegarde.

## Mises à jour

`./deploy/update.sh` : sauvegarde, `git pull`, reconstruction et redémarrage, puis attente que l'app réponde.
Les migrations de bases de données s'exécutent toutes seules au démarrage (service `migrate`).
`NEXT_PUBLIC_APP_URL` est figée à la compilation : si l'adresse change, relancer avec `--build`.

## Ce qui est protégé, et ce qui ne l'est pas

Automatique : seuls les ports 22, 80 et 443 sont ouverts ; MySQL et MongoDB ne sont joignables que par les
autres services ; Caddy fournit le HTTPS et remplace tout `X-Forwarded-For` envoyé par un visiteur par
l'adresse réelle (les limites de débit et le journal d'audit s'y fient) ; `fail2ban` bloque les tentatives
de connexion SSH répétées ; les mises à jour de sécurité d'Ubuntu s'installent seules.

À votre charge : les secrets (gestionnaire de mots de passe), les copies de sauvegarde hors du serveur,
les mises à jour de l'app (`deploy/update.sh`), et la surveillance (la route `/api/health` est prête pour
un service de surveillance gratuit comme UptimeRobot).

## Paiements, données et lieu d'hébergement

- Par défaut, `make-env.sh` ne simule aucun paiement : le locataire paie son propriétaire directement et le
  propriétaire enregistre le loyer reçu dans Bendo (le locataire reçoit son reçu). Pour un serveur d'**essai**
  seulement, `./deploy/make-env.sh <adresse> <courriel> --paiements-simules` écrit `PAYMENT_PROVIDER=simulated`,
  qui permet à un locataire de marquer une facture comme payée : jamais avec de vrais locataires.
- La **vitrine publique** (liste d'annonces, candidature en ligne) est éteinte par défaut :
  `make-env.sh` écrit `MARKETPLACE_ENABLED=false`. Pour la rallumer, changer cette ligne en `true` puis
  relancer l'app sans la reconstruire : voir [`docs/marketplace.md`](marketplace.md).
- Loi 25 : héberger les renseignements personnels hors du Québec exige une évaluation des facteurs relatifs à
  la vie privée. Pour de vrais clients, préférer un hébergeur au Québec ou au moins au Canada et garder la trace
  de ce choix. La liste complète de ce qu'il reste à faire avant le lancement est dans
  [`docs/quebec-compliance.md`](quebec-compliance.md).

## Limites connues

Les scripts `bootstrap-server.sh`, `create-admin.sh` et `update.sh` n'ont pas encore été essayés sur un vrai
serveur : seuls l'analyse statique (shellcheck), la validation des fichiers compose et le test
sauvegarde-restauration tournent en CI. Le premier déploiement sert de test ; garder la session SSH ouverte
et lire les messages.
