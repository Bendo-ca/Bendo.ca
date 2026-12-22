/**
 * Règles du Québec appliquées par défaut à toute la plateforme.
 *
 * Au Québec, un locateur ne peut exiger aucune somme d'argent autre que le loyer : ni dépôt de
 * garantie, ni dépôt pour animaux, ni clés (art. 1904 C.c.Q.), et une clause de frais de retard
 * ou de pénalité n'est pas applicable (le recours est l'intérêt légal, réclamé devant le Tribunal
 * administratif du logement). Ces règles sont d'ordre public : un bail ne peut y déroger.
 *
 * Tant que `NEXT_PUBLIC_LEGAL_JURISDICTION` n'est pas réglée sur "none", la plateforme :
 *   - ramène à 0 tout dépôt (garantie, animaux) et tout frais de retard à l'écriture (schémas de
 *     validation) ;
 *   - ignore ces montants à la lecture (anciennes données) : aucune facture de dépôt, aucun frais
 *     de retard n'est créé ;
 *   - masque les champs correspondants dans les formulaires.
 *
 * Le réglage est public (NEXT_PUBLIC_) parce que les formulaires du navigateur s'y fient aussi ;
 * comme toutes les variables NEXT_PUBLIC_, sa valeur est figée à la compilation de l'image.
 * "none" sert aux essais hors Québec et aux tests ; ne jamais l'utiliser pour de vrais baux québécois.
 *
 * Information générale, pas un avis juridique : à faire valider par un juriste.
 */

export type LegalJurisdiction = "quebec" | "none";

export function legalJurisdiction(): LegalJurisdiction {
  // Accès littéral : Next.js ne remplace que `process.env.NEXT_PUBLIC_X` écrit tel quel.
  const raw = process.env.NEXT_PUBLIC_LEGAL_JURISDICTION;
  return raw && raw.trim().toLowerCase() === "none" ? "none" : "quebec";
}

export function isQuebecRules(): boolean {
  return legalJurisdiction() === "quebec";
}

/** Dépôt de garantie, dépôt pour animaux, dépôt de clés : interdits au Québec. */
export function securityDepositsAllowed(): boolean {
  return !isQuebecRules();
}

/** Frais de retard et pénalités : non applicables au Québec. */
export function lateFeesAllowed(): boolean {
  return !isQuebecRules();
}

/** Valeur à enregistrer pour un dépôt : toujours 0 sous les règles du Québec. */
export function depositAmountAllowed(amount: number): number {
  return securityDepositsAllowed() ? amount : 0;
}

/** Valeur à enregistrer pour des frais de retard : toujours 0 sous les règles du Québec. */
export function lateFeeAmountAllowed(amount: number): number {
  return lateFeesAllowed() ? amount : 0;
}

/**
 * Version du texte des conditions et de la politique de confidentialité au moment où une personne
 * les accepte. À changer chaque fois que ces textes changent de façon importante : cela permet de
 * savoir à quelle version chaque compte a consenti.
 */
export const LEGAL_TEXT_VERSION = "2026-12";

export const DEPOSIT_NOT_ALLOWED_MESSAGE =
  "Au Québec, un locateur ne peut exiger aucun dépôt (garantie, animaux, clés) : seul le loyer peut être demandé, et au plus le premier terme d'avance (art. 1904 C.c.Q.).";

export const LATE_FEE_NOT_ALLOWED_MESSAGE =
  "Au Québec, les frais de retard et les pénalités ne sont pas applicables. En cas de retard, le recours est l'intérêt légal, réclamé devant le Tribunal administratif du logement.";

export class QuebecRuleError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "QuebecRuleError";
  }
}
