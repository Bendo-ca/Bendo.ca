# Portefeuille unifié et plan de fusion du résidentiel

Ce document décrit les **étapes 1 et 2** de la fusion du résidentiel d'origine dans le moteur des secteurs, et le plan des étapes suivantes. Il explique ce qui est construit, comment l'accès est protégé, et ce qui reste à faire. Ce qui est dit « prévu » est un plan, pas une fonction livrée.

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

## 3. Étape 2 : fondations du moteur résidentiel (sur la branche, interrupteur éteint par défaut)

Décisions prises par la personne responsable du produit : (1) le résidentiel **ne compte pas** dans la limite de secteurs de l'abonnement ; (2) les locataires **gardent leur compte de connexion** ; (3) chaque propriétaire reçoit **automatiquement une organisation** (le « dossier entreprise » qui regroupe toutes ses propriétés, ses membres, son abonnement et ses secteurs).

Ce qui est construit, **sans rien changer tant que l'interrupteur est éteint** :

| Élément | Où | Détail |
| --- | --- | --- |
| Interrupteur `RESIDENTIAL_ENGINE_ENABLED` | `src/lib/platform/residential-engine.ts` | Éteint par défaut. Lu à chaque requête, côté serveur seulement (même principe que `MARKETPLACE_ENABLED`). Éteint : aucun espace « Résidentiel », aucune organisation automatique, les routes du moteur répondent comme avant. |
| Profil « Résidentiel » | `src/lib/sectors/profiles/residential.ts` | Vocabulaire (propriété, logement, locataire, bail), types de logements québécois (studio, 1 ½ à 6 ½ et plus, chambre, maison), statuts de bail avec **les mêmes identifiants que le résidentiel d'origine** (copie sans traduction), types de frais, action « Générer les loyers du mois » (un loyer par bail actif, au prorata). |
| Résidentiel hors limite de plan | `src/lib/platform/plans.ts` | `countedSectors`, `isIncludedSector` : seuls les autres secteurs prennent une place. Abonnement de base : résidentiel + 1 secteur ; chaque place achetée en ajoute un. Après une rétrogradation, le résidentiel reste ouvert. Les écrans qui affichaient « N sur M secteurs » comptent maintenant sans le résidentiel. |
| Organisation automatique | `owner-organization.ts` (décisions pures, testées) et `owner-organization-server.ts` | Pour un propriétaire actif (jamais l'administrateur Bendo ni un locataire) : s'il administre déjà une organisation, le résidentiel s'y **ajoute** ; sinon une organisation « Portefeuille de <nom> » est créée (abonnement de base). L'identifiant est calculé à partir du compte : deux requêtes simultanées donnent **la même** organisation, jamais deux. Déclenchée à l'ouverture de l'espace de travail et à l'ouverture directe du résidentiel. Elle n'ajoute que : aucune donnée existante n'est modifiée ni supprimée. |
| Espace par défaut | `workspace-server.ts` | Le résidentiel passe après les autres espaces : il ne devient jamais l'espace choisi par défaut d'un propriétaire qui a aussi un autre secteur. |
| Vue d'ensemble | `api/sectors/overview` | Une seule carte résidentielle (celle des écrans d'origine) reste montrée, même interrupteur allumé, tant que les données ne sont pas copiées. |

### Ce qui n'a PAS été fait, et pourquoi

- **La création d'une propriété résidentielle passe toujours par le formulaire d'origine.** Le plan de départ disait « la création passe par le moteur » ; ce n'est pas fait à l'étape 2. Tant que les baux, factures, paiements, portail locataire et demandes existent seulement dans les modèles d'origine, une propriété créée dans le moteur n'y serait pas visible : le locataire ne verrait ni son bail ni sa facture. Le basculement de la création se fera à l'étape 3 ou 4, après la copie.
- **Aucune donnée n'est copiée ni migrée.** Une propriété créée dans le moteur (interrupteur allumé, pour essai) n'a pas de lien avec les propriétés d'origine : si les deux existaient, le portefeuille les afficherait séparément. Le rattachement (champ d'identifiant d'origine) et le dédoublonnage se feront avec la copie (étape 3).
- **Frais et règles encadrés par la loi** (dépôt, frais de retard, frais de demande, augmentation de loyer) : volontairement absents du profil. Le code d'origine les interdit déjà quand `NEXT_PUBLIC_LEGAL_JURISDICTION=quebec` (valeur par défaut) ; cette règle n'a pas été revérifiée ici. Leur offre dans le moteur demande une **révision juridique** avant d'être ajoutée.
- **Locataires** : aucun compte n'est touché. Le rattachement d'un compte à une fiche « occupant » du moteur se fera avec la copie.

### Comment l'essayer

Sur un serveur de test seulement : mettre `RESIDENTIAL_ENGINE_ENABLED=true` dans le fichier d'environnement, relancer l'application, ouvrir le tableau de bord (l'organisation du propriétaire est créée), puis aller à `/dashboard/sectors/residential`. Pour revenir à l'état d'origine : remettre `false` et relancer. Les organisations déjà créées restent en base, inactives (aucun écran ni aucune route ne les utilise tant que l'interrupteur est éteint).

## 4. Plan des étapes suivantes (étapes 3 à 7 proposées, non commencées)

Principes : une branche, des étapes que l'on peut fusionner une à une, `master` ne casse jamais, les 400+ tests et le parcours complet restent verts à chaque étape.

| Étape | Contenu | Données touchées |
| --- | --- | --- |
| 2 | **Faite sur la branche** : profil « résidentiel », interrupteur éteint, résidentiel hors limite de plan, organisation automatique (voir section 3) | Aucune donnée existante touchée |
| 3 | Script de copie des propriétés, logements, locataires et baux d'origine vers le moteur : **essai à blanc** (rapport sans écrire), puis copie réelle | Copie, jamais suppression |
| 4 | Factures, paiements et paiement simulé du locataire sur le moteur ; portail locataire | Copie |
| 5 | Entretien, inspections, documents, calendrier, messages rattachés aux espaces du moteur | Copie |
| 6 | Candidatures et site public (vitrine éteinte par défaut), finances, comptabilité, rapports | Copie |
| 7 | Retrait des anciens écrans et des anciennes routes, une fois le remplaçant testé | Suppression seulement après accord explicite |

Règles pour toute étape qui touche aux données : sauvegarde testée avant, essai à blanc avec rapport, accord explicite de la personne responsable, jamais de suppression dans la même étape que la copie, retour arrière documenté.

Décisions déjà prises : le résidentiel ne consomme pas de place de secteur ; les locataires gardent leur compte ; chaque propriétaire reçoit une organisation automatique (rôle d'administrateur d'organisation). Reste à décider pour l'étape 3 : comment un compte locataire se rattache à une fiche « occupant » (lien par courriel, validation du propriétaire), et quand la création des nouvelles propriétés bascule vers le moteur.

## 5. Tests

- Unitaires : `portfolio-algorithms.test.ts` (adaptateurs, statuts, cents, recherche, tri, pagination, paramètres hostiles).
- Étape 2, unitaires : `residential-engine-algorithms.test.ts` (interrupteur, profil, organisation automatique), `plans-algorithms.test.ts` (résidentiel hors limite), `sector-access-algorithms.test.ts`, `workspace-plan-algorithms.test.ts`, `plan-admin-algorithms.test.ts`.
- Étape 2, parcours complets : `scripts/e2e-residential-engine.mjs` (serveur avec l'interrupteur **allumé**, troisième serveur de la CI : organisation automatique sans doublon même en requêtes simultanées, propriétaire existant, ni administrateur ni locataire, résidentiel hors limite de plan, parcours complet du moteur, étanchéité, portefeuille) et `scripts/e2e-sectors.mjs` section 13 (interrupteur **éteint** : rien ne change).
- Parcours complets : `scripts/e2e-sectors.mjs` section 12 (isolation entre organisations, limites d'abonnement, concordance avec les écrans des secteurs, résidentiel de l'administrateur) et `scripts/e2e-journey.mjs` (isolation entre propriétaires, locataire sans accès, bail et facture visibles).
