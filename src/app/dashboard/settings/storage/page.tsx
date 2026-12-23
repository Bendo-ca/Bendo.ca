"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { Loader2, HardDrive, Images } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAuthorization } from "@/hooks/useAuthorization";
import { StorageSettingsForm } from "@/components/settings/storage/storage-settings-form";
import { MediaLibrary } from "@/components/settings/storage/media-library";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function StorageSettingsPage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const { status } = useSession();
  const { isAdmin } = useAuthorization();

  // Admin-only guard (matches the email/payment settings pages).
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
          {t("nav.settings.storage")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("pages.dash.settings.storage.chooseWhereUploadedFilesAre")}
        </p>
      </div>

      <Tabs defaultValue="storage" className="space-y-6">
        <TabsList>
          <TabsTrigger value="storage">
            <HardDrive className="mr-2 h-4 w-4" /> {" "}{t("properties.amenities.items.storage")}
          </TabsTrigger>
          <TabsTrigger value="media">
            <Images className="mr-2 h-4 w-4" /> {" "}{t("pages.dash.settings.storage.mediaLibrary")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="storage" className="space-y-6">
          <StorageSettingsForm />
        </TabsContent>

        <TabsContent value="media" className="space-y-6">
          <MediaLibrary />
        </TabsContent>
      </Tabs>
    </div>
  );
}
