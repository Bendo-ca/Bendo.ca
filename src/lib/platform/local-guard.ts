/**
 * Garde pour les outils de test : un compte de test avec l'abonnement maximal ne doit jamais exister sur un vrai serveur.
 * On n'accepte que les adresses de la machine locale (aucune variable ne permet de contourner ce contrôle).
 */
export function isLocalAppUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1" || host.endsWith(".localhost");
  } catch {
    return false;
  }
}
