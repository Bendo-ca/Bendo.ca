"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { Loader2 } from "lucide-react";
import { useAuthorization } from "@/hooks/useAuthorization";
import { PropertyConfigurationForm } from "@/components/settings/properties/property-configuration-form";

export default function PropertyConfigurationSettingsPage() {
  const router = useRouter();
  const { status } = useSession();
  const { isAdmin } = useAuthorization();

  // Admin-only guard (matches the email/payment/storage settings pages).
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
        <h1 className="text-2xl font-semibold tracking-tight">
          Property Configuration
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure the property and unit types offered across the app, the
          amenity quick-pick catalog, and the defaults used when creating new
          units.
        </p>
      </div>

      <PropertyConfigurationForm />
    </div>
  );
}
