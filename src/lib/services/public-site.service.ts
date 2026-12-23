/**
 * Bendo - Public marketing site config resolver (server-side)
 *
 * DB-first resolution of the admin-owned marketing site content stored on the
 * SystemSettingsNew singleton (`publicSite`). Every public page render goes
 * through here, so it always returns a usable configuration — an unset section
 * or an unreachable database falls back to the built-in defaults rather than
 * failing the page.
 *
 * Unlike the property/storage/email config services, this one deliberately has
 * NO cross-request TTL cache.
 *
 * It used to: 60s, with /api/public-site clearing it on save. That clear never
 * arrived. Next compiles route handlers and server components into separate
 * module graphs, so the `cache` variable the PUT handler reset was a different
 * instance from the one the page render read — and in a multi-instance
 * deployment it is a different process as well. The admin flipped the master
 * switch, the API dutifully cleared its own copy, and the public pages stayed
 * up until their own TTL happened to lapse. A kill switch that takes effect
 * "within a minute, usually" is not a kill switch.
 *
 * So the row is read fresh per request and memoised only for the duration of
 * that request (see `readPerRequest`). The cost is one findOne against a
 * single-document collection — next to the listing aggregation every public
 * page already runs, it does not register.
 */

import { cache } from "react";
import connectDB from "@/lib/mongodb";
import {
  PublicSiteConfig,
  resolvePublicSiteConfig,
} from "@/lib/public-site/content";
import { withMarketplaceSwitch } from "@/lib/marketplace/policy";
import { getRequestLanguage } from "@/lib/i18n/server";
import type { AppLanguage } from "@/lib/i18n/config";

// Last value that actually came out of the database. Stale-but-real beats the
// shipped defaults when the DB is briefly unreachable, because only the real
// row knows whether the site is supposed to be switched off — the defaults say
// "on", so degrading to them would put a site the admin had taken down back on
// the internet.
// On garde la valeur BRUTE (non résolue) : elle se résout ensuite dans la langue de chaque requête.
let lastGoodRaw: { value: unknown } | null = null;

/** Uncached read — every call is a round trip. Renvoie le contenu enregistré, tel quel. */
async function readRawPublicSite(): Promise<{ value: unknown }> {
  try {
    await connectDB();
    const mongoose = (await import("mongoose")).default;
    if (mongoose.connection.readyState === 1) {
      const { default: SystemSettingsNew } = await import(
        "@/models/SystemSettingsNew"
      );
      const settings = await SystemSettingsNew.getSettings();
      const raw = { value: settings?.publicSite };
      lastGoodRaw = raw;
      return raw;
    }
  } catch (error) {
    // Degrade silently
  }
  return lastGoodRaw ?? { value: undefined };
}

async function readPublicSiteConfig(language: AppLanguage): Promise<PublicSiteConfig> {
  return resolvePublicSiteConfig((await readRawPublicSite()).value, language);
}

/**
 * Request-scoped memo. One public page render asks for the config four or five
 * times over — generateMetadata, the guard, MarketingHeader, MarketingFooter,
 * the page body — and React's cache() collapses those into a single query
 * without holding the answer past the end of the request.
 */
const readPerRequest = cache(readPublicSiteConfig);

/**
 * Resolve the active public site configuration (DB-first, built-in fallback).
 *
 * The returned object is shared by every caller within the request, so treat it
 * as read-only: resolvePublicSiteConfig() already rebuilt every string and row
 * on the way in, and mutating what comes back would corrupt the rest of the
 * render.
 *
 * Pass `force` to skip the request memo. Route handlers should always do that —
 * after a save the memo may already hold the pre-save value from earlier in the
 * same request, and cache() outside a render has no request scope to key on.
 */
export async function getPublicSiteConfig(
  force = false
): Promise<PublicSiteConfig> {
  const language = await getRequestLanguage();
  const stored = force
    ? await readPublicSiteConfig(language)
    : await readPerRequest(language);
  // Les pages de la vitrine (liste, fiche, candidature) sont coupées pour les visiteurs tant que
  // MARKETPLACE_ENABLED n'est pas activé. Rien n'est écrit en base : voir marketplace/policy.ts.
  return withMarketplaceSwitch(stored);
}

/**
 * La configuration telle que l'administrateur l'a enregistrée, SANS l'interrupteur de la vitrine.
 * Réservée aux éditeurs du tableau de bord (réponse des PUT/POST de /api/public-site) : s'ils recevaient
 * la version filtrée, un enregistrement figerait en base les pages de la vitrine comme « désactivées »
 * et elles resteraient éteintes même après avoir rallumé l'interrupteur.
 */
export async function getStoredPublicSiteConfig(): Promise<PublicSiteConfig> {
  return readPublicSiteConfig(await getRequestLanguage());
}
