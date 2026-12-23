"use client";

import { ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAuthorization } from "@/hooks/useAuthorization";
import { usePaymentGatewayStatus } from "@/hooks/usePaymentGatewayStatus";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface PaymentGatewayGateProps {
  /** Gateway to require. Defaults to the active default provider (Stripe). */
  provider?: string;
  children: ReactNode;
}

/**
 * Renders its children only when an online payment gateway is configured.
 * Otherwise shows a friendly message — actionable for admins (link to
 * settings), reassuring for tenants. Wrap any Stripe `<Elements>` collection
 * form so a freshly-installed app without keys doesn't show a broken card field.
 */
export function PaymentGatewayGate({
  provider = "stripe",
  children,
}: PaymentGatewayGateProps) {
  const { t } = useLocalizationContext();
  const { loading, configured } = usePaymentGatewayStatus(provider);
  const { isAdmin } = useAuthorization();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!configured) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>{t("pages.comp.payments.PaymentGatewayGate.onlinePaymentsUnavailable")}</AlertTitle>
        <AlertDescription>
          {isAdmin
            ? t("pages.comp.payments.PaymentGatewayGate.noPaymentGatewayIsConfigured")
            : t("pages.comp.payments.PaymentGatewayGate.onlineCardPaymentsArenT")}
        </AlertDescription>
      </Alert>
    );
  }

  return <>{children}</>;
}

export default PaymentGatewayGate;
