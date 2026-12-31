/**
 * Bendo - Garde des routes de semis (données d'exemple)
 *
 * Les routes /api/seed/* écrivent (et, pour les factures, EFFACENT) des données dans la vraie base :
 * la suppression retire toute facture numérotée « INV-2024-… », une numérotation que l'application utilise aussi pour
 * de vraies factures. Aucun écran ni script ne les appelle. Elles restent donc éteintes, sauf si la personne responsable
 * de l'installation les allume exprès avec ALLOW_SEED_ROUTES=true (jamais sur un vrai serveur).
 */
export function seedRoutesEnabled(): boolean {
  return process.env.ALLOW_SEED_ROUTES === "true";
}
