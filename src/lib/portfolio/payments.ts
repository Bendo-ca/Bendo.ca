/**
 * Encaissements par date de paiement : ce qui a été reçu dans une période, quelle que soit l'échéance du frais.
 * Fichier « pur » : le serveur lui donne des frais déjà filtrés par organisation, rôle et immeubles assignés.
 *
 * Le rapport par secteur répond à « combien de ce que j'ai facturé est payé ? » ; celui-ci répond à « combien est entré ? ».
 */
import type { PropertySector } from "@/lib/platform/catalog";
import { chargePayments, PAYMENT_METHOD_LABELS, type PaymentMethod, type PaymentSource } from "@/lib/sectors/charge-payments";
import { localizedChargeDescription } from "@/lib/sectors/charge-text";
import { pick, type Label, type Lang } from "@/lib/sectors/types";
import { csvCell, csvCents, type DateRange } from "./reports";

export type PaymentRow = {
  key: string;
  sector: PropertySector;
  organizationName: string;
  day: string;
  amountCents: number;
  title: string;
  kind: Label;
  partyName: string | null;
  propertyName: string | null;
  method: PaymentMethod | null;
  source: PaymentSource;
};

export type PaymentChargeInput = {
  charge: Record<string, unknown>;
  sector: PropertySector;
  organizationName: string;
  kind: Label;
  partyName: string | null;
  propertyName: string | null;
};

export type PaymentsReport = {
  rows: PaymentRow[];
  totalCents: number;
  bySector: Array<{ sector: PropertySector; count: number; totalCents: number }>;
  /** Paiements dont la date n'a jamais été enregistrée : signalés à part, jamais rangés dans une période au hasard. */
  undated: { count: number; totalCents: number };
};

export function buildPayments(charges: readonly PaymentChargeInput[], range: DateRange): PaymentsReport {
  const rows: PaymentRow[] = [];
  const undated = { count: 0, totalCents: 0 };
  for (const input of charges) {
    const id = String(input.charge._id ?? "");
    chargePayments(input.charge).forEach((payment, index) => {
      if (payment.day === null) {
        undated.count += 1;
        undated.totalCents += payment.amountCents;
        return;
      }
      if (payment.day < range.from || payment.day >= range.to) return;
      rows.push({
        key: `${id}:${index}`,
        sector: input.sector,
        organizationName: input.organizationName,
        day: payment.day,
        amountCents: payment.amountCents,
        title: String(input.charge.description ?? ""),
        kind: input.kind,
        partyName: input.partyName,
        propertyName: input.propertyName,
        method: payment.method,
        source: payment.source,
      });
    });
  }
  rows.sort((a, b) => b.day.localeCompare(a.day) || a.key.localeCompare(b.key));
  const sectors = new Map<PropertySector, { count: number; totalCents: number }>();
  for (const row of rows) {
    const entry = sectors.get(row.sector) ?? { count: 0, totalCents: 0 };
    entry.count += 1;
    entry.totalCents += row.amountCents;
    sectors.set(row.sector, entry);
  }
  return {
    rows,
    totalCents: rows.reduce((sum, row) => sum + row.amountCents, 0),
    bySector: [...sectors.entries()].map(([sector, entry]) => ({ sector, ...entry })).sort((a, b) => b.totalCents - a.totalCents || a.sector.localeCompare(b.sector)),
    undated,
  };
}

/** Mode affiché : celui choisi, sinon la provenance du paiement. */
export function paymentMethodText(row: Pick<PaymentRow, "method" | "source">, lang: Lang): string {
  if (row.method) return pick(PAYMENT_METHOD_LABELS[row.method], lang);
  if (row.source === "portal") return lang === "fr" ? "Portail (simulé)" : "Portal (simulated)";
  return "—";
}

export function paymentsToCsv(report: PaymentsReport, sectorName: (sector: PropertySector) => string, lang: Lang): string {
  const header = lang === "fr"
    ? ["Date du paiement", "Secteur", "Immeuble", "Occupant", "Description", "Mode", "Montant ($)"]
    : ["Payment date", "Sector", "Property", "Occupant", "Description", "Method", "Amount ($)"];
  const lines = report.rows.map((row) =>
    [row.day, csvCell(sectorName(row.sector)), csvCell(row.propertyName ?? ""), csvCell(row.partyName ?? ""), csvCell(localizedChargeDescription(row.title, row.kind, lang)), csvCell(paymentMethodText(row, lang)), csvCents(row.amountCents)].join(";"),
  );
  return `\ufeff${[header.join(";"), ...lines, ["Total", "", "", "", "", "", csvCents(report.totalCents)].join(";")].join("\r\n")}\r\n`;
}
