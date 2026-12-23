"use client";

import { Bell, BellOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePushNotifications } from "@/hooks/usePushNotifications";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export function PushToggle() {
  const { t } = useLocalizationContext();
  const { status, busy, subscribe, unsubscribe } = usePushNotifications();

  if (status === "unsupported") {
    return (
      <p className="text-xs text-muted-foreground">
        {t("pages.comp.notifications.pushToggle.pushNotificationsArenTAvailable")}
      </p>
    );
  }

  if (status === "loading") {
    return (
      <Button variant="outline" size="sm" disabled>
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
        {t("pages.comp.notifications.pushToggle.checking")}
      </Button>
    );
  }

  if (status === "denied") {
    return (
      <p className="text-xs text-muted-foreground">
        {t("pages.comp.notifications.pushToggle.notificationsAreBlockedEnableThem")}
      </p>
    );
  }

  if (status === "granted-subscribed") {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => void unsubscribe()}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
        ) : (
          <BellOff className="mr-2 h-3.5 w-3.5" />
        )}
        {t("pages.comp.notifications.pushToggle.disablePush")}
      </Button>
    );
  }

  return (
    <Button size="sm" onClick={() => void subscribe()} disabled={busy}>
      {busy ? (
        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
      ) : (
        <Bell className="mr-2 h-3.5 w-3.5" />
      )}
      {t("pages.comp.notifications.pushToggle.enablePushNotifications")}
    </Button>
  );
}
