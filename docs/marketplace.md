# La vitrine publique (« marketplace ») : désactivée

**Mise à jour :** la vitrine publique est désactivée dans le code, même si `MARKETPLACE_ENABLED=true`. Les instructions historiques ci-dessous pour la rallumer ne sont plus applicables. Les dossiers et données existants sont conservés.

Bendo est d'abord un **logiciel de gestion locative** pour les propriétaires et les gestionnaires.
La **vitrine publique** est un module à part : une liste d'annonces ouverte à tous, la fiche d'un
logement, la candidature en ligne d'un locataire et l'approbation de chaque annonce par l'administrateur.

Elle est **éteinte par défaut**. Un seul réglage, `MARKETPLACE_ENABLED`, l'allume ou l'éteint, sans rien
supprimer et sans recompiler l'application.

## Ce qui change quand elle est éteinte (réglage par défaut)

| Où | Éteinte | Allumée |
|---|---|---|
| Pages publiques `/properties` (liste, fiche d'un logement, fiche d'une unité, candidature) | Fermées : un visiteur est renvoyé vers la page de connexion | Ouvertes |
| `POST /api/checkout` (candidature publique) | Répond 404 : aucun compte n'est créé par ce chemin | Ouverte |
| Page d'accueil | Présente le logiciel de gestion ; ni bouton « Browse rentals » ni cartes d'annonces | Avec les liens et cartes d'annonces |
| Inscription `/auth/signup` | Seulement « Propriétaire ou gestionnaire ». Une note dit aux locataires qu'ils sont invités par leur propriétaire | Trois cartes (propriétaire, agent de location, locataire) |
| Menus du tableau de bord | « Candidatures », « Équipe de location », « Opérations de location » (admin) et « Pages des propriétés » (site public) sont cachés | Visibles |
| Administrateur | Aucune propriété à approuver, aucun courriel « propriété à approuver », compteur d'approbations = comptes seulement | Comme avant |
| Propriétaire | Plus de pastille « en attente d'approbation » sur ses propriétés | Pastille visible |

Ce qui **ne change pas** : l'approbation des comptes de propriétaires par l'administrateur, tout le
tableau de bord de gestion (propriétés, unités, baux, factures, loyers, entretien, messages), le
formulaire de contact, les pages légales, et l'invitation d'un locataire par courriel.

### Comment le propriétaire amène un locataire sans la vitrine

1. **Locataires > Nouveau** (ou `POST /api/tenants/invite`) : il saisit le nom et le courriel du locataire.
2. Le locataire reçoit un courriel, choisit son mot de passe et son compte est actif.
3. Le propriétaire établit le bail (**Baux > Nouveau**) pour l'unité voulue.

Les propriétés créées pendant que la vitrine est éteinte restent « en attente » en arrière-plan. C'est voulu :
si vous rallumez la vitrine, **rien ne devient public** tant que l'administrateur ne l'a pas approuvé.

### Annonces de démonstration

Les fausses annonces d'exemple (adresses et photos inventées) ne s'affichent plus sur un serveur de
production, même vitrine allumée : une vitrine sans annonce réelle reste vide.

## Comment la rallumer

Sur le **serveur** (voir `docs/server-deployment.md`), dans le dossier de l'application :

1. Ouvrir le fichier de réglages : `nano .env.production`
2. Changer la ligne `MARKETPLACE_ENABLED=false` en `MARKETPLACE_ENABLED=true`, puis enregistrer
   (Ctrl+O, Entrée, Ctrl+X).
3. Relancer **l'application seulement** (environ 20 secondes, aucune reconstruction) :

   ```bash
   docker compose --env-file .env.production -f docker-compose.yml -f docker-compose.server.yml up -d app
   ```

   Utiliser `up -d app`, **pas** `restart` : `restart` ne relit pas le fichier de réglages.
4. Vérifier : `curl -s https://VOTRE-ADRESSE/api/marketplace/status` doit répondre `"enabled":true`,
   et `https://VOTRE-ADRESSE/properties` doit s'ouvrir.

Sur **votre ordinateur** (test avec Docker) : même chose, avec la commande sans le fichier du serveur :

```bash
docker compose --env-file .env.production up -d app
```

Sans Docker (`npm start`) : définir la variable `MARKETPLACE_ENABLED=true` avant `npm start`, puis relancer.

Pour **l'éteindre à nouveau** : remettre `false` et refaire l'étape 3. Les réglages de l'administrateur
(Tableau de bord > Site public) sont conservés dans les deux sens.

Valeurs reconnues pour allumer : `true`, `1`, `yes`, `on`, `oui`. Toute autre valeur, ou l'absence de la
ligne, laisse la vitrine éteinte (une faute de frappe ne peut donc pas ouvrir les pages publiques).

## À vérifier avant de la rallumer sur un vrai site

- **Approuver les propriétés** voulues (Tableau de bord > Administration > Approbations) : tant qu'une
  propriété est « en attente », elle n'est pas publique.
- **Textes légaux** : la politique de confidentialité et les conditions mentionnent la candidature en ligne
  « le cas échéant ». Une candidature recueille des renseignements sensibles (revenu, employeur, pièces
  d'identité) sur des personnes qui ne sont pas encore clientes : confirmer avec un juriste le consentement,
  les durées de conservation et la mention des fournisseurs (Loi 25). Voir `docs/quebec-compliance.md`.
- **Site public** : relire la page d'accueil, la FAQ et la page Contact (Tableau de bord > Site public). Les
  textes par défaut décrivent le logiciel de gestion ; la vitrine demande ses propres titres et sa foire
  aux questions pour les locataires.
- **Coordonnées** : la page Contact ne contient plus de faux numéro ni de fausse adresse. Ajouter les vrais.

## Pour les développeurs

- Réglage : `src/lib/marketplace/policy.ts` (`marketplaceEnabled()`, lu à chaque appel côté serveur ;
  volontairement **pas** `NEXT_PUBLIC_`, donc pas figé à la compilation).
- Pages publiques : `getPublicSiteConfig()` (`src/lib/services/public-site.service.ts`) applique
  `withMarketplaceSwitch()` : les pages `properties` et `propertyDetail` sont vues comme désactivées par les
  gardes de page et par `visibleNavLinks()`. Rien n'est écrit en base. Les éditeurs du tableau de bord lisent
  la configuration enregistrée (`getStoredPublicSiteConfig()`), pour que sauvegarder n'éteigne jamais ces
  pages de façon permanente.
- API : `POST /api/checkout` répond 404 ; `GET /api/approvals` et `GET /api/sidebar/counts` ignorent les
  propriétés en attente ; la notification « propriété à approuver » n'est pas envoyée.
- Navigateur : `GET /api/marketplace/status` et le hook `useMarketplaceEnabled()` (menus, inscription,
  tableau de bord).
- Tests : `src/lib/tests/marketplace-policy-algorithms.test.ts` ; `scripts/e2e-journey.mjs` tourne vitrine
  allumée, puis `scripts/e2e-no-marketplace.mjs` tourne vitrine éteinte sur un second serveur (voir la CI).
