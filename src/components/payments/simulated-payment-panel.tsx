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
        else setMessage(body?.error || "Paiement introuvable / Payment not found");
      })
      .catch(() => active && setMessage("Erreur réseau / Network error"));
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
      if (!response.ok) throw new Error(body?.error || "Request failed");
      if (outcome === "declined") {
        setMessage("Carte refusée (simulation) / Card declined (simulated)");
      } else {
        onResolved(body.data, outcome);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Paiement simulé · Simulated payment</CardTitle>
        <CardDescription>
          Aucun argent n’est débité. No money is charged.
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
          Réussir le paiement
        </Button>
        <Button className="w-full" variant="outline" disabled={!payment || busy} onClick={() => resolve("declined")}>
          Simuler un refus
        </Button>
        <Button className="w-full" variant="ghost" disabled={!payment || busy} onClick={() => resolve("cancel")}>
          Annuler
        </Button>
      </CardContent>
    </Card>
  );
}
