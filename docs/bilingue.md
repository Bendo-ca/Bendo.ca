# Bendo en français et en anglais

Chaque personne choisit sa langue avec le sélecteur **FR | EN**. Le français est la langue par défaut : Bendo
s'adresse à des propriétaires du Québec, et la Charte de la langue française demande que les services soient
offerts en français. L'anglais reste à un clic.

## Comment la personne change de langue

Le sélecteur est visible à ces endroits :

| Endroit | Où |
| --- | --- |
| Site public (toutes les pages) | En-tête, à côté du bouton clair/sombre (dans le menu sur téléphone) |
| Page d'accueil | En-tête et menu mobile |
| Connexion, inscription, mot de passe oublié, réinitialisation, invitation, vérification de courriel, pages d'erreur | Coin supérieur droit |
| Tableau de bord | Barre du haut, et menu du profil (liste « Langue ») |
| Réglages > Affichage | Liste « Langue » |

Le choix est gardé dans un cookie (`bendo-lang`, un an). Il suit la personne d'une page à l'autre, sur le site
public comme dans le tableau de bord.

## Comment ça marche (pour le développement)

- **Source de vérité : le cookie `bendo-lang`** (`fr` ou `en`). Sans cookie, c'est `fr`.
- Le serveur lit le cookie à chaque requête (`src/lib/i18n/server.ts`) : la page arrive déjà dans la bonne
  langue, sans « flash » en anglais, et `<html lang>` est exact.
- Le client reçoit la langue de départ par `Providers` → `LocalizationProvider`. Quand on clique sur le
  sélecteur, `updateSettings({ language })` met à jour le fournisseur, qui écrit le cookie et appelle
  `router.refresh()` pour que les composants serveur se redessinent.
- La langue du réglage **organisation** (serveur) n'écrase plus le choix de la personne : `SettingsProvider`
  ignore ce champ.
- Seuls le français et l'anglais sont offerts. Les catalogues es/de/ar restent dans le code mais ne sont plus
  proposés.
- Les dates, nombres et montants suivent la langue : `fr-CA` ou `en-CA`.

Fichiers clés : `src/lib/i18n/config.ts` (langues, cookie), `src/lib/i18n/server.ts` (`getServerT`),
`src/lib/i18n/api-messages.ts` (`tApi`), `src/components/i18n/LanguageSwitcher.tsx`,
`src/components/providers/LocalizationProvider.tsx`.

## Ajouter ou modifier un texte

Les textes sont dans `src/locales/en/*.json` et `src/locales/fr/*.json` (clé → texte, `{variable}` pour les
valeurs). **Toute clé ajoutée en anglais doit l'être aussi en français** : le test
`src/lib/tests/i18n-algorithms.test.ts` échoue sinon (et vérifie que les `{variables}` sont les mêmes).

Dans un composant client :

```tsx
const { t } = useLocalizationContext();
<p>{t("home.hero.browse")}</p>
<p>{t("leases.documents.preview.uploadedOn", { date })}</p>
```

Dans un composant serveur :

```tsx
const { t } = await getServerT();
```

### Messages d'erreur venant de l'API

Les routes répondent en anglais (`{ error: "Invalid or expired reset token" }`). Le client passe le message par
`tApi(t, message, secours)` : si le catalogue contient la clé `apiError.<message exact>`, le message est
affiché dans la langue de la personne ; sinon il s'affiche tel quel. Pour traduire un nouveau message, il suffit
d'ajouter la ligne dans `errors.json` (en et fr).

## Le contenu du site public (éditeur)

Les textes par défaut du site public existent en anglais (`defaults.ts`) et en français (`defaults.fr.ts`).
Les pages juridiques sont en français dans `defaults.ts` (version qui fait foi) et en traduction de courtoisie anglaise dans `defaults.en-legal.ts`. L'éditeur du tableau de bord enregistre la
configuration complète : pour ne pas « figer » la page dans une langue, tout texte encore identique au texte
par défaut (anglais ou français) est ignoré à l'affichage. **Un texte réellement modifié par l'administrateur
s'affiche tel quel dans les deux langues** ; pour avoir deux versions, il faudra un éditeur par langue (pas
encore fait).

## Les courriels

Les courriels transactionnels existent en français et en anglais (`src/locales/*/emails.json`) :
invitation de locataire, réinitialisation du mot de passe, vérification et changement de courriel, compte
activé, rappel et avis de paiement, rappel de fin de bail, accusé de réception d'un message de contact.

- La langue est celle de la **personne qui déclenche l'action** (cookie `bendo-lang` de la requête) ;
  une méthode peut aussi recevoir la langue en dernier paramètre (`language`).
- Hors requête (tâche planifiée `/api/cron/notifications`, scripts) : **français**.
- Les dates des courriels suivent la langue (`fr-CA` / `en-CA`).
- Le pied de page et l'attribut `lang` du courriel suivent aussi la langue.

## Dates relatives et calendriers

`useLocalizationContext()` expose `dateFnsLocale` (`fr-CA` ou `en-CA`) : il sert à `formatDistanceToNow`
(« il y a 3 heures »), à `format(date, "PP", { locale })` et aux calendriers (`ui/calendar.tsx`).

## Traduire de nouveaux écrans (outillage)

Les ~3 000 textes du tableau de bord ont été convertis avec un outil semi-automatique (hors du dépôt) qui repère
les textes en dur (texte JSX, `placeholder`, `title`, `aria-label`, `toast`, etc.), les remplace par
`t("pages.<chemin>.<clé>")` et ajoute le texte anglais et français dans `src/locales/*/pages.json`. Les
textes **fragmentés** (une phrase coupée par un lien ou une balise `<code>`) sont traités à la main : on
découpe en plusieurs clés (`...Pre`, `...Post`).

## Ce qui n'est pas encore bilingue

- Il reste du texte écrit en dur en anglais dans : les composants de la vitrine publique/marketplace
  (`src/components/landing`, désactivée par défaut), la page `/calendar/rsvp`, `/investors`, et quelques
  textes isolés.
- Les courriels d'événements (invitations, rappels, annulations), de maintenance, de candidature de
  location et les alertes internes pour le personnel sont encore en anglais.
- Les dates écrites avec `toLocaleDateString()` sans langue suivent la langue du navigateur de la personne.
- La plupart des messages d'erreur renvoyés par l'API ne sont pas encore dans `errors.json`.
- Les pages juridiques ont une traduction anglaise **de courtoisie** (`src/lib/public-site/defaults.en-legal.ts`),
  qui dit clairement que la version française fait foi. Elle doit être revue par un juriste en même temps que
  le texte français ; toute modification du texte français doit être reportée dans ce fichier.
