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

Quatre pages en lecture seule, accessibles par le groupe « Mes propriétés » du menu de gauche :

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

## 3 bis. Étape 3 : l'outil de copie du résidentiel d'origine (sur la branche)

Un outil en ligne de commande copie, pour chaque propriétaire, ses propriétés, logements, locataires, baux et factures dans son organisation du moteur. **Il ne supprime ni ne modifie rien dans les données d'origine** : il lit, puis ajoute côté moteur.

```
npm run residential:copy                              # essai à blanc : n'écrit rien, affiche ce qu'il copierait
npm run residential:copy -- --apply --backup-done     # vraie copie (exige d'avoir fait une sauvegarde juste avant)
npm run residential:copy -- --owner=<id du compte>    # un seul propriétaire à la fois
npm run residential:copy -- --report=rapport.json     # rapport en JSON (identifiants seulement, aucun nom ni courriel)
```

Avec Docker : `docker compose --env-file .env.production run --rm migrate npm run residential:copy`.

### Règles de sécurité de l'outil

- **Essai à blanc par défaut.** Sans `--apply`, aucune écriture (pas même l'organisation). Avec `--apply` seul, l'outil refuse : il faut aussi `--backup-done`, écrit exprès pour confirmer qu'une sauvegarde vient d'être faite (`deploy/backup.sh`).
- **Sans doublon, relançable.** Chaque fiche copiée garde la référence de son origine (`legacyRef` : `Property:<id>`, `Property:<id>:unit:<id>`, `User:<id>`, `Lease:<id>` ; pour les factures, `reference` = `legacy:Invoice:<id>`). Une contrainte d'unicité partielle (par organisation) l'impose en base ; relancer ne crée que ce qui manque.
- **Un propriétaire à la fois.** Une erreur sur l'un est notée dans le rapport et n'empêche pas les autres (code de sortie 2).
- **Les champs `legacyRef` et `userId` des fiches du moteur ne sont écrits que par l'outil** (et, plus tard, par l'invitation du portail) : l'API ordinaire ne les accepte pas, car les champs sont validés un par un selon le profil du secteur.

### Correspondances

| Données d'origine | Moteur résidentiel |
| --- | --- |
| Propriétaire (compte « gestionnaire ») | Organisation « Portefeuille de … » (celle qu'il a déjà s'il en administre une), rôle administrateur |
| Propriété | Propriété (type d'immeuble, adresse, année ; le type d'origine est gardé dans `attributes.legacyPropertyType`) |
| Logement (unité) | Espace : type selon les chambres (0 → studio, 1 → 3 ½, 2 → 4 ½, 3 → 5 ½, 4+ → 6 ½ et plus ; chambre → chambre ; maison → maison entière), loyer affiché en cents |
| Locataire (compte) | Occupant « locataire » (archivé si tous ses baux sont terminés) **avec le lien vers son compte de connexion** (`userId`) : le portail du locataire (étape 4) s'y rattache sans nouveau compte |
| Bail | Entente « bail », mêmes statuts (« en attente » → « en attente de signature »), loyer en cents par mois, jour de paiement ; les conditions d'origine (frais de retard, services…) sont conservées dans `terms.legacy` |
| Facture | Frais : catégorie (loyer, stationnement, rangement, services, réparation, ménage, sinon « autre »), montant et montant payé en cents, statut payé / annulé / à recevoir |

Le statut d'un logement se déduit des baux actifs (occupé, réservé, libre) ; « maintenance » et « indisponible » sont repris tels quels.

### Ce que l'outil signale sans le corriger

Le rapport (et le résumé affiché) compte, avec au plus dix identifiants en exemple : propriétaire introuvable, désactivé ou administrateur Bendo (propriétés **non copiées**) ; propriétés de type commercial, bureau ou local (copiées comme résidentielles, à reclasser) ; gestionnaire différent du propriétaire (n'est pas ajouté automatiquement à l'organisation) ; propriété non approuvée pour la vitrine publique (copiée comme active, l'état d'origine est gardé dans `attributes.legacyApprovalStatus` : le moteur n'a pas d'approbation) ; baux sans locataire ou sans logement ; statut de bail inconnu ; deux logements de même numéro ; catégorie de facture sans équivalent ; facture orpheline.

**À faire vérifier par un juriste avant d'allumer l'interrupteur** : les baux avec dépôt de garantie, frais de retard ou dépôt pour animaux sont copiés **fidèlement**, tels quels, et signalés (`deposit_nonzero`, `late_fee_or_pet_deposit_nonzero`). L'outil n'applique ni ne corrige aucune règle légale ; le profil résidentiel du moteur, lui, ne propose ni dépôt ni frais de retard.

### Ce qui change dans le portefeuille

Une fiche copiée **remplace** son original dans « Mes propriétés » : une seule ligne, jamais deux (`hideCopiedLegacy`). Un original n'est masqué que si la personne voit aussi sa copie. L'interrupteur éteint, le moteur résidentiel reste fermé et les écrans d'origine montrent tout comme avant.

Après une copie, l'organisation du propriétaire existe déjà (avec le secteur résidentiel) : elle apparaît dans la liste des organisations de l'administrateur Bendo même si l'interrupteur est éteint.

### Ordre de mise en service proposé (à faire par la personne responsable)

1. Sauvegarde (`deploy/backup.sh`) et essai à blanc ; lecture du rapport (surtout les points juridiques).
2. Copie réelle (`--apply --backup-done`), éventuellement un propriétaire à la fois avec `--owner`.
3. Allumer `RESIDENTIAL_ENGINE_ENABLED=true` sur un serveur de test d'abord ; vérifier « Mes propriétés ».
4. Retour arrière : remettre l'interrupteur à `false` (les écrans d'origine n'ont jamais cessé de fonctionner). Les fiches copiées peuvent rester ; elles sont invisibles et ne coûtent rien.

### Limites connues de l'étape 3

- Les propriétés, baux et factures **créés après** la copie dans les écrans d'origine ne sont copiés qu'à la prochaine exécution de l'outil (qui peut être relancé à tout moment). La création n'est pas encore basculée vers le moteur (étape 7).
- Les paiements, dépôts de garantie, photos et pièces jointes ne sont pas copiés ici ; l'entretien, les inspections et les fiches de documents le sont à l'étape 5 (section 3 quater), les fichiers jamais. Un frais copié reste donc payable seulement par les écrans d'origine.
- Les statuts « payé » des frais copiés viennent de la facture d'origine ; la date de paiement vient de `lastPaymentDate`. Les paiements partiels sont copiés comme montant payé.

## 3 ter. Étape 4 : le portail de l'occupant sur le moteur (sur la branche)

**But.** Un occupant d'un secteur du moteur (résident, étudiant, locataire commercial, client d'un casier…) a son propre accès : il voit ses ententes et ses frais sous les mots de son secteur, et peut les payer **en simulation**. Un seul compte peut être relié à plusieurs fiches (autre secteur, autre entreprise).

### Comment un occupant obtient son accès

1. Le propriétaire ouvre la liste des occupants d'un secteur et clique **« Inviter au portail »** (action `invite-party`, droit d'écriture sur l'occupation, offerte dans tous les secteurs sauf l'hôtellerie, où le client n'est que de passage). La fiche doit avoir un courriel valide.
2. Deux cas, décidés par le serveur selon le courriel :
   - **Aucun compte** : l'occupant reçoit l'invitation habituelle (choix du mot de passe, valable 7 jours). Son compte est créé comme compte de locataire et la fiche lui est rattachée dans la même opération.
   - **Compte existant** (compte de locataire actif) : il reçoit un courriel avec un lien de rattachement (`/dashboard/portal?link=…`, valable 7 jours, à usage unique). Il l'accepte une fois connecté ; le lien ne fonctionne que pour le compte qui porte ce courriel.
3. Refusés : fiche sans courriel (`email_required`), fiche archivée, fiche déjà rattachée (`already_linked`), courriel d'un compte du personnel (propriétaire, gestionnaire, administrateur : `email_belongs_to_staff`), compte désactivé.

### Ce que voit l'occupant (`GET /api/tenant/portal`, page « Mes espaces »)

- Uniquement les ententes et les frais des fiches rattachées à **son** compte (l'identifiant vient de la session, jamais de la requête), dans toutes ses entreprises et tous ses secteurs.
- Aucun champ interne : pas de notes, d'attributs, de créateur, de courriel d'autres personnes, ni de lien vers les écrans du propriétaire.
- Total à payer, dont la part en retard ; en retard d'abord, puis à venir, puis payés.

### Paiement simulé (`POST /api/tenant/portal/charges/[id]/pay`)

- **Aucun argent réel.** Refusé avec `503 payments_unavailable` tant que les paiements simulés ne sont pas activés (`PAYMENT_PROVIDER=simulated`) : aucun fournisseur réel n'est branché.
- Le solde complet est payé d'un coup (pas de paiement partiel). La mise à jour est conditionnelle sur un seul document : sur MongoDB (CI, production) elle est atomique, donc deux requêtes simultanées ne paient qu'une fois (l'autre reçoit `409`). Sur la base de substitution locale (FerretDB) cette unicité n'est pas garantie : plusieurs réponses `200` peuvent se produire, mais le montant payé reste le même (jamais doublé) ; le parcours de la CI exige l'unicité stricte (`E2E_ATOMIC_DB=1`). **Avant tout vrai fournisseur de paiement**, il faudra une clé d'idempotence côté fournisseur : l'atomicité d'un seul document ne suffira pas pour de l'argent réel.
- Le frais est marqué payé, avec `paymentProvider: "simulated"`, un reçu `sim_…` et l'identifiant du compte payeur ; le propriétaire le voit payé dans ses écrans.
- Refusés : frais d'un autre occupant ou d'une autre entreprise (`404`, sans révéler qu'il existe), frais annulé, déjà payé, montant nul.

### Fiches copiées du résidentiel d'origine : jamais payées deux fois

Les fiches issues de l'outil de copie (`legacyRef`, références `legacy:`) **ne paraissent pas** au portail et ne s'y paient pas (`409 paid_in_original_screens`) : tant que les écrans d'origine existent, ils restent l'endroit où ces loyers se paient. Le basculement des paiements viendra avec le retrait des anciens écrans (étape 7), après accord explicite.

### Fichiers

`src/lib/portal/model.ts` (règles pures et testées), `src/lib/portal/server.ts` (lecture, paiement, rattachement), `src/lib/sectors/invite-party.ts` (action), `src/app/api/tenant/portal/**` (3 routes), `src/app/dashboard/portal/page.tsx` (page), `src/lib/invitation-utils.ts` et `src/app/api/auth/setup-password/route.ts` (jeton de rattachement), `src/lib/email-service.ts` (courriel de rattachement, textes fr/en).

### Limites connues de l'étape 4

- Paiement **simulé seulement**, solde complet, sans fournisseur réel, sans reçu imprimable.
- Le propriétaire n'est pas notifié d'un paiement du portail et aucune entrée du journal d'audit n'est écrite pour l'instant.
- Le courriel de la fiche doit correspondre à celui du compte ; changer de courriel demande une nouvelle invitation.
- L'hôtellerie n'a pas de portail (clients de passage).
- La réponse à « Inviter au portail » indique au propriétaire si le courriel a déjà un compte d'occupant (rattachement) ou non (nouvelle invitation), et refuse un courriel de compte du personnel : c'est un compromis assumé, l'action exige un droit d'écriture sur l'occupation et le courriel est déjà celui de son propre occupant. À reconsidérer avant toute ouverture publique.
- Les frais copiés du résidentiel d'origine se paient dans les écrans d'origine (voir ci-dessus).
- Entretien, documents et messages de l'occupant restent dans leurs écrans actuels (l'étape 5 couvre le côté gestionnaire : voir section 3 quater).

## 3 quater. Étape 5 : entretien, inspections et documents (sur la branche)

Trois nouvelles vues dans « Mes propriétés » (menu : Entretien, Inspections, Documents ; pages `/dashboard/portfolio/maintenance`, `/inspections`, `/documents` ; API `/api/portfolio/<vue>`), construites comme les quatre premières : une ligne commune pour les écrans d'origine et pour les enregistrements du moteur, recherche sans accents, filtres par secteur et par état, tri « ce qui reste à suivre d'abord », cloisonnement par propriétaire côté serveur.

### Ce que chaque vue réunit

| Vue | Écrans d'origine | Moteur (enregistrements) |
| --- | --- | --- |
| Entretien | Demandes d'entretien (statuts, priorités, coût réel sinon estimé) | « Bon de travail » (`work_order`) de tout secteur qui l'offre |
| Inspections | Inspections (emménagement, déménagement, routine, entretien) | « Inspection » (`inspection`) |
| Documents | Documents rattachés à une propriété, un bail ou un locataire | « Document » (`document`) |

États simplifiés pour tous : **à suivre** (ouvert, en cours, à corriger, en vigueur), **terminé** (fait, réussi, signé), **clos** (annulé, expiré, archivé). L'état d'origine reste affiché en détail (« Assignée », « À corriger », « Signé »…). Une inspection terminée dont un élément demande de l'attention reste « à suivre ». Un propriétaire ne voit que les documents de ses propriétés et de ses baux ; un enregistrement du moteur n'est visible que si le rôle de la personne lit la zone « opérations » et si le secteur offre ce genre d'enregistrement.

### Copie vers le moteur (même outil : `npm run residential:copy`)

L'outil copie maintenant aussi, pour chaque propriétaire, ses demandes d'entretien, inspections et documents **en tant qu'enregistrements** du moteur résidentiel, reliés à l'immeuble, au logement, à l'occupant et à l'entente déjà copiés. Mêmes règles qu'avant : essai à blanc par défaut, sauvegarde exigée, sans doublon (référence d'origine `legacyRef` : `MaintenanceRequest:<id>`, `Inspection:<id>`, `Document:<id>`, avec contrainte d'unicité partielle par organisation), rien n'est supprimé ni modifié côté origine.

| D'origine | Enregistrement du moteur |
| --- | --- |
| Demande d'entretien | Bon de travail : description, priorité (basse/moyenne → basse/normale, haute → haute, urgence → urgente), échéance = date prévue, coût en cents (réel, sinon estimé) ; état : soumise/assignée → ouvert, en cours, terminée → fait, annulée → annulé |
| Inspection | Inspection : date (réalisée, sinon prévue), notes ; état : planifiée/en cours → planifiée, terminée → réussie, **terminée avec un élément à corriger ou en mauvais état → à corriger** |
| Document | Document : type, date d'expiration, référence ; état : expiré, archivé, sinon en vigueur |

### Ce qui n'est PAS copié (volontairement)

- **Aucun fichier, photo, signature, adresse IP ni numéro de téléphone.** Les fichiers des documents et les photos des demandes restent dans les écrans d'origine ; l'enregistrement copié l'indique (`fileInOriginalScreens`). Pour une inspection, seuls le nombre de photos, le nombre d'éléments, celui des éléments à corriger et le fait qu'il y a eu signature sont gardés (pas les images ni les signatures).
- **Une inspection annulée n'est pas copiée** : le moteur n'a pas d'état « annulée » pour les inspections. Elle reste visible, une seule fois, comme ligne d'origine.
- Un document sans propriété, sans bail ou sans propriétaire connu est signalé et non copié ; une demande ou une inspection dont la propriété est introuvable aussi.
- Le calendrier et les messages ne sont **pas** à migrer : ce sont des fonctions de la plateforme rattachées à la personne (pas au secteur résidentiel), qui fonctionnent déjà pour tous les secteurs.

### Approximations signalées (jamais cachées)

Le rapport de l'outil compte : états inconnus (traités comme « ouverts »), états de document approximés (« signé » et « brouillon » deviennent « en vigueur » ; le détail d'origine reste dans les données copiées), photos et fichiers non copiés, inspections annulées non copiées, éléments orphelins. Aucun nom ni courriel ne figure dans le rapport.

### Fichiers

`src/lib/portfolio/model.ts` (adaptateurs et `sectorWorkRow`, purs et testés), `src/lib/portfolio/server.ts` (chargement par vue), `src/components/portfolio/PortfolioList.tsx` (colonnes), `src/lib/portfolio/copy-model.ts` / `copy-server.ts` (planification et écriture), `src/models/SectorRecord.ts` (`legacyRef` + index partiel unique), `src/components/layout/sidebar.tsx` (menu), `src/scripts/copy-residential-to-engine.ts` (textes de rapport).

### Limites connues de l'étape 5

- Un document n'est qu'une **fiche** dans le moteur : on ne le télécharge toujours que depuis l'écran d'origine du bail. Rattacher des fichiers au moteur n'est pas fait (stockage, confidentialité et droits à définir avant).
- Le locataire crée et suit encore ses demandes d'entretien dans les écrans d'origine ; le portail de l'étape 4 n'affiche que ses ententes et ses frais.
- Les demandes, inspections et documents créés dans les écrans d'origine **après** la copie n'apparaissent dans le moteur qu'à la prochaine exécution de l'outil (en attendant, ils restent visibles comme lignes d'origine).
- Modifier une fiche copiée (par ex. fermer un bon de travail) ne modifie pas l'original, et inversement : après la copie, la copie fait foi dans le portefeuille.
- De l'entretien d'origine, ne sont pas repris : la personne assignée, l'historique des états, les notes internes et les images. L'estimation sert seulement quand il n'y a pas de coût réel.

## 3 quinquies. Étape 6 : candidatures et rapports financiers de tous les secteurs (sur la branche)

Deux nouveautés dans « Mes propriétés » (menu : Candidatures, Rapports), en lecture seule, avec le même cloisonnement que les autres vues. **Rien n'est copié ni supprimé à cette étape.**

### Candidatures (`/dashboard/portfolio/applications`, API `/api/portfolio/applications`)

Une vue commune de ce qu'on appelle, selon l'activité : candidature (résidentiel d'origine), demande d'admission (résidences étudiantes), liste d'attente (résidences pour aînés), demande de réservation (hôtellerie). États simplifiés : **à décider** (soumise, en examen, en attente, offerte, nouvelle), **acceptée** (approuvée, admise, convertie), **refusée ou retirée**. L'état d'origine reste affiché dessous ; le genre de demande du secteur aussi.

- **Résumé seulement.** Pour une candidature d'origine, le serveur ne lit que le nom, l'immeuble, le logement, la date et l'état : jamais le courriel, le téléphone, la date de naissance, le NAS, le revenu, l'employeur, les références ni les documents du candidat (`.select()` explicite ; les tests vérifient que rien de tout cela n'apparaît dans la vue). Le dossier complet reste dans l'écran des candidatures d'origine.
- **Un brouillon n'est pas une candidature reçue** : il n'apparaît pas.
- **Jamais copiée dans le moteur.** Le profil résidentiel du moteur n'a pas de genre « candidature » et ces dossiers contiennent des données sensibles chiffrées : l'outil de copie les laisse où elles sont. La ligne d'origine reste donc visible, une seule fois, avant comme après la copie.
- Le propriétaire ne voit que les candidatures de ses propriétés ; un enregistrement du moteur n'est visible que si le rôle lit la zone « occupation » (même règle que l'onglet du secteur).

### Rapports financiers (`/dashboard/portfolio/reports`, API `/api/portfolio/reports?period=month|quarter|year|last12`, export `&format=csv&lang=fr|en`)

Une ligne par secteur et une ligne de total, sur la période choisie (mois, trimestre, année en cours ou 12 derniers mois ; le jour courant se lit à Montréal, pas en UTC). Montants en cents, en dollars canadiens.

| Colonne | Définition |
| --- | --- |
| Facturé | Frais dont l'échéance tombe dans la période, hors frais annulés |
| Encaissé | La part déjà payée de ces mêmes frais (ce n'est **pas** une date de paiement : le portefeuille ne la garde pas) |
| À recevoir | Facturé − encaissé, pour les frais ouverts ou en retard |
| En retard | La part à recevoir dont l'échéance est passée |
| Dépenses | Dépenses d'exploitation « inscrites » du moteur, datées dans la période (les annulées ne comptent pas) |
| Encaissé − dépenses | Seulement quand les dépenses sont connues |
| Occupation | Espaces occupés sur espaces des immeubles gérés (archivés exclus), **à la date du jour** |

Règles qui évitent les fausses réponses :

- **« — » veut dire « non connu ici », jamais zéro.** Les dépenses du résidentiel d'origine restent dans la Comptabilité d'origine : tant qu'un secteur résidentiel a encore des lignes d'origine, ses dépenses s'affichent « — », et le total « Encaissé − dépenses » aussi. Un secteur du moteur qui n'offre pas le suivi des dépenses est aussi « — ». Un secteur qui le suit sans aucune dépense affiche 0 $.
- Les frais et immeubles viennent des mêmes chargeurs que les listes (`loadPortfolio`) : même isolation par propriétaire, organisation, abonnement et rôle, et une fiche copiée remplace son original (jamais comptée deux fois).
- **Zone « rapports » du rôle** : en plus des finances, un secteur du moteur n'entre dans le rapport que si le rôle de la personne lit la zone `reporting` (un simple lecteur voit les listes mais pas les rapports ; le secteur est alors signalé « non inclus »).
- Une liste très longue (plus de 2 000 frais ou immeubles par source, ou 5 000 dépenses) est signalée par un avertissement, jamais tronquée en silence.
- L'export CSV s'ouvre dans Excel (BOM UTF-8, séparateur « ; », virgule décimale). Une cellule de texte ne peut jamais commencer par `=`, `+`, `-` ni `@` (protection contre les formules).
- **Outil de suivi, pas un état financier** : ni déclaration de revenus, ni taxes (TPS/TVQ), ni amortissement, ni conformité comptable. Aucune affirmation fiscale ou légale n'est faite.

### Ce que l'étape 6 ne fait PAS (et pourquoi)

- **La Comptabilité d'origine n'est pas déplacée** : revenus, dépenses, hypothèques, budgets, projets d'immobilisation, évaluation, connexions bancaires, boîte à outils québécoise. Ce sont des fonctions résidentielles très larges ; elles continuent de fonctionner telles quelles et n'ont pas d'équivalent dans le moteur (écart connu, à trancher avec la personne responsable avant toute reprise).
- **Le site public (vitrine) n'est pas étendu** aux secteurs du moteur et reste éteint par défaut (`NEXT_PUBLIC_MARKETPLACE_ENABLED`). Les candidatures de la vitrine d'origine restent dans leur écran.
- Les paiements réels ne sont pas branchés (paiement simulé seulement, voir l'étape 4).
- Pas de rapport par immeuble ni par mois dans le tableau (le CSV est par secteur) ; pas de comparaison d'une année à l'autre.

### Fichiers

`src/lib/portfolio/reports.ts` (calculs purs et testés, export CSV), `src/lib/portfolio/reports-server.ts` (chargement et cloisonnement), `src/app/api/portfolio/reports/route.ts`, `src/components/portfolio/PortfolioReport.tsx` et `src/app/dashboard/portfolio/reports/page.tsx` (page), `src/lib/portfolio/model.ts` (vue « candidatures » : adaptateurs d'origine et du moteur), `src/lib/portfolio/server.ts` (chargement), `src/components/portfolio/PortfolioList.tsx` (colonnes).

### Limites connues de l'étape 6

- Une candidature d'origine n'est pas un occupant : on ne peut pas encore la convertir en entente depuis le portefeuille (on passe par l'écran des candidatures d'origine).
- Les candidatures d'origine ne sont lues qu'en résumé ; leur statut « vérification en cours » est regroupé avec « à décider ».
- L'« encaissé » dépend de l'échéance des frais, pas de la date du paiement : un loyer d'octobre payé en novembre compte en octobre.

## 3 sexies. Étape 7 : la création d'une propriété résidentielle bascule vers le moteur (sur la branche, derrière l'interrupteur)

L'étape 7 du plan avait deux volets : (a) **faire créer** les nouvelles propriétés résidentielles par le moteur, (b) **retirer** les anciens écrans et routes. Seul le volet (a) est fait ; le volet (b) est volontairement laissé à plus tard (raisons ci-dessous). **Rien n'est supprimé, rien n'est copié.**

### Ce qui change quand `RESIDENTIAL_ENGINE_ENABLED` est allumé

- L'écran « Ajouter une propriété » envoie le choix « Résidentiel » dans le **secteur Résidentiel** de l'organisation de la personne (créée automatiquement, résidentiel inclus d'office, sans place de secteur), au formulaire d'ajout d'une propriété du moteur. Un message l'annonce et un lien « Utiliser l'ancien formulaire résidentiel » reste affiché en tout temps.
- Si la personne n'a aucune organisation où elle peut ajouter des propriétés (aucune organisation, secteur non ouvert pour elle, rôle en lecture seule ou administrateur sans organisation), on retombe sur l'ancien formulaire : la porte d'entrée ne bloque jamais le résidentiel. Avec plusieurs organisations, l'administrateur passe avant les autres rôles.
- Les autres secteurs se décident exactement comme avant (`decidePropertyEntry`, cas testés inchangés).
- L'API `/api/workspace` (lecture) indique `residentialEngine: true|false` ; c'est la seule information que l'écran reçoit, il ne lit pas la variable d'environnement.

### Éteint (par défaut)

Aucun changement : le choix « Résidentiel » ouvre l'ancien formulaire, aucun message n'apparaît, `residentialEngine` vaut `false`.

### Retour arrière

1. Remettre `RESIDENTIAL_ENGINE_ENABLED` à `false` (ou l'enlever) et redémarrer : la création résidentielle revient à l'ancien formulaire.
2. Les propriétés créées dans le moteur **ne sont pas supprimées** : elles sont seulement invisibles tant que l'interrupteur est éteint (le secteur Résidentiel du moteur n'existe plus pour l'application). Les rallumer les fait réapparaître telles quelles. Les propriétés d'origine n'ont jamais été touchées.
3. Aucune fonction d'origine n'a été retirée : le retour arrière ne demande aucune migration.

### Pour l'allumer sur un vrai serveur (à faire par la personne responsable, jamais automatiquement)

1. Sauvegarde fraîche et testée (voir `docs/server-deployment.md`) ; `npm run residential:copy` en **essai à blanc** et lecture du rapport (section 3 bis) ; copie réelle seulement avec accord explicite.
2. Mettre `RESIDENTIAL_ENGINE_ENABLED=true`, redémarrer, vérifier avec un compte propriétaire de test : « Ajouter une propriété » → Résidentiel → secteur du moteur ; portefeuille « Mes propriétés » ; portail de l'occupant.
3. Garder l'ancien formulaire sous la main (lien affiché) tant que les écarts ci-dessous existent.

### Pourquoi les anciens écrans et routes ne sont PAS retirés

- **Des fonctions n'ont pas d'équivalent dans le moteur** : toute la Comptabilité d'origine (dépenses, budgets, hypothèques, évaluation, connexions bancaires, boîte à outils québécoise), le dossier complet des candidatures et leur décision, le site public (vitrine, éteint par défaut), le paiement en ligne d'origine, et les actions d'origine sur les baux, les factures et les paiements (le portefeuille les affiche mais ne les remplace pas toutes). Les retirer ferait disparaître des fonctions utilisées.
- **Les données d'origine ne sont pas encore copiées sur un vrai serveur** : retirer l'écran qui les montre avant la copie les rendrait inaccessibles.
- **La copie n'est pas complète par construction** : fichiers, photos et signatures des documents, candidatures et dépenses d'origine restent dans leurs écrans.
- Le plan exige un accord explicite avant toute suppression. **Le retrait se fera par tranches** (une famille d'écrans à la fois, par exemple la liste des propriétés) une fois que : (1) la copie réelle a été faite et vérifiée, (2) l'écran remplaçant couvre les mêmes actions, (3) la personne responsable a dit oui. Chaque tranche aura son propre test et son propre retour arrière (restaurer le fichier retiré depuis l'historique).

### Fichiers

`src/lib/platform/property-entry.ts` (décision pure : option `residentialEngine`), `src/app/api/workspace/route.ts` (indicateur), `src/app/dashboard/properties/new/page.tsx` (écran), `src/lib/tests/property-entry-algorithms.test.ts` (5 cas ajoutés).

### Limites connues de l'étape 7

- Une propriété créée dans le moteur n'apparaît pas dans les anciens écrans (liste des propriétés d'origine, comptabilité, vitrine) : elle se gère dans le secteur Résidentiel et le portefeuille « Mes propriétés ».
- Le menu d'origine n'est pas masqué quand le moteur est allumé : les deux familles d'écrans coexistent. Pour éviter la confusion, le groupe unifié s'appelle « Mes propriétés » (entrée principale) et l'ancienne section « Résidentiel » est devenue « Outils résidentiels avancés », **repliée par défaut** : elle s'ouvre d'un clic sur son titre, ou toute seule quand la page affichée est un écran d'origine. Les groupes Finances (comptabilité d'origine) et Communication ne changent pas. Aucun écran n'est retiré.
- Les propriétaires qui ont déjà des propriétés d'origine les gardent d'origine tant que la copie réelle n'a pas été faite.

## 3 septies. Revue de cohérence (sur la branche `feature/revue-coherence`)

Une personne qui n'a jamais vu le logiciel a parcouru chaque secteur et chaque page de « Mes propriétés » avec un compte rempli d'exemples. Ce qui a été corrigé :

- **Le statut d'une chambre ne peut plus mentir.** Il suit les ententes : `writeSpace` (création et modification) recalcule le statut avec `syncSpaceStatus`. Seuls « Maintenance » et « Hors service » restent au choix de la personne. Avant, on pouvait écrire « Occupé » à la main sur une chambre sans entente : le secteur affichait « occupé » et le portefeuille (qui calcule à partir des ententes) affichait 0 sur 1.
- **Le statut d'un frais** s'affichait « Admission prévue » en résidence pour aînés (le libellé de l'entente portait le même identifiant `pending`). Les statuts d'un frais passent maintenant avant ceux du profil (`CHARGE_STATUS_OPTIONS`).
- **Les frais s'affichent dans une seule langue** (« Loyer 2026-12 » au lieu de « Loyer / Rent 2026-12 »), dans le secteur et dans le portefeuille (`src/lib/sectors/charge-text.ts`). Un texte écrit à la main n'est jamais modifié.
- Les listes et formulaires du secteur disent « Résidence », « Immeuble »… selon le secteur (au lieu de toujours « Immeuble »). Le taux d'occupation des rapports suit la langue (66,7 % / 66.7 %).
- Les pages vides de « Mes propriétés » disent où ajouter l'élément (page du secteur, onglet « Opérations », « Outils et calculs »).

### Données d'exemple pour un compte de test

`npm run demo:sectors -- --email=<courriel> --confirm-demo` (installation Docker locale : `docker compose --env-file .env.production run --rm migrate npm run demo:sectors -- --email=<courriel> --confirm-demo`).

- Ajoute, dans chaque organisation dont le compte est propriétaire ou administrateur, une propriété « Démo — … (exemple) » par secteur ouvert : 3 espaces, 3 occupants, 2 ententes, les frais du mois dernier et du mois courant (un payé par mois), un bon de travail et une dépense. Tout vient du profil du secteur (`src/lib/sectors/demo-plan.ts`, testé pour tous les secteurs).
- Refuse de s'exécuter si l'adresse de l'application n'est pas locale et sans `--confirm-demo`. N'efface et ne modifie jamais rien : un secteur qui a déjà sa propriété « Démo — » est laissé tel quel. Ne touche à aucun mot de passe ; les courriels d'exemple se terminent par `.invalid`.
- Le résidentiel n'est rempli que si `RESIDENTIAL_ENGINE_ENABLED=true`.

### Constats qui demandent une décision (rien n'a été changé)

- **Deux systèmes en parallèle** : les écrans résidentiels d'origine (Propriétés, Locataires, Finances, Factures) et le moteur (« Mes propriétés », secteurs). Tant que la copie réelle n'est pas faite et approuvée, un propriétaire voit deux endroits pour la même chose.
- **« Mes propriétés » est en lecture seule** : on y voit tout, mais on ne peut pas encore y ajouter une inspection ou un document, ni y encaisser un paiement ; il faut ouvrir la page du secteur. Les pages vides l'expliquent maintenant.
- **Trois chemins vers un secteur** (réglé, voir section 3 decies) : « Secteurs d'affaires », « Mes propriétés » (bouton Ouvrir) et le sélecteur d'organisation dans l'en-tête.
- **La comptabilité d'origine ne voit pas les autres secteurs** (Performance financière, Transactions, Factures) : les montants des secteurs se lisent dans « Rapports ».
- Les rapports comptent l'encaissé par date d'échéance, pas par date de paiement ; pas de TPS/TVQ.

## 3 octies. Passe « SaaS solide » (sur la branche `feature/saas-solide`, partie du `master` qui contient Bendo HQ)

Première séance d'une heure (la suite est à planifier) :

- **Revue de sécurité des routes** (317 routes API balayées). Le contrôle central de `withAccessAndDB` (liste de chemins permis, garde par identifiant, garde du corps de la requête, voir `src/lib/owner-scope.ts`) couvre les routes de données ; les routes sans contrôle de session sont des webhooks, des tâches planifiées (secret `CRON_SECRET`), l'authentification et la vitrine publique. **Une vraie faille de prudence corrigée :** `/api/seed/*` (réservé à `system_settings`) écrivait dans la vraie base, et son `DELETE` retirait toute facture numérotée « INV-2024-… », une numérotation que l'application utilise aussi pour de vraies factures. Aucun écran ni script ne les appelle : elles répondent maintenant 404 sauf si `ALLOW_SEED_ROUTES=true` (`src/lib/seed-guard.ts`, jamais sur un vrai serveur).
- **« Mes propriétés » : bouton « Ajouter »** dans les vues Occupants, Ententes, Frais, Entretien, Inspections et Documents. Il ouvre la page du secteur sur le bon onglet (et le bon genre de dossier), formulaire d'ajout ouvert (`?tab=…&kind=…&new=1`). Le secteur est celui du filtre, sinon l'unique secteur qui a des données, sinon le choix des secteurs. Le résidentiel garde ses écrans d'origine : pas de bouton pour lui (`src/lib/portfolio/add-shortcut.ts`).
- Quand l'organisation n'a qu'une seule propriété, les formulaires d'ajout la présélectionnent.
- **Accessibilité** (audit automatique axe-core, WCAG AA, 9 pages) : le texte atténué (`--muted-foreground`) passe de 4,4:1 à 5,0:1 de contraste, les titres de groupes du menu aussi. Il reste deux contrastes sous 4,5:1 : le bleu de la marque (`#3b82f6`, 3,7:1 avec du texte blanc) : c'est un choix de marque, donc une décision.
- **Traductions** : 4 clés anglaises manquantes ajoutées ; un test garde les deux langues complètes (`locales-algorithms.test.ts`).
- **Rapports** : vérifié, aucun correctif. L'« encaissé » compte les frais échus dans la période, et la page l'explique ; une date de paiement ne peut pas servir, car un paiement partiel n'a pas de date (il faudrait un journal des paiements : décision de modèle de données).

Nouveau rôle d'organisation `org_owner` (Bendo HQ) : la commande `demo:sectors` le reconnaît.

## 3 nonies. Actions rapides dans « Mes propriétés » (sur la branche `feature/portefeuille-actions`)

Les listes **Finances** et **Entretien** offrent deux gestes courants sans quitter la page :

- **Encaisser** (d'abord « Marquer payé », remplacé par le dialogue de la section 3 decies) sur un frais en attente ou en retard (secteurs du moteur seulement) ;
- **Marquer terminé** sur un bon de travail à suivre (secteurs du moteur seulement).

Règles :

- Les boutons passent par les mêmes routes que l'écran du secteur (`PUT /api/sectors/<secteur>/charges/<id>` et `…/records/<id>`) : mêmes règles de rôle, d'organisation et d'immeubles assignés, rien de nouveau côté écriture. Un frais payé l'est pour son montant complet (les paiements partiels restent dans l'écran du secteur).
- Le serveur ajoute `canAct` à chaque ligne de ces deux vues : vrai seulement si le rôle de la personne peut écrire dans la zone concernée (finances pour les frais, la zone du bon de travail pour l'entretien). Sans `canAct`, le bouton n'est pas affiché. Le serveur revérifie de toute façon à chaque action.
- Le résidentiel d'origine n'a pas ces boutons (il garde ses écrans).
- **Volontairement absent : un bouton « réussie » sur les inspections.** Le résultat d'une inspection (réussie, à corriger, échec) est un jugement avec des constats ; il se saisit dans l'écran du secteur.

Tests : `scripts/e2e-sectors.mjs` (section 12 : `canAct` pour l'administratrice, le comptable et la lectrice ; refus du serveur pour la lectrice) ; essai navigateur : clic sur « Marquer payé » et « Marquer terminé », compteurs côté serveur, aucun bouton pour un lecteur.

## 3 decies. Journal des paiements, menu et permissions (branche `feature/journal-paiements`)

### Journal des paiements

- Chaque frais du moteur garde la liste de ses paiements (`payments`) : montant, jour, mode, provenance, auteur. La ligne est ajoutée dans la même écriture que le solde : ils ne peuvent pas se contredire. Rien n'est effacé : rouvrir un frais ajoute une ligne négative. Règles et calculs : `src/lib/sectors/charge-payments.ts`.
- **Encaisser** (Finances et écran du secteur) : montant (le solde par défaut, partiel possible), date, mode. Refusé si le montant dépasse le solde ou si la date est future. C'est une note : aucun argent n'est déplacé.
- **Aucune migration.** Un frais payé avant le journal reste tel quel : sa date vient de `paidAt` si elle existe ; sinon il est compté à part, « sans date connue », jamais rangé dans une période au hasard. Sa première modification ajoute une ligne d'ouverture.
- **Rapports** : la section « Encaissements reçus dans la période » (`/api/portfolio/payments`, CSV compris) suit la date de paiement ; le tableau par secteur suit toujours l'échéance. Mêmes accès que le rapport (rapports et finances en lecture).
- Le solde lu doit être encore le même au moment d'écrire : deux encaissements simultanés ne s'écrasent pas (`charge_changed`).
- Corrigé au passage : modifier la description d'un frais payé remettait sa date de paiement à aujourd'hui.
- Hors portée : résidentiel d'origine (ses paiements restent dans la Comptabilité), taxes TPS/TVQ (règles à valider par un comptable), paiement réel.

### Menu

- Une seule entrée vers les secteurs : « Mes propriétés » → « Secteurs d'affaires ». Le sélecteur de l'en-tête ne choisit plus que l'organisation et n'apparaît que si la personne en a plusieurs ; il recharge la page pour ne pas mélanger les données.

### Permissions affichées

- L'interface demandait les permissions à `/api/roles`, réservé à HQ depuis #5 : erreur 403 à chaque page, et permissions vides pour un rôle personnalisé. Elle lit maintenant `/api/user/permissions` : les permissions effectives de la personne connectée, calculées par le même code que les contrôles du serveur. Aucun droit n'a changé ; `/api/roles` reste réservé à HQ.

## 4. Plan des étapes

Principes : une branche, des étapes que l'on peut fusionner une à une, `master` ne casse jamais, les 400+ tests et le parcours complet restent verts à chaque étape.

| Étape | Contenu | Données touchées |
| --- | --- | --- |
| 2 | **Faite sur la branche** : profil « résidentiel », interrupteur éteint, résidentiel hors limite de plan, organisation automatique (voir section 3) | Aucune donnée existante touchée |
| 3 | **Faite sur la branche** : outil de copie des propriétés, logements, locataires, baux et factures d'origine vers le moteur, essai à blanc d'abord (voir section 3 bis) | Copie, jamais suppression |
| 4 | **Faite sur la branche** : portail de l'occupant (ententes, frais, paiement simulé), invitation et rattachement de comptes (voir section 3 ter) | Aucune donnée existante modifiée |
| 5 | **Faite sur la branche** : vues Entretien, Inspections et Documents, copie des fiches (sans fichiers, photos ni signatures) ; calendrier et messages inchangés (voir section 3 quater) | Copie, jamais suppression |
| 6 | **Faite sur la branche** : vues Candidatures (résumé seulement, jamais copiées) et Rapports financiers multi-secteurs (CSV compris) ; la Comptabilité d'origine et le site public ne sont pas déplacés (écart documenté, voir section 3 quinquies) | Aucune donnée copiée ni modifiée |
| 7 | **Volet « création » fait sur la branche** (derrière l'interrupteur : « Ajouter une propriété » ouvre le secteur Résidentiel du moteur, ancien formulaire toujours offert, voir section 3 sexies). **Volet « retrait » non fait, volontairement** : retirer les anciens écrans et routes, tranche par tranche, une fois la copie réelle vérifiée et le remplaçant complet | Création : aucune donnée touchée. Retrait : suppression seulement après accord explicite |

Règles pour toute étape qui touche aux données : sauvegarde testée avant, essai à blanc avec rapport, accord explicite de la personne responsable, jamais de suppression dans la même étape que la copie, retour arrière documenté.

Décisions déjà prises : le résidentiel ne consomme pas de place de secteur ; les locataires gardent leur compte ; chaque propriétaire reçoit une organisation automatique (rôle d'administrateur d'organisation). Rattachement d'un compte à une fiche d'occupant (étape 4) : invitation par courriel du propriétaire, le courriel doit correspondre. Reste à décider : quand la création des nouvelles propriétés bascule vers le moteur (étape 7).

## 5. Tests

- Unitaires : `portfolio-algorithms.test.ts` (adaptateurs, statuts, cents, recherche, tri, pagination, paramètres hostiles).
- Étape 2, unitaires : `residential-engine-algorithms.test.ts` (interrupteur, profil, organisation automatique), `plans-algorithms.test.ts` (résidentiel hors limite), `sector-access-algorithms.test.ts`, `workspace-plan-algorithms.test.ts`, `plan-admin-algorithms.test.ts`.
- Étape 2, parcours complets : `scripts/e2e-residential-engine.mjs` (serveur avec l'interrupteur **allumé**, troisième serveur de la CI : organisation automatique sans doublon même en requêtes simultanées, propriétaire existant, ni administrateur ni locataire, résidentiel hors limite de plan, parcours complet du moteur, étanchéité, portefeuille) et `scripts/e2e-sectors.mjs` section 13 (interrupteur **éteint** : rien ne change).
- Étape 4, unitaires : `portal-algorithms.test.ts` (fiches copiées reconnues, solde, frais payables, totaux, tri, aucun champ interne, action « Inviter au portail » cohérente avec les profils). Parcours complet : `scripts/e2e-portal.mjs` (serveur interrupteur allumé, après l'étape copie : invitation, création de compte, rattachement d'un compte existant, jeton d'un autre compte refusé, étanchéité, paiement simulé unique même en simultané, fiches copiées ni visibles ni payables).
- Étape 5, unitaires : `work-records-algorithms.test.ts` (adaptateurs d'entretien, d'inspections et de documents, enregistrements du moteur, recherche et tri, copie : liens, états, priorités, coût en cents, rien de sensible, avertissements, relance sans doublon, données conformes au profil). Parcours complet : `scripts/e2e-copy-residential.mjs` (demandes, inspections et document d'origine créés avant la copie ; fidélité des vues après ; aucune ligne en double ; inspection annulée visible d'origine ; cloisonnement entre propriétaires ; champ `legacyRef` forgé ignoré). Contrôle visuel : `ui_work.py` (trois pages, filtres, recherche, anglais).
- Étape 7, unitaires : `property-entry-algorithms.test.ts` (interrupteur éteint = comme avant ; allumé = secteur Résidentiel sans place de secteur ; repli sur l'ancien formulaire sans organisation, sans accès ou en lecture seule ; administrateur avant les autres ; autres secteurs inchangés). Parcours complets : `e2e-sectors.mjs` section 13 (indicateur éteint) et `e2e-residential-engine.mjs` (indicateur allumé). Contrôle visuel : `ui_residential.py` (allumé : message, lien d'ancien formulaire, ouverture du secteur, création d'une propriété dans le moteur, rien créé d'origine, ancien formulaire toujours utilisable) et `ui_work.py` section E2 (éteint : ancien formulaire).\n- Étape 6, unitaires : `reports-algorithms.test.ts` (périodes, fuseau de Montréal, facturé/encaissé/à recevoir/retard, dépenses connues ou « — », occupation, export CSV et formules, candidatures d'origine sans donnée sensible, candidatures du moteur, tri et recherche). Parcours complets : `scripts/e2e-sectors.mjs` section 12b (rapport comparé aux frais de l'écran du secteur, dépenses inscrites/annulées/anciennes, CSV, cloisonnement entre propriétaires, comptable vs lecteur, liste d'attente) et `scripts/e2e-copy-residential.mjs` (candidature d'origine sensible : une seule ligne, résumé seulement, jamais copiée). Contrôle visuel : `ui_work.py` (candidatures, rapports, anglais).
- Parcours complets : `scripts/e2e-sectors.mjs` section 12 (isolation entre organisations, limites d'abonnement, concordance avec les écrans des secteurs, résidentiel de l'administrateur) et `scripts/e2e-journey.mjs` (isolation entre propriétaires, locataire sans accès, bail et facture visibles).
