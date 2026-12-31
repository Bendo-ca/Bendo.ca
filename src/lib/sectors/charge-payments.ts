/**
 * Journal des paiements d'un frais du moteur.
 *
 * Fichier « pur » (ni base de données, ni React). Chaque mouvement est une ligne ajoutée au frais (`payments`) dans la même
 * écriture que son nouveau solde : les deux ne peuvent pas se contredire. Rien n'est jamais effacé ni réécrit : corriger un
 * paiement ajoute une ligne négative.
 *
 * Invariant après toute écriture : la somme des lignes = `settledCents(frais)`.
 * Les frais payés avant l'arrivée du journal n'ont aucune ligne : `chargePayments` en déduit une à la lecture (aucune
 * migration), et la première écriture suivante l'inscrit comme ligne d'ouverture (`source: "opening"`).
 */
import type { Label } from "./types";

export const PAYMENT_METHODS = ["transfer", "preauthorized", "cheque", "cash", "card", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, Label> = {
  transfer: { fr: "Virement", en: "Transfer" },
  preauthorized: { fr: "Prélèvement préautorisé", en: "Pre-authorized debit" },
  cheque: { fr: "Chèque", en: "Cheque" },
  cash: { fr: "Comptant", en: "Cash" },
  card: { fr: "Carte", en: "Card" },
  other: { fr: "Autre", en: "Other" },
};

/** manual : inscrit par l'équipe ; portal : payé par l'occupant (simulé) ; opening : solde déjà payé avant le journal. */
export type PaymentSource = "manual" | "portal" | "opening";

export type ChargePayment = {
  /** Signé : négatif pour une correction ou un remboursement versé. */
  amountCents: number;
  /** Jour du paiement (minuit UTC, comme toutes les dates sans heure du moteur) ; absent quand il n'est pas connu. */
  paidOn?: Date;
  recordedAt: Date;
  recordedBy: string;
  source: PaymentSource;
  method?: PaymentMethod;
};

type ChargeDoc = Record<string, unknown>;

const cents = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0);

/** Argent réellement passé pour ce frais : positif reçu, négatif versé (remboursement réglé). Un ajustement n'est pas un paiement. */
export function settledCents(charge: ChargeDoc): number {
  if (charge.status === "void") return 0;
  const amount = cents(charge.amountCents);
  if (charge.status !== "paid") return cents(charge.paidCents);
  return amount > 0 || charge.kind === "refund" ? amount : 0;
}

export function dayUtc(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** Jour (AAAA-MM-JJ) d'une date enregistrée : une date sans heure reste telle quelle, un instant est lu à l'heure du Québec. */
export function recordedDay(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  if (date.getTime() % 86_400_000 === 0) return date.toISOString().slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const journalOf = (charge: ChargeDoc): ChargeDoc[] => (Array.isArray(charge.payments) ? (charge.payments as ChargeDoc[]) : []);

export type PaymentLineLite = { amountCents: number; day: string | null; method: PaymentMethod | null; source: PaymentSource };

/** Lignes à montrer pour un frais, y compris celle déduite pour un frais payé avant le journal (sans date si elle est inconnue). */
export function chargePayments(charge: ChargeDoc): PaymentLineLite[] {
  const journal = journalOf(charge);
  if (journal.length === 0) {
    const settled = settledCents(charge);
    return settled === 0 ? [] : [{ amountCents: settled, day: recordedDay(charge.paidAt), method: null, source: "opening" }];
  }
  return journal.map((entry) => ({
    amountCents: cents(entry.amountCents),
    day: recordedDay(entry.paidOn),
    method: (PAYMENT_METHODS as readonly unknown[]).includes(entry.method) ? (entry.method as PaymentMethod) : null,
    source: entry.source === "portal" || entry.source === "opening" ? entry.source : "manual",
  }));
}

type EntryInput = { day: string; now: Date; userId: string; source: "manual" | "portal"; method?: PaymentMethod };

/** Lignes à ajouter au journal quand le frais passe de `before` à `after` (ligne d'ouverture comprise au besoin). */
export function journalEntries(before: ChargeDoc, after: ChargeDoc, input: EntryInput): ChargePayment[] {
  const was = settledCents(before);
  const delta = settledCents(after) - was;
  if (delta === 0) return [];
  const entries: ChargePayment[] = [];
  if (was !== 0 && journalOf(before).length === 0) {
    const day = recordedDay(before.paidAt);
    entries.push({ amountCents: was, ...(day ? { paidOn: dayUtc(day) } : {}), recordedAt: input.now, recordedBy: input.userId, source: "opening" });
  }
  entries.push({ amountCents: delta, paidOn: dayUtc(input.day), recordedAt: input.now, recordedBy: input.userId, source: input.source, ...(input.method ? { method: input.method } : {}) });
  return entries;
}

export type ChargePaymentInput = {
  status?: "pending" | "paid" | "void";
  /** Nouveau total payé (correction). */
  paidCents?: number;
  /** Paiement qui s'ajoute à ce qui est déjà payé. */
  paymentCents?: number;
  paymentDate?: string;
  paymentMethod?: PaymentMethod;
};

export type ChargePaymentPlan =
  | { ok: true; set: { status?: string; paidCents?: number; paidAt?: Date }; clearPaidAt: boolean; entries: ChargePayment[] }
  | { ok: false; status: number; code: string };

/**
 * Effet d'une modification sur le solde et le journal. Une valeur identique à l'actuelle n'est pas un changement : renvoyer
 * « payé » en corrigeant une description ne touche ni la date de paiement ni le journal.
 */
export function planChargePayment(charge: ChargeDoc, input: ChargePaymentInput, context: { today: string; now: Date; userId: string }): ChargePaymentPlan {
  const amount = cents(charge.amountCents);
  const full = Math.max(0, amount);
  const wasPaid = charge.status === "paid";
  const paidBefore = wasPaid ? full : cents(charge.paidCents);
  const unchanged: ChargePaymentPlan = { ok: true, set: {}, clearPaidAt: false, entries: [] };
  const statusChanged = input.status !== undefined && input.status !== charge.status;

  const day = input.paymentDate ?? context.today;
  if (day > context.today) return { ok: false, status: 400, code: "payment_in_future" };

  let status: "pending" | "paid";
  let paid: number;
  if (input.paymentCents !== undefined) {
    if (input.status === "void" || wasPaid || amount <= 0) return { ok: false, status: 409, code: "nothing_to_pay" };
    if (input.paymentCents <= 0) return { ok: false, status: 400, code: "payment_invalid" };
    if (paidBefore + input.paymentCents > full) return { ok: false, status: 409, code: "payment_exceeds_balance" };
    paid = paidBefore + input.paymentCents;
    status = paid === full ? "paid" : "pending";
  } else if (input.status === "void") {
    if (wasPaid || paidBefore > 0) return { ok: false, status: 409, code: "refund_required" };
    return { ok: true, set: { status: "void" }, clearPaidAt: false, entries: [] };
  } else if (statusChanged && input.status === "paid") {
    status = "paid";
    paid = full;
  } else {
    const paidChanged = input.paidCents !== undefined && input.paidCents !== cents(charge.paidCents);
    if (!statusChanged && !paidChanged) return unchanged;
    // Un total qui dépasse le montant solde le frais, sans le dépasser. Rouvrir sans préciser de total remet le payé à zéro.
    paid = paidChanged ? Math.min(input.paidCents as number, full) : 0;
    status = amount > 0 && paid >= amount ? "paid" : "pending";
  }

  const becomesPaid = status === "paid" && !wasPaid;
  const entries = journalEntries(charge, { ...charge, status, paidCents: paid }, { day, now: context.now, userId: context.userId, source: "manual", method: input.paymentMethod });
  return {
    ok: true,
    set: { status, paidCents: paid, ...(becomesPaid ? { paidAt: dayUtc(day) } : {}) },
    clearPaidAt: status === "pending" && charge.paidAt !== undefined && charge.paidAt !== null,
    entries,
  };
}
