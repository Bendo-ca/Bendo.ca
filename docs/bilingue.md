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

## Ce qui n'est pas encore bilingue

- Une partie des écrans du tableau de bord affichent encore des textes écrits en dur en anglais.
- Les courriels envoyés par l'application (invitation, approbation, etc.) sont encore en anglais.
- La plupart des messages d'erreur renvoyés par l'API ne sont pas encore dans `errors.json`.
- Les pages juridiques ont une traduction anglaise **de courtoisie** (`src/lib/public-site/defaults.en-legal.ts`),
  qui dit clairement que la version française fait foi. Elle doit être revue par un juriste en même temps que
  le texte français ; toute modification du texte français doit être reportée dans ce fichier.
