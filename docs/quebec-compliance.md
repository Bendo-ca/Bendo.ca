# Conformité au Québec : ce que Bendo fait, ce qu'il reste à faire

> **Ce document n'est pas un avis juridique.** Il décrit ce que le code applique et ce qu'il faut compléter avant
> d'accueillir de vrais propriétaires et locataires. **Un juriste québécois doit valider** les textes publics et la
> liste de la section 4 avant le lancement.

## 1. Ce que le code applique déjà

| Règle | Ce que fait Bendo | Où dans le code |
|---|---|---|
| **Aucun dépôt au Québec** (garantie, animaux, clés : art. 1904 C.c.Q.) | Tout dépôt est ramené à 0 à l'écriture (bail, unité, propriété), ignoré à la lecture (anciennes données : aucune facture de dépôt, aucune ligne de dépôt dans la soumission de candidature) et masqué dans les formulaires. Le suivi de dépôt (`POST /api/security-deposits`) refuse d'en créer. | `src/lib/legal/quebec-policy.ts`, `src/lib/validations.ts`, `src/models/Lease.ts`, `src/lib/invoice/invoice-builders.ts`, `src/lib/services/auto-invoice-generation.service.ts`, `src/lib/checkout/checkout-algorithms.ts` |
| **Aucuns frais de retard ni pénalités** (non applicables au Québec) | Jamais activés (écriture), jamais calculés (`computeLateFee` renvoie 0), jamais ajoutés (`Invoice.addLateFee` lève une erreur, la route manuelle répond 409), section masquée dans le formulaire de bail. | idem + `src/lib/services/late-fee-automation.service.ts`, `src/app/api/invoices/late-fees/route.ts` |
| **Consentement à l'inscription** (Loi 25) | Case obligatoire (conditions + confidentialité) ; l'API refuse sans `acceptTerms: true` ; la date et la **version du texte** (`LEGAL_TEXT_VERSION`) sont gardées sur le compte (`User.consent`). La candidature publique garde déjà ses propres consentements. | `src/app/auth/signup/sign-up-client.tsx`, `src/app/api/auth/register/route.ts`, `src/models/User.ts` |
| **Pages légales en français** | Politique de confidentialité, conditions d'utilisation, conditions de paiement, témoins, sécurité, accessibilité, information TAL. Textes par défaut avec des `[À compléter : …]` visibles. | `src/lib/public-site/defaults.ts` (modifiables dans l'éditeur du site public) |
| **Pas de suivi par un tiers** | La mesure d'audience Plausible qui était codée en dur vers un serveur externe (`analytics.neurolightstudio.com`) est supprimée ; elle ne s'active que si `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` est réglée. Les liens d'aide qui menaient vers le site d'un tiers pointent maintenant vers `/contact`. | `src/app/layout.tsx`, `src/app/dashboard/error.tsx` |
| **Cloisonnement** | Un propriétaire ne voit que ses propres données. | `src/lib/owner-scope.ts` |
| **Pas de collecte auprès de non-clients au lancement** | La vitrine publique (annonces et candidature en ligne) est éteinte par défaut : aucune candidature, donc aucun renseignement sensible (revenu, employeur) recueilli auprès de personnes qui ne sont pas clientes. Le propriétaire invite lui-même ses locataires. Les réponses par défaut de la FAQ publique ne parlent plus de dépôt ni de frais de retard. | `docs/marketplace.md`, `src/lib/marketplace/policy.ts` |
| **Bendo ne touche pas à l'argent** | Au lancement, le locataire paie le propriétaire directement ; le propriétaire enregistre le loyer reçu (`/api/payments/record`) et un reçu est produit. `make-env.sh` ne simule aucun paiement par défaut. | `docs/payment-providers.md` |

Le réglage `NEXT_PUBLIC_LEGAL_JURISDICTION` vaut `quebec` par défaut, **y compris quand il est absent**. Seul `none`
désactive les protections (essais hors Québec). Il est figé à la compilation de l'image.

## 2. Avant le lancement : ce que vous seul pouvez faire

À remplir dans l'éditeur des pages du site public (ou dans `defaults.ts`). Tant qu'un `[À compléter : …]` reste, il est
visible du public.

- [ ] **Dénomination sociale, NEQ et adresse** de l'entreprise (politique de confidentialité, conditions).
- [ ] **Personne responsable de la protection des renseignements personnels** : nom ou titre, et un courriel
      dédié. Par défaut, c'est la personne qui a la plus haute autorité dans l'entreprise, sauf délégation écrite.
      Son titre et ses coordonnées doivent être publiés sur le site.
- [ ] **Fournisseurs et pays d'hébergement** (serveur, courriels) dans la politique de confidentialité.
- [ ] **Durées de conservation** (candidatures refusées, comptes fermés, pièces financières).
- [ ] **Date de mise en ligne** des textes. Si le texte change de façon importante, changer `LEGAL_TEXT_VERSION`
      (`src/lib/legal/quebec-policy.ts`) pour savoir à quelle version chaque compte a consenti.
- [ ] **Clause de limitation de responsabilité**, **district judiciaire**, **préavis** avant d'éventuels frais futurs.
- [ ] **Courriels** de sécurité et d'accessibilité.
- [ ] **Mesure d'audience** : « aucune » (par défaut), ou la nommer dans la politique si vous en activez une.
- [ ] **Évaluation des facteurs relatifs à la vie privée** si des renseignements sont hébergés ou traités hors
      Québec (serveur, service de courriels). Garder une trace écrite (une page suffit) de ce que vous avez évalué.
- [ ] **Registre des incidents** : tenir `docs/privacy/registre-incidents.md` (ou un tableur) à jour.
- [ ] **Sauvegardes** : activer la sauvegarde quotidienne (`docs/server-deployment.md`) : la page « Sécurité » en parle.

## 3. Procédure : demandes des personnes (accès, correction, retrait, portabilité, fermeture)

Il n'y a **pas encore de libre-service** : les demandes arrivent par courriel au responsable, qui répond par écrit
**dans les 30 jours**.

1. Vérifier l'identité de la personne (répondre au courriel du compte, ou pièce d'identité au besoin).
2. **Accès / portabilité** : extraire ses renseignements (compte, candidatures, baux, factures, reçus) en un fichier
   structuré (JSON ou CSV).
3. **Correction** : modifier le profil ou demander à la personne de le faire.
4. **Fermeture** : désactiver le compte ; détruire ou anonymiser ce qui n'a plus à être gardé, sauf ce que la loi
   oblige à conserver (baux, pièces comptables).
5. Noter la demande et la réponse (date, ce qui a été fait).

> Prochaine amélioration utile : un bouton « Exporter mes données » et « Fermer mon compte » dans les paramètres.

## 4. À faire valider par un juriste

- Textes publics (confidentialité, conditions, paiement, témoins) et clause de limitation de responsabilité.
- Position sur le **bail** : Bendo suit les baux mais **ne remplace pas le formulaire obligatoire du TAL** ; le
  propriétaire doit en remettre un exemplaire au locataire dans les 10 jours (art. 1895 C.c.Q.). Décider si, plus
  tard, Bendo doit conserver le formulaire TAL signé.
- **Inscription auprès de la Banque du Canada** (RPAA) : si un jour Bendo détient ou transfère des fonds de
  loyer, il pourrait devenir fournisseur de services de paiement. Tant que le locataire paie le propriétaire
  directement, ce n'est pas le cas ; à confirmer avant tout changement.
- **Charte de la langue française** : site, courriels et contrats doivent être disponibles en français.
- Dépôts et frais de retard déjà inscrits dans d'anciens baux (voir section 5).

## 5. Limites connues

- **L'interface est en anglais par défaut** (écrans, courriels). Seules les pages légales et la case de
  consentement sont en français. Traduire l'interface est un chantier à part.
- **Anciennes données** : un bail créé avant ces règles peut garder un dépôt ou des frais de retard inscrits. Ils
  ne sont plus facturés, mais la carte de dépôt reste visible pour un ancien bail qui en porte un, afin de pouvoir
  le rembourser. Une modification du bail ramène ces montants à 0 (sauf si un suivi de dépôt actif existe : la
  modification est alors refusée et doit être traitée à la main).
- **Assistant d'IA** (`MODEL_ASSISTANT_ENABLED`, désactivé par défaut) : s'il est activé, des données partent chez un
  fournisseur hors Québec. À ne pas activer sans évaluation et sans le dire dans la politique.
- **Recherche d'adresses** : le texte tapé par un propriétaire est envoyé au service public OpenStreetMap
  (Nominatim). À mentionner dans la liste des fournisseurs.
- **Conservation** : aucune destruction automatique n'est programmée ; elle se fait à la main selon les durées de
  la politique.
- Si vous aviez déjà modifié ces pages dans l'éditeur du site public, **vos textes ont priorité** sur les textes par
  défaut.
