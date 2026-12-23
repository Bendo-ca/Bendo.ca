"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { parseLanguage } from "@/lib/i18n/config";

const TEXT = {
  fr: {
    notFound: "Paiement introuvable",
    network: "Erreur réseau",
    declined: "Carte refusée (simulation)",
    title: "Paiement simulé",
    subtitle: "Aucun argent n’est débité.",
    succeed: "Réussir le paiement",
    decline: "Simuler un refus",
    cancel: "Annuler",
    failed: "La demande a échoué",
  },
  en: {
    notFound: "Payment not found",
    network: "Network error",
    declined: "Card declined (simulated)",
    title: "Simulated payment",
    subtitle: "No money is charged.",
    succeed: "Succeed payment",
    decline: "Simulate a decline",
    cancel: "Cancel",
    failed: "Request failed",
  },
} as const;

export interface SimulatedPayment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  successUrl: string | null;
  cancelUrl: string | null;
}

type Outcome = "success" | "declined" | "cancel";

export function SimulatedPaymentPanel({
  id,
  onResolved,
}: {
  id: string;
  onResolved: (payment: SimulatedPayment, outcome: Outcome) => void;
}) {
  const { language } = useLocalizationContext();
  const text = TEXT[parseLanguage(language) ?? "fr"];
  const [payment, setPayment] = useState<SimulatedPayment | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/payments/simulator/${id}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!active) return;
        if (response.ok) setPayment(body.data);
        else setMessage(body?.error || text.notFound);
      })
      .catch(() => active && setMessage(text.network));
    return () => {
      active = false;
    };
  }, [id]);

  const resolve = async (outcome: Outcome) => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/payments/simulator/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || text.failed);
      if (outcome === "declined") {
        setMessage(text.declined);
      } else {
        onResolved(body.data, outcome);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : text.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
        <CardDescription>
          {text.subtitle}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {payment && (
          <p className="text-3xl font-bold">
            {payment.amount.toFixed(2)} {payment.currency}
          </p>
        )}
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <Button className="w-full" disabled={!payment || busy} onClick={() => resolve("success")}>
          {text.succeed}
        </Button>
        <Button className="w-full" variant="outline" disabled={!payment || busy} onClick={() => resolve("declined")}>
          {text.decline}
        </Button>
        <Button className="w-full" variant="ghost" disabled={!payment || busy} onClick={() => resolve("cancel")}>
          {text.cancel}
        </Button>
      </CardContent>
    </Card>
  );
}
