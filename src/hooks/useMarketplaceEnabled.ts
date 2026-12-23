"use client";

import { useEffect, useState } from "react";

/**
 * Dit si la vitrine publique est allumée (MARKETPLACE_ENABLED côté serveur).
 *
 * Tant que la réponse n'est pas arrivée, ou si la requête échoue, la vitrine est considérée éteinte :
 * c'est le réglage par défaut, et on évite de faire clignoter des liens vers des pages fermées.
 * La réponse est gardée en mémoire pour la durée de l'onglet, une seule requête suffit.
 */
let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

function loadMarketplaceEnabled(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  inflight ??= fetch("/api/marketplace/status", { cache: "no-store" })
    .then((response) => response.json())
    .then((payload) => {
      cached = payload?.data?.enabled === true;
      return cached;
    })
    .catch(() => false)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useMarketplaceEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(cached ?? false);

  useEffect(() => {
    let active = true;
    loadMarketplaceEnabled().then((value) => {
      if (active) setEnabled(value);
    });
    return () => {
      active = false;
    };
  }, []);

  return enabled;
}
