/**
 * Bendo - État de la vitrine publique.
 *
 * Réponse publique et minuscule : le navigateur (menus, inscription, tableau de bord) demande ici si la
 * vitrine est allumée. La valeur vient de MARKETPLACE_ENABLED, lue à chaque requête sur le serveur ;
 * voir src/lib/marketplace/policy.ts.
 */

export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { marketplaceEnabled } from "@/lib/marketplace/policy";

export async function GET() {
  return NextResponse.json(
    { success: true, data: { enabled: marketplaceEnabled() } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
