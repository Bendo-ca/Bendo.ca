"use client";

/**
 * Encaisser un paiement sur un frais : montant (le solde par défaut), date et mode. Le serveur ajoute le paiement à ce qui
 * est déjà payé et l'inscrit au journal ; il refuse un montant plus grand que le solde ou une date future.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { todayInQuebec } from "@/lib/portfolio/reports";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/sectors/charge-payments";
import { CHARGE_PAYMENT_CORE } from "@/lib/sectors/core-fields";
import { pick, type Lang } from "@/lib/sectors/types";
import { FieldInput, UI, errorText, money, sectorApi, t, toApiValue } from "./sector-ui";

type Props = {
  sector: string;
  charge: { id: string; title: string; amountCents: number; paidCents: number };
  lang: Lang;
  onClose: () => void;
  onSaved: () => void;
};

export function PaymentDialog({ sector, charge, lang, onClose, onSaved }: Props) {
  const fr = lang === "fr";
  const remaining = Math.max(0, charge.amountCents - charge.paidCents);
  const [values, setValues] = useState<Record<string, unknown>>(() => ({ paymentCents: (remaining / 100).toFixed(2), paymentDate: todayInQuebec(new Date()) }));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const body: Record<string, unknown> = {};
    for (const field of CHARGE_PAYMENT_CORE) {
      const value = toApiValue(field, values[field.key]);
      if (value !== undefined) body[field.key] = value;
      else if (field.required) {
        setError(fr ? "Entrez le montant et la date du paiement." : "Enter the payment amount and date.");
        return;
      }
    }
    setSaving(true);
    setError(null);
    const result = await sectorApi("PUT", `/api/sectors/${sector}/charges/${charge.id}`, body);
    setSaving(false);
    if (!result.ok) {
      setError(errorText(result, lang));
      return;
    }
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-lg" data-payment-dialog>
        <DialogHeader>
          <DialogTitle>{fr ? "Encaisser un paiement" : "Record a payment"}</DialogTitle>
          <DialogDescription>
            {charge.title} — {fr ? "reste à payer" : "left to pay"} : {money(remaining, lang)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {CHARGE_PAYMENT_CORE.map((field) => (
            <FieldInput
              key={field.key}
              def={field}
              value={values[field.key]}
              onChange={(value) => setValues({ ...values, [field.key]: value })}
              lang={lang}
              labelOf={(id) => pick(PAYMENT_METHOD_LABELS[id as PaymentMethod], lang)}
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {fr ? "Ceci note un paiement déjà reçu : aucun argent n'est déplacé." : "This records a payment you already received: no money is moved."}
        </p>
        {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t(UI.cancel, lang)}</Button>
          <Button disabled={saving} onClick={() => void submit()}>{fr ? "Encaisser" : "Record"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
