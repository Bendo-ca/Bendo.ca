/**
 * Bendo - Traduction côté serveur
 *
 * Pour les composants serveur, les routes API et les courriels. Les composants clients, eux, passent
 * par `useLocalizationContext().t` (même catalogue : src/locales).
 */

import { cookies } from "next/headers";
import { translations } from "@/locales";
import {
  AppLanguage,
  LANGUAGE_COOKIE,
  resolveLanguage,
} from "@/lib/i18n/config";

export type ServerTranslate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/** Langue de la requête en cours (cookie `bendo-lang`, sinon français). */
export async function getRequestLanguage(): Promise<AppLanguage> {
  try {
    const store = await cookies();
    return resolveLanguage(store.get(LANGUAGE_COOKIE)?.value);
  } catch {
    // Hors requête (génération statique, script) : la langue par défaut.
    return resolveLanguage(undefined);
  }
}

export function translate(
  language: AppLanguage,
  key: string,
  values?: Record<string, string | number>
): string {
  const entry = translations[key];
  const base = entry?.[language] ?? entry?.en ?? key;
  if (!values) return base;
  return Object.entries(values).reduce(
    (text, [token, value]) => text.split(`{${token}}`).join(String(value)),
    base
  );
}

/** Fonction `t` liée à une langue (celle de la requête par défaut). */
export async function getServerT(language?: AppLanguage): Promise<{
  t: ServerTranslate;
  language: AppLanguage;
}> {
  const lang = language ?? (await getRequestLanguage());
  return { t: (key, values) => translate(lang, key, values), language: lang };
}
