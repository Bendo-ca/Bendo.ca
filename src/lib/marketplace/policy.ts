/**
 * Interrupteur de la vitrine publique (« marketplace »).
 *
 * Bendo est d'abord un logiciel de gestion locative. La vitrine publique (liste d'annonces, fiche d'un
 * logement, candidature en ligne d'un locataire, approbation des annonces par l'administrateur) est un
 * module à part, ÉTEINT par défaut.
 *
 * Pour le rallumer : mettre `MARKETPLACE_ENABLED=true` dans le fichier d'environnement du serveur
 * (`.env.production`) puis redémarrer l'application. Aucune recompilation n'est nécessaire : la
 * variable est lue à chaque requête, côté serveur seulement (elle n'est donc volontairement pas en
 * `NEXT_PUBLIC_`). Le navigateur l'apprend par `/api/marketplace/status`.
 *
 * Tant qu'elle est éteinte :
 *   - les pages publiques d'annonces et de candidature répondent comme une page désactivée
 *     (redirection vers la connexion), et l'API de candidature publique répond 404 ;
 *   - la page d'accueil, l'inscription et les menus n'y font plus référence ;
 *   - l'administrateur n'est plus averti des propriétés à approuver ;
 *   - les propriétés créées par les propriétaires restent « en attente » en arrière-plan : si la vitrine
 *     est rallumée, rien ne devient public sans que l'administrateur l'ait approuvé.
 *
 * Le propriétaire n'a pas besoin de la vitrine pour travailler : il invite ses locataires par courriel
 * (`POST /api/tenants/invite`) ou les crée lui-même, puis établit le bail.
 */

import type { PublicSiteConfig } from "@/lib/public-site/content";

const TRUTHY = new Set(["1", "true", "yes", "on", "oui"]);

/** Vrai seulement si `MARKETPLACE_ENABLED` vaut explicitement true/1/yes/on/oui (casse et espaces ignorés). */
export function marketplaceEnabled(): boolean {
  const raw = process.env.MARKETPLACE_ENABLED;
  return Boolean(raw) && TRUTHY.has(raw!.trim().toLowerCase());
}

/**
 * Les annonces de démonstration (fausses adresses, fausses photos) ne servent qu'au développement.
 * Sur un serveur de production, une vitrine sans annonce réelle reste vide : elle n'affiche jamais de
 * logements qui n'existent pas.
 */
export function demoListingsAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

/** Message de l'API publique de candidature quand la vitrine est fermée. */
export const MARKETPLACE_CLOSED_MESSAGE =
  "Online applications are not available. Please contact the landlord directly.";

/** Pages publiques qui n'existent que grâce à la vitrine. */
export const MARKETPLACE_PAGE_KEYS = ["properties", "propertyDetail"] as const;

/**
 * La configuration du site public telle que les visiteurs la voient : les pages de la vitrine sont
 * coupées si la vitrine est éteinte. N'écrit rien en base : la configuration de l'administrateur reste
 * intacte, et rallumer l'interrupteur rend les pages comme il les avait réglées.
 */
export function withMarketplaceSwitch(
  config: PublicSiteConfig,
  enabled: boolean = marketplaceEnabled(),
): PublicSiteConfig {
  if (enabled) return config;
  return {
    ...config,
    pages: {
      ...config.pages,
      properties: { enabled: false },
      propertyDetail: { enabled: false },
    },
  };
}
