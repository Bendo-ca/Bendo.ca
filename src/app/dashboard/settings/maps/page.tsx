"use client";

/**
 * Bendo - Settings -> Maps
 *
 * One of two entry points to the same form; the other is the public site
 * module's settings screen. Maps are not public-site-only config — the same
 * provider drives the address search in the property form — so an admin must
 * be able to find it from either module.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { Loader2 } from "lucide-react";
import { useAuthorization } from "@/hooks/useAuthorization";
import { MapsSettingsForm } from "@/components/settings/maps/maps-settings-form";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function MapsSettingsPage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const { status } = useSession();
  const { isAdmin } = useAuthorization();

  // Admin-only guard (matches the storage/email/payment settings pages).
  useEffect(() => {
    if (status === "authenticated" && !isAdmin) {
      router.replace("/dashboard/settings/profile");
    }
  }, [status, isAdmin, router]);

  if (status === "loading" || (status === "authenticated" && !isAdmin)) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.settings.maps")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("pages.dash.settings.maps.chooseWhichProviderRendersThe")}
        </p>
      </div>

      <MapsSettingsForm />
    </div>
  );
}
