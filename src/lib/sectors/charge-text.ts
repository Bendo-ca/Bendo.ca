/**
 * Bendo - Texte d'un frais dans la langue de la personne
 *
 * La facturation automatique écrit la description d'un frais dans les deux langues : « Loyer / Rent 2026-12 ».
 * À l'écran on n'en montre qu'une, selon la langue choisie. Sans cette forme exacte (texte écrit à la main), rien ne change.
 */
import type { Label, Lang } from "./types";

export function localizedChargeDescription(description: string, kind: Label | undefined, lang: Lang): string {
  if (!kind) return description;
  const both = `${kind.fr} / ${kind.en}`;
  return description.startsWith(both) ? `${kind[lang]}${description.slice(both.length)}` : description;
}
