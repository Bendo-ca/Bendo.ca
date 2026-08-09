# 🚀 PLAN DE SPRINTS & TICKETS BACKLOG — BENDO.CA (GO-LIVE FIN DU MOIS)

---

## 📅 SPRINT 1 : Coeur Métier, Seeding & Portails Utilisateurs (Semaine 1)
**Objectif du Sprint** : Avoir une application 100% fonctionnelle en local sur MySQL XAMPP avec des portails dédiés pour le propriétaire, le locataire et le technicien.

| Ticket ID | Titre du Ticket | Assigné | Story Points | Branche | Critères d'Acceptation (Definition of Done) |
|---|---|---|---|---|---|
| **PROJ-101** | Seeding & Jeu de Données de Démonstration | **SIF** | 3 pts | `sif` | Exécuter le script de seed. 5 immeubles, 20 logements, 15 locataires et 30 factures visibles dans MySQL Workbench et l'interface. |
| **PROJ-102** | Portail Gestionnaire : Dashboard Synthétique | **SIF** | 5 pts | `sif` | Afficher le taux d'occupation, les revenus du mois en cours et la liste des factures impayées/en retard. |
| **PROJ-103** | Gestion des Immeubles & Unités (CRUD) | **SIF** | 5 pts | `sif` | Permettre au propriétaire d'ajouter/modifier un immeuble et d'ajouter/modifier des unités (loyer, chambres). |
| **PROJ-104** | Portail Locataire : Vue Bail & Reçus | **KARIM** | 5 pts | `karim` | Le locataire connecté voit son logement actuel, le montant du loyer dû et son historique de factures. |
| **PROJ-105** | Portail Technicien & Feed d'Interventions | **KARIM** | 5 pts | `karim` | Le technicien voit la liste des tickets triés par urgence (`URGENT`, `HIGH`, `MEDIUM`, `LOW`) avec bouton pour changer le statut. |

---

## 📅 SPRINT 2 : Paiements Stripe, Webhooks & Automated Billing (Semaine 2)
**Objectif du Sprint** : Encaisser des paiements réels, valider les transactions via Webhook Stripe et envoyer des courriels automatiques.

| Ticket ID | Titre du Ticket | Assigné | Story Points | Branche | Critères d'Acceptation (Definition of Done) |
|---|---|---|---|---|---|
| **PROJ-201** | Moteur Cron de Facturation Mensuelle | **SIF** | 5 pts | `sif` | Déclenchement automatique le 1er du mois pour générer les factures (`Invoice`) à partir des baux actifs (`Lease`). |
| **PROJ-202** | Calculateur Automatique des Pénalités de Retard | **SIF** | 3 pts | `sif` | Appliquer une pénalité fixe/pourcentage sur les factures dépassées de plus de 5 jours. |
| **PROJ-203** | Intégration Stripe Checkout & PaymentIntent | **KARIM** | 8 pts | `karim` | Formulaire de paiement carte de crédit sur le portail locataire avec génération du PaymentIntent Stripe. |
| **PROJ-204** | Handler de Webhook Stripe (`/api/webhooks/stripe`) | **KARIM** | 5 pts | `karim` | Sur événement `payment_intent.succeeded`, passer la facture à `PAID` et insérer une ligne dans la table `payments`. |
| **PROJ-205** | Générateur PDF de Quittances & Reçus | **SIF** | 3 pts | `sif` | Permettre au locataire de télécharger son reçu PDF dès que la facture est marquée `PAID`. |
| **PROJ-206** | Service de Notifications Email (Resend / SMTP) | **KARIM** | 3 pts | `karim` | Envoi d'un courriel d'avis d'échéance à J-5 et confirmation de paiement avec quittance PDF jointe. |

---

## 📅 SPRINT 3 : Cloud Database, Security, CI/CD & Launch (Semaine 3)
**Objectif du Sprint** : Migrer la base vers le Cloud, configurer le pipeline Vercel/GitHub Actions et faire la recette finale.

| Ticket ID | Titre du Ticket | Assigné | Story Points | Branche | Critères d'Acceptation (Definition of Done) |
|---|---|---|---|---|---|
| **PROJ-301** | Provisionnement MySQL Cloud (Aiven / PlanetScale) | **SIF** | 3 pts | `master` | Instance MySQL Cloud créée. Connexion validée et migration du schéma exécutée via `npx prisma migrate deploy`. |
| **PROJ-302** | Configuration Déploiement Vercel (Production) | **SIF** | 3 pts | `master` | Connexion du dépôt GitHub à Vercel. Variables d'environnement de prod injectées. Build réussi. |
| **PROJ-303** | Audit de Sécurité OWASP & Rate Limiting | **KARIM** | 3 pts | `karim` | Validation des cookies HTTP-Only, vérification de la protection CSRF et blocage après 5 tentatives de login. |
| **PROJ-304** | Session de Recette E2E (QA & End-to-End) | **SIF & KARIM** | 5 pts | `master` | Test complet : Connexion locataire -> Paiement Stripe -> Reçu PDF -> Notification Email -> Maj Dashboard Propriétaire. |

---

## 🛠️ ROUTINE DE DÉVELOPPEMENT & REGLES GIT

1. **Prise d'un Ticket** :
   * Sif travaille exclusivement sur la branche `sif`.
   * Karim travaille exclusivement sur la branche `karim`.
2. **Synchronisation du Schéma MySQL** :
   * Si l'un de vous modifie `prisma/schema.prisma`, il fait `git push origin <sa-branche>` et informe l'autre.
   * L'autre fait `git pull origin master` (ou merge) et lance `npx prisma db push`.
3. **Livraison de Sprint** :
   * En fin de sprint, merge des branches `sif` et `karim` sur `master` après validation de `npx tsc --noEmit`.
