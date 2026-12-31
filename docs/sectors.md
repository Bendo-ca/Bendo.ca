# Secteurs d'affaires, accès et abonnements

Ce document décrit ce qui est réellement construit et testé pour les secteurs autres que le résidentiel d'origine. Il remplace les lignes « Missing » de `FEATURE_MATRIX.md` pour ces secteurs. Il ne certifie pas la conformité légale : voir « Hypothèses » et « Limites ».

## 1. Vue d'ensemble

Bendo est une seule plateforme. Une **organisation** peut ouvrir un ou plusieurs **secteurs**. Chaque secteur dispose de ses propres vocabulaire, champs, statuts, enregistrements, outils de calcul et indicateurs, mais tous s'appuient sur le même moteur (`src/lib/sectors`).

| Secteur | Identifiant | État dans le catalogue | Écrans |
| --- | --- | --- | --- |
| Résidentiel | `residential` | Disponible (écrans et API d'origine, inchangés) | Écrans d'origine |
| Commercial | `commercial` | Disponible | `/dashboard/sectors/commercial` |
| Copropriétés | `condominiums` | Disponible | `/dashboard/sectors/condominiums` |
| Entreposage libre-service | `self_storage` | Disponible | `/dashboard/sectors/self_storage` |
| Industriel | `industrial` | Disponible | `/dashboard/sectors/industrial` |
| Logement étudiant | `student_housing` | Disponible | `/dashboard/sectors/student_housing` |
| Résidences pour aînés | `senior_living` | Disponible (volet administratif seulement) | `/dashboard/sectors/senior_living` |
| Hôtellerie | `hospitality` | **Expérimental** (accès explicite requis) | `/dashboard/sectors/hospitality` |

Le résidentiel d'origine n'a pas été migré : il n'a pas de profil dans le moteur, et ses routes de tableau de bord renvoient 403 `not_member` ou 404. Il ne compte pas dans les places de secteur de l'abonnement. Ses propriétés appartiennent à un propriétaire (`ownerId`/`managerId`), pas à une organisation. **Mise à jour (étape 2, sur la branche `feature/portefeuille-unifie`)** : un profil « Résidentiel » existe désormais dans le moteur, derrière l'interrupteur `RESIDENTIAL_ENGINE_ENABLED` (éteint par défaut) ; le résidentiel est alors inclus d'office dans l'abonnement (il ne prend aucune place de secteur) et chaque propriétaire reçoit une organisation automatique. Éteint, tout ce qui précède reste exact. Voir `docs/portfolio.md` section 3.

### Un seul point d'entrée : « Ajouter une propriété »

Tous les boutons « Ajouter une propriété » mènent à `/dashboard/properties/new`, qui demande d'abord le **type** (les 8 types du site public) :

| Choix | Ce qui se passe | Décidé par |
| --- | --- | --- |
| Résidentiel | Formulaire d'origine (`/dashboard/properties/new/residential`), sans organisation | `src/lib/platform/property-entry.ts` |
| Autre type déjà ouvert (et dans l'abonnement) | Ouvre le secteur sur l'onglet des immeubles avec le formulaire d'ajout ouvert | idem |
| Autre type, aucune organisation | Demande le nom de l'organisation, la crée avec ce secteur (plan Essential), puis comme ci-dessus | idem + `POST /api/workspace` `create` |
| Autre type, organisation avec de la place | Confirmation (« cela utilise une place de secteur »), puis `add-sector` | idem + `add-sector` |
| Autre type, plus de place | Message clair : demander à un administrateur Bendo une place ou le plan Professional | idem |
| Autre type, simple membre | Message : seul un administrateur de l'organisation ouvre un secteur | idem |

L'écran n'est qu'une aide : le serveur revérifie chaque action (rôle `org_admin` pour `add-sector`, limite de l'abonnement, secteur déjà ouvert). `GET /api/workspace` renvoie en plus `organizations` (nom, rôle, plan, secteurs ouverts, secteurs permis à la personne, limite de secteurs).

### Tableau de bord d'accueil

`/dashboard/sectors` montre **une carte par secteur** : le résidentiel d'origine (logements occupés, occupation, loyers en place, en retard, alertes) et chaque secteur d'affaires ouvert. Le tableau de bord d'origine (`/dashboard`) affiche, au-dessus de son contenu, un bandeau « Vos autres secteurs » seulement si la personne a au moins un secteur d'affaires.

La carte résidentielle (`residential` dans `GET /api/sectors/overview`) suit la règle d'isolation de l'ancien tableau de bord : l'administrateur voit tout ; un propriétaire voit les propriétés dont il est propriétaire ou gestionnaire ; sinon la carte est `null`. Les mêmes règles de comptage que l'ancien tableau de bord sont utilisées (logement occupé = statut « occupied »), les montants sont convertis en cents. Au-delà de 5 000 propriétés ou 20 000 factures ouvertes, le résumé est marqué `truncated`.

### Types de propriété résidentielle d'origine

La liste offerte à l'ajout est : appartement, maison, condo, maison de ville, duplex, triplex, quadruplex et plus, immeuble à logements, studio/loft, chambre (réglable dans Paramètres > Propriétés). Les anciens types « commercial », « bureau » et « local commercial » ne sont plus offerts pour de nouvelles propriétés (le commercial passe par le secteur du même nom) ; les propriétés existantes qui les portent restent valides et modifiables.

## 2. Accès effectif (toujours vérifié côté serveur)

Pour chaque requête de secteur, `withSectorAccess` (`src/lib/platform/sector-access-server.ts`) exige, dans l'ordre :

1. une session valide ;
2. un espace de travail choisi et une **adhésion active** à l'organisation (`not_member`, `member_inactive`) ;
3. un **secteur autorisé** pour ce membre (`sector_not_allowed`) et ouvert pour l'organisation ;
4. un **abonnement** qui inclut ce secteur (`sector_not_in_plan`) ;
5. un **droit d'entitlement** au module (le secteur « hospitality » exige l'accès expérimental) ;
6. un **rôle** qui donne le niveau requis sur la zone fonctionnelle (`role_forbidden`) ;
7. la **portée par immeuble** (`assignedPropertyIds`) : un membre limité à certains immeubles ne voit et ne modifie que ceux-ci.

Chaque requête de lecture ou d'écriture ajoute `organizationId` et `sector` au filtre de la base. Les identifiants envoyés par le client ne remplacent jamais ces conditions (les filtres sont combinés avec `$and`).

### Rôles et zones

| Rôle | Actifs | Occupation | Finance | Exploitation | Rapports | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| `org_admin` | écriture | écriture | écriture | écriture | écriture | écriture |
| `executive` | lecture | lecture | lecture | lecture | lecture | — |
| `property_manager` | écriture | écriture | écriture | écriture | lecture | — |
| `accountant` | lecture | lecture | écriture | lecture | lecture | — |
| `leasing_agent` | lecture | écriture | lecture | lecture | lecture | — |
| `maintenance_technician` | lecture | — | — | écriture | — | — |
| `owner_investor` | lecture | lecture | lecture | lecture | lecture | — |
| `viewer` | lecture | lecture | — | lecture | — | — |

Les utilisateurs Bendo de rôle système `admin` ou `manager` sont `org_admin` de leur propre organisation. L'administrateur de la plateforme (`user.isAdmin`) n'est pas membre des organisations des clients : il ne lit pas leurs données de secteur.

Les propriétaires (rôle système `manager`) restent limités par la liste blanche de `src/lib/owner-scope.ts` ; `/api/sectors` y a été ajouté.

## 3. Abonnements

Définis dans `src/lib/platform/plans.ts`. La facturation n'est pas branchée : le plan est un champ de l'organisation que seul l'administrateur de la plateforme change, soit par l'écran **Administration > Abonnements des organisations** (`/dashboard/admin/organizations`, API `GET /api/admin/organizations` et `PATCH /api/admin/organizations/{id}`), soit par l'action `set-plan`. Les deux partagent la même validation (`src/lib/platform/plan-admin.ts`) ; un changement par l'écran est inscrit au journal d'audit. L'écran montre, par organisation, les secteurs ouverts, ceux que le plan rend utilisables et ceux qu'il ferme après une rétrogradation (rien n'est supprimé).

| | Essential | Professional | Enterprise |
| --- | --- | --- | --- |
| Secteurs | 1 + places supplémentaires (`extraSectorSlots`) | Tous | Tous |
| Comptabilité | de base | standard | avancée |
| Automatisation, IA, ESG | non | standard | avancé |
| Consolidation multi-entités, prévisions avancées, API | non | non | avancé |

Si un plan Essential est rétrogradé après coup, seuls les N premiers secteurs activés restent utilisables. Les chiffres consolidés (page `/dashboard/sectors`) ne sont calculés que pour le plan Enterprise et seulement à l'intérieur d'une même organisation.

Les prix des abonnements et le contenu commercial des plans sont des **propositions** non confirmées.

## 4. Modèle de données

Six collections MongoDB communes à tous les secteurs, toujours filtrées par `organizationId` + `sector` :

- `SectorProperty` — immeuble (attributs propres au secteur dans `attributes`) ;
- `SectorSpace` — local, case, chambre, lit, unité, quai… (type, capacité, tarif, statut) ;
- `SectorParty` — locataire, résident, client, copropriétaire, entrepreneur… ;
- `SectorAgreement` — bail, hébergement, réservation, propriété… (dates, loyer, statut, conditions) ;
- `SectorCharge` — frais, ajustement, remboursement (cents entiers, paiements partiels) ;
- `SectorRecord` — enregistrements propres au secteur (inspections, votes, quais, audit de nuit, etc.).

Les montants sont toujours en cents entiers. Les champs inconnus envoyés par un client ne sont pas stockés ; un champ mis à `null` dans `attributes` est retiré.

`Organization` reçoit `plan` et `extraSectorSlots` ; `OrganizationMember` reçoit `assignedPropertyIds`. Aucune migration destructive n'est nécessaire (champs optionnels avec valeur par défaut).

## 5. API

Toutes les routes sont sous `/api/sectors` et exigent une session.

| Route | Rôle |
| --- | --- |
| `GET/POST /api/sectors/{secteur}/{entité}` | Liste paginée (page, limit ≤ 200, recherche, filtres) et création. Entités : `properties`, `spaces`, `parties`, `agreements`, `charges`, `records`. |
| `GET/PUT/PATCH/DELETE /api/sectors/{secteur}/{entité}/{id}` | Lecture, modification, retrait. Les immeubles et occupants s'archivent, les frais s'annulent, les ententes ne se suppriment pas (405), un local utilisé ne se supprime pas (409 `space_in_use`). |
| `GET /api/sectors/{secteur}/dashboard` | Indicateurs, occupation, créances, alertes. |
| `POST /api/sectors/{secteur}/actions/{action}` | Outils de calcul (section 6). |
| `GET /api/sectors/overview` | `{ residential, sectors, consolidated }` : carte du résidentiel d'origine, résumé de chaque secteur de l'utilisateur, consolidation Enterprise. |
| `GET /api/admin/organizations`, `PATCH /api/admin/organizations/{id}` | Abonnements (administrateur de la plateforme seulement : 403 sinon). |
| `POST /api/workspace` | `create`, `select`, `add-sector`, `set-plan` (admin plateforme), `list-members`, `add-member`, `remove-member`. |

Codes d'erreur stables (champ `error`) : `not_member`, `member_inactive`, `sector_not_allowed`, `sector_not_in_plan`, `role_forbidden`, `space_conflict`, `agreement_closed`, `refund_required`, `dock_conflict`, `already_voted`, `voting_closed`, `invalid_properties`, `user_not_eligible`, `already_enabled`, `self`, `last_admin`.

## 6. Ce que couvre chaque secteur

Tout ce qui est listé ci-dessous est couvert par `scripts/e2e-sectors.mjs` (parcours HTTP complet) et par les tests unitaires de calcul (`src/lib/tests/sector-*-algorithms.test.ts`).

### Commercial
- Types de locaux : bureau, commerce de détail, restaurant, clinique, polyvalent, kiosque, stationnement, rangement. Baux (bail, renouvellement, sous-location) avec date de fin obligatoire et refus des chevauchements.
- Enregistrements : dépenses d'exploitation, déclarations de ventes, assurance du locataire, projets d'immobilisation, bons de travail, inspections, documents.
- Outils : génération mensuelle des loyers (idempotente, proratisée), **rapprochement des charges communes (CAM)** par locataire avec comptabilisation optionnelle, **évaluation** par taux de capitalisation.

### Copropriété
- Unités, casiers, stationnements ; copropriétaires avec quote-part ; budget annuel, fonds de prévoyance, assemblées, propositions, bulletins de vote, infractions, réservations d'aires communes, carnet d'entretien.
- Outils : **répartition mensuelle des frais communs** selon les quotes-parts (total vérifié à 100 %), **cotisation spéciale** répartie, **projection du fonds de prévoyance**, **dépouillement des votes** (quorum et seuil configurables ; résultat `carried`, `defeated` ou `no_quorum`). Un seul bulletin par unité et par proposition.

### Entreposage libre-service
- Cases par taille, clients, ententes mensuelles sans terme, réservations, promotions, ventes, changements de case.
- Outils : génération mensuelle, **suggestion de tarification** selon l'occupation, **gestion des retards** par étapes (rappel, frais, suspension d'accès, brouillon d'avis de privilège) avec rétablissement de l'accès au paiement.

### Industriel
- Entrepôts, cours, portes de quai, équipements, relevés de compteur, matières dangereuses, dossiers environnementaux, accès d'entrepreneurs, contrats de service, inspections.
- Outils : génération mensuelle ; réservations de quai sans chevauchement (409 `dock_conflict`).

### Résidences étudiantes
- Baux par lit, semestriels, annuels, d'été ou de groupe ; demandes d'admission, mobilier, évaluation des dommages, créneaux d'emménagement.
- Outils : génération mensuelle, **suggestion de colocataires**, **attribution de créneaux d'emménagement**. La capacité en lits est l'unité facturable.

### Résidences pour aînés (volet administratif)
- Chambres, résidents, proches, contacts d'urgence, représentants autorisés ; liste d'attente, rapports d'incident (administratifs), activités, transport, entretien ménager, quarts de travail.
- Outils : génération mensuelle.
- **Aucune donnée clinique** n'est collectée ni modélisée.

### Hôtellerie (expérimental)
- Chambres, clients, réservations, groupes ; tâches d'entretien ménager, événements, messages, audit de nuit.
- Outils : **disponibilité**, **arrivée**, **départ** (crée la tâche de ménage), **audit de nuit** (chambre et taxe, idempotent), **annulation** avec frais selon les attributs de l'établissement.
- Reste étiqueté « expérimental » dans le catalogue tant qu'il n'est pas validé par un exploitant réel.

## 7. Hypothèses à confirmer

- Un semestre vaut 4 mois pour les calculs de loyers étudiants.
- Les augmentations de loyer composées utilisent un taux annuel composé.
- Les paliers de tarification et les étapes de retard par défaut sont des **propositions** configurables.
- La taxe d'hébergement est un taux **configurable** : aucun taux légal n'est supposé.
- Les seuils de quorum et de majorité des copropriétaires sont **configurables** : les règles du Code civil du Québec et de la déclaration de copropriété ne sont pas encodées.
- L'avis de privilège de l'entreposage est un **brouillon** qui exige une validation humaine.

## 8. Limites connues

- Pas d'intégrations externes (PMS, canaux de réservation, contrôle d'accès, paiements réels). Le paiement reste simulé.
- Les pages « Mes propriétés » (`/dashboard/portfolio/*`, voir `docs/portfolio.md`) réunissent en lecture le résidentiel d'origine et les secteurs ; elles ne remplacent pas encore les écrans d'origine.
- Les écrans résidentiels d'origine ne passent pas par ce moteur : ils gardent leurs propres tables, leurs types de propriété et leur tableau de bord. Les cartes les réunissent à l'affichage ; les données ne sont pas fusionnées.
- Le tableau de bord d'origine utilise l'opérateur d'agrégation `$cond`, que la base de test locale (FerretDB) ne supporte pas ; l'affichage du bandeau a été vérifié avec une réponse simulée localement, et la CI (vrai MongoDB) exécute la vraie requête.
- Les fonctions d'IA ne sont pas démarrées.
- L'avis juridique sur les pages légales, les baux et les calculs réglementés reste à obtenir.
- Plus de 150 outils sont décrits dans le document d'architecture reçu ; ce sont les flux principaux et les calculs listés ci-dessus qui sont livrés et testés, non l'ensemble.
- La base de test locale (FerretDB) ne supporte pas tous les opérateurs d'agrégation : les indicateurs sont calculés en JavaScript à partir des documents chargés (limite de 20 000 documents par type, signalée par `truncated`).

## 9. Tests

- **Compte de test à l'abonnement maximal** (installation locale seulement) : `docker compose --env-file .env.production run --rm migrate npm run test-account:create`. L'outil (`src/scripts/create-test-account.ts`) demande un courriel et un mot de passe (tapé sans affichage, jamais enregistré ni affiché), crée un propriétaire actif et l'organisation « Entreprise de test » (plan Entreprise, les 8 secteurs ouverts, lui-même administrateur de l'organisation). Il refuse de s'exécuter si l'adresse de l'application n'est pas `localhost` (aucune option de contournement), si le courriel existe déjà ou sans terminal interactif. Si la création échoue en cours de route, rien n'est laissé à moitié créé.

- **Données d'exemple** (installation locale seulement) : `npm run demo:sectors -- --email=<courriel> --confirm-demo` remplit les secteurs ouverts d'un compte existant (voir `docs/portfolio.md`, section 3 septies).
- Unitaires : `npm run test:domain-algorithms` (plans, accès, calculs communs et par secteur, tableau de bord, adhésions).
- Parcours : `node scripts/e2e-sectors.mjs` (comptes, plans, isolation entre organisations, rôles, portée par immeuble, scénarios de chaque secteur, consolidation, écran des abonnements, limites de plan, carte résidentielle). `scripts/e2e-journey.mjs` vérifie aussi que la carte résidentielle d'un propriétaire concorde avec son tableau de bord et ne montre rien d'un tiers.
