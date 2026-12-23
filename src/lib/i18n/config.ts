/**
 * Bendo - Langue de l'interface (français / anglais)
 *
 * Source unique de vérité : le cookie `bendo-lang`, lu côté serveur à chaque requête. Le serveur
 * rend donc la page directement dans la bonne langue (pas de « flash » en anglais), et le sélecteur
 * FR / EN du site et du tableau de bord l'écrit. Sans cookie, c'est le français : Bendo vise les
 * propriétaires du Québec, où les services doivent être offerts en français (Charte de la langue
 * française) ; l'anglais reste un choix en un clic.
 *
 * Module pur (aucune dépendance Next) : il sert côté serveur, côté client et dans les tests.
 */

export const LANGUAGES = ["fr", "en"] as const;
export type AppLanguage = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = "fr";
export const LANGUAGE_COOKIE = "bendo-lang";
/** Un an, en secondes. */
export const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Régions utilisées pour les dates, les nombres et les devises (Québec / Canada). */
const LOCALE_BY_LANGUAGE: Record<AppLanguage, string> = {
  fr: "fr-CA",
  en: "en-CA",
};

export const LANGUAGE_LABELS: Record<AppLanguage, { short: string; native: string }> = {
  fr: { short: "FR", native: "Français" },
  en: { short: "EN", native: "English" },
};

/** Accepte « fr », « FR », « fr-CA », « en-US »… ; renvoie null pour tout le reste (es, de, ar…). */
export function parseLanguage(value: unknown): AppLanguage | null {
  if (typeof value !== "string") return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0];
  return (LANGUAGES as readonly string[]).includes(base) ? (base as AppLanguage) : null;
}

/** Langue à utiliser : la valeur donnée si elle est gérée, sinon le français. */
export function resolveLanguage(value: unknown): AppLanguage {
  return parseLanguage(value) ?? DEFAULT_LANGUAGE;
}

export function localeForLanguage(language: AppLanguage): string {
  return LOCALE_BY_LANGUAGE[language];
}

/** « fr-CA » → « fr » (langue gérée) ; null si ce n'est ni du français ni de l'anglais. */
export function languageOfLocale(locale: string | undefined | null): AppLanguage | null {
  return parseLanguage(locale);
}

export function otherLanguage(language: AppLanguage): AppLanguage {
  return language === "fr" ? "en" : "fr";
}
