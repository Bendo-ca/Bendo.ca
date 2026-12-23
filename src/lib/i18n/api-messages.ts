/**
 * Bendo - Messages d'erreur renvoyés par l'API
 *
 * Les routes API répondent en anglais (`{ error: "Invalid or expired reset token" }`). Plutôt que de
 * traduire chaque route, le client cherche dans le catalogue une clé `apiError.<message exact>` :
 * trouvée, elle donne le message dans la langue de la personne ; sinon le message d'origine s'affiche
 * tel quel. Ajouter une traduction = ajouter une ligne dans `errors.json` (en et fr), sans toucher au code.
 */

type TranslateFn = (key: string, options?: { defaultValue?: string; [token: string]: unknown }) => string;

export function apiMessageKey(message: string): string {
  return `apiError.${message}`;
}

export function tApi(t: TranslateFn, message: unknown, fallback?: string): string {
  if (typeof message !== "string" || !message.trim()) return fallback ?? "";
  const text = message.trim();
  return t(apiMessageKey(text), { defaultValue: text });
}
