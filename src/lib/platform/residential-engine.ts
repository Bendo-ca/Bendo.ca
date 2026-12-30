/**
 * Interrupteur du résidentiel dans le moteur des secteurs.
 *
 * Les propriétés résidentielles vivent encore dans leurs écrans et modèles d'origine (propriétés, baux,
 * factures, portail locataire). Le moteur « Résidentiel » (même fonctionnement que commercial, étudiant,
 * etc.) est construit à côté, ÉTEINT par défaut, pour préparer la fusion sans rien casser.
 *
 * Pour l'allumer sur un serveur de test : mettre `RESIDENTIAL_ENGINE_ENABLED=true` dans le fichier
 * d'environnement puis redémarrer. La variable est lue à chaque requête, côté serveur seulement.
 *
 * Tant qu'elle est éteinte, rien ne change : aucun espace « Résidentiel » n'est ouvert, aucune organisation
 * n'est créée automatiquement et les routes `/api/sectors/residential/...` répondent comme avant.
 */

const TRUTHY = new Set(["1", "true", "yes", "on", "oui"]);

/** Vrai seulement si `RESIDENTIAL_ENGINE_ENABLED` vaut explicitement true/1/yes/on/oui (casse et espaces ignorés). */
export function residentialEngineEnabled(): boolean {
  const raw = process.env.RESIDENTIAL_ENGINE_ENABLED;
  return Boolean(raw) && TRUTHY.has(raw!.trim().toLowerCase());
}
