# Portefeuille unifié et plan de fusion du résidentiel

Ce document décrit l'**étape 1** de la fusion du résidentiel d'origine dans le moteur des secteurs, et le plan des étapes suivantes. Il explique ce qui est construit, comment l'accès est protégé, et ce qui reste à faire. Ce qui est dit « prévu » est un plan, pas une fonction livrée.

## 1. Pourquoi

Bendo a deux systèmes qui ne se parlent pas :

| | Résidentiel d'origine | Moteur des secteurs |
| --- | --- | --- |
| Taille | ≈ 309 routes serveur, 123 écrans, 88 modèles, plus de 260 000 lignes | ≈ 6 000 lignes, 7 secteurs |
| Rattachement des données | Un propriétaire (`ownerId` / `managerId`), aucune organisation | Une organisation, un secteur |
| Montants | Dollars (nombres décimaux) | Cents (entiers) |
| Locataires | Comptes utilisateurs (rôle locataire) | Fiches « occupants » sans compte |

Résultat : une propriété ajoutée dans un secteur n'apparaissait pas dans le menu « Propriétés », et inversement. L'objectif final est un seul système (option 2). L'étape 1 règle d'abord ce que la personne voit.

## 2. Étape 1 : le portefeuille unifié (livrée sur la branche `feature/portefeuille-unifie`)

Quatre pages en lecture seule, accessibles par le groupe « Tous mes secteurs » du menu de gauche :

| Page | Contenu | API |
| --- | --- | --- |
| `/dashboard/portfolio/properties` | Toutes les propriétés, tous secteurs | `GET /api/portfolio/properties` |
| `/dashboard/portfolio/occupants` | Locataires, résidents, étudiants, clients | `GET /api/portfolio/occupants` |
| `/dashboard/portfolio/agreements` | Baux, contrats d'hébergement, locations | `GET /api/portfolio/agreements` |
| `/dashboard/portfolio/charges` | Loyers et frais à recevoir | `GET /api/portfolio/charges` |

Paramètres : `sector`, `q` (recherche sans accents ni casse), `status`, `limit` (max 200), `offset`.

Chaque ligne garde les mots de son secteur : le même « espace » se dit logement, chambre, local, case ou suite selon le profil. Le résidentiel d'origine a son propre vocabulaire (`RESIDENTIAL_TERMS`). Le bouton « Ouvrir » mène à l'écran où la ligne se gère : écran d'origine pour le résidentiel, onglet du secteur sinon. **Rien ne s'écrit à partir de ces pages.** Le menu d'origine est renommé « Résidentiel » : ses outils détaillés (inspections, candidatures, comptabilité, rapports…) restent là jusqu'à leur migration.

### Fichiers

- `src/lib/portfolio/model.ts` : forme commune (propriété, occupant, entente, frais), adaptateurs purs pour les deux sources, recherche, filtre, tri, pagination. Aucun accès à la base ni à React ; testé par `src/lib/tests/portfolio-algorithms.test.ts`.
- `src/lib/portfolio/server.ts` : charge les documents des deux sources en appliquant les règles d'accès (voir plus bas).
- `src/app/api/portfolio/[view]/route.ts` : la route.
- `src/components/portfolio/PortfolioList.tsx` et `src/app/dashboard/portfolio/[view]/page.tsx` : l'affichage.

### Normalisation

| Sujet | Statuts communs | Règle |
| --- | --- | --- |
| Propriété | `active`, `pending`, `archived` | `pending` = résidentiel en attente d'approbation de l'administrateur |
| Occupant | `active`, `former` | Résidentiel : actif s'il a un bail actif. Secteur : fiche active ou archivée |
| Entente | `active`, `pending`, `ended` | Secteur : selon les statuts du profil et les dates. Résidentiel : statut du bail |
| Frais | `open`, `overdue`, `paid`, `void` | En retard = échéance passée et solde non nul |

Les montants du résidentiel (dollars) sont convertis en cents entiers à l'arrivée (`toCents`). Les secteurs sont déjà en cents. Les locataires d'origine sont déduits de leurs baux sur les propriétés visibles : une personne apparaît une seule fois.

### Accès (toujours côté serveur)

- **Résidentiel d'origine** : réservé à l'administrateur et aux propriétaires (rôle `manager`), comme la carte « Résidentiel » du tableau de bord. L'administrateur voit tout. Un propriétaire ne voit que les propriétés dont il est propriétaire ou gestionnaire (`ownerPropertyFilter`), les baux, factures et locataires qui s'y rattachent. Les locataires et les rôles personnalisés n'y voient rien.
- **Secteurs** : chaque secteur est vérifié séparément par `resolveSectorAccess` (appartenance, organisation active, abonnement, module, rôle) et filtré par `baseFilter` du moteur (organisation, secteur, immeubles assignés). Un secteur refusé n'est jamais montré ; il est listé dans `denied` avec la raison, et l'écran l'indique.
- `/api/portfolio` est dans la liste blanche des propriétaires en **lecture seule** (`GET`, `HEAD`). Il n'a pas de route d'écriture.
- Plafond de 2 000 lignes par collection ; au-delà, la réponse porte `truncated: true` et l'écran le dit. Les frais ouverts sont chargés avant les frais réglés pour qu'un retard ne soit pas coupé.

### Limite connue

Si une personne appartient à deux organisations qui ont le même secteur, seul l'espace de travail actif est montré (même comportement que la vue d'ensemble des secteurs).

## 3. Plan des étapes suivantes (proposé, non commencé)

Principes : une branche, des étapes que l'on peut fusionner une à une, `master` ne casse jamais, les 400+ tests et le parcours complet restent verts à chaque étape.

| Étape | Contenu | Données touchées |
| --- | --- | --- |
| 2 | Profil « résidentiel » dans le moteur (vocabulaire, types québécois, statuts de baux, frais) ; la création et la modification d'une propriété résidentielle passent par le moteur | Aucune migration : le moteur sait lire et écrire |
| 3 | Script de copie des propriétés, logements, locataires et baux d'origine vers le moteur : **essai à blanc** (rapport sans écrire), puis copie réelle | Copie, jamais suppression |
| 4 | Factures, paiements et paiement simulé du locataire sur le moteur ; portail locataire | Copie |
| 5 | Entretien, inspections, documents, calendrier, messages rattachés aux espaces du moteur | Copie |
| 6 | Candidatures et site public (vitrine éteinte par défaut), finances, comptabilité, rapports | Copie |
| 7 | Retrait des anciens écrans et des anciennes routes, une fois le remplaçant testé | Suppression seulement après accord explicite |

Règles pour toute étape qui touche aux données : sauvegarde testée avant, essai à blanc avec rapport, accord explicite de la personne responsable, jamais de suppression dans la même étape que la copie, retour arrière documenté.

Décisions à prendre avant l'étape 2 (à confirmer, non tranchées ici) : le résidentiel consommera-t-il une place de secteur de l'abonnement ? Comment les locataires qui ont un compte se rattachent-ils à une fiche « occupant » ? Quel est le rôle d'organisation d'un propriétaire existant sans organisation ?

## 4. Tests

- Unitaires : `portfolio-algorithms.test.ts` (adaptateurs, statuts, cents, recherche, tri, pagination, paramètres hostiles).
- Parcours complets : `scripts/e2e-sectors.mjs` section 12 (isolation entre organisations, limites d'abonnement, concordance avec les écrans des secteurs, résidentiel de l'administrateur) et `scripts/e2e-journey.mjs` (isolation entre propriétaires, locataire sans accès, bail et facture visibles).
