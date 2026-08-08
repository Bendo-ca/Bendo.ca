import { NotificationSettingsSkeleton } from "@/components/settings/settings-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level fallback while this page's chunk loads. Without it the generic
 * settings skeleton one level up would render a four-field card, then jump to
 * this page's much taller card stack — so it mirrors the page instead.
 */
export default function NotificationSettingsLoading() {
  return (
    <div className="container mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <NotificationSettingsSkeleton />
    </div>
  );
}
