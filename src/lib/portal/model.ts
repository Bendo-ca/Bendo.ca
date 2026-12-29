/**
 * Portail de l'occupant (locataire, résident, étudiant, client…) pour les secteurs du moteur : règles pures et testées.
 * Aucun accès à la base ici : voir `server.ts`. L'occupant ne voit que ce qui le concerne, sous les mots de son secteur ;
 * aucun champ interne (notes, attributs, créateur, liens vers les écrans du propriétaire) ne sort d'ici.
 */
import { sectorAgreement, sectorCharge, type PortfolioAgreement, type PortfolioCharge, type SectorLookups } from "@/lib/portfolio/model";
import type { PropertySector } from "@/lib/platform/catalog";
import type { Label, RatePeriod } from "@/lib/sectors/types";

type Doc = Record<string, unknown>;

/**
 * Les fiches copiées des écrans d'origine (`legacyRef`, ou référence « legacy: » pour les frais) restent gérées et payées
 * par les écrans d'origine tant que ceux-ci existent : les montrer (et surtout les rendre payables) ici ferait payer deux fois.
 */
export function isLegacyLinked(doc: Doc): boolean {
  if (typeof doc.legacyRef === "string" && doc.legacyRef.trim() !== "") return true;
  return typeof doc.reference === "string" && doc.reference.trim().toLowerCase().startsWith("legacy:");
}

export type PortalAgreement = {
  id: string;
  organizationId: string;
  organizationName: string;
  sector: PropertySector;
  propertyName: string;
  address: string;
  spaceLabel: string;
  type: Label;
  statusDetail: Label | null;
  startDate: string | null;
  endDate: string | null;
  rateCents: number;
  ratePeriod: RatePeriod;
  status: PortfolioAgreement["status"];
};

export type PortalCharge = {
  id: string;
  organizationId: string;
  organizationName: string;
  sector: PropertySector;
  title: string;
  kind: Label;
  propertyName: string | null;
  dueDate: string | null;
  amountCents: number;
  paidCents: number;
  /** Ce qu'il reste à payer (0 si payé ou annulé). */
  remainingCents: number;
  status: PortfolioCharge["status"];
  /** Vrai si l'occupant peut le payer maintenant (montant positif à recevoir, paiements disponibles). */
  canPay: boolean;
};

export type PortalTotals = { dueCents: number; overdueCents: number; openCount: number; overdueCount: number };

export type PortalPayload = {
  agreements: PortalAgreement[];
  charges: PortalCharge[];
  totals: PortalTotals;
  /** Paiements simulés (aucun argent réel) : le seul mode offert pour l'instant. */
  paymentsSimulated: boolean;
  /** Vrai si la liste a été tronquée au plafond. */
  truncated: boolean;
};

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function remainingCents(amountCents: number, paidCents: number, status: PortalCharge["status"]): number {
  if (status === "paid" || status === "void") return 0;
  return Math.max(0, amountCents - Math.max(0, paidCents));
}

export function portalAgreement(agreement: Doc, lookups: SectorLookups, now: Date): PortalAgreement {
  const row = sectorAgreement(agreement, lookups, now);
  const property = lookups.properties.get(String(agreement.propertyId));
  const address = (property?.address ?? {}) as Doc;
  return {
    id: row.id,
    organizationId: lookups.organizationId,
    organizationName: lookups.organizationName,
    sector: lookups.sector,
    propertyName: row.propertyName,
    address: [address.street, address.city, address.province].map(str).filter(Boolean).join(", "),
    spaceLabel: row.spaceLabel,
    type: row.type,
    statusDetail: row.statusDetail,
    startDate: row.startDate,
    endDate: row.endDate,
    rateCents: row.rateCents,
    ratePeriod: row.ratePeriod,
    status: row.status,
  };
}

export function portalCharge(charge: Doc, lookups: SectorLookups, now: Date, paymentsAvailable: boolean): PortalCharge {
  const row = sectorCharge(charge, lookups, now);
  const remaining = remainingCents(row.amountCents, row.paidCents, row.status);
  return {
    id: row.id,
    organizationId: lookups.organizationId,
    organizationName: lookups.organizationName,
    sector: lookups.sector,
    title: row.title,
    kind: row.kind,
    propertyName: row.propertyName,
    dueDate: row.dueDate,
    amountCents: row.amountCents,
    paidCents: row.paidCents,
    remainingCents: remaining,
    status: row.status,
    canPay: paymentsAvailable && (row.status === "open" || row.status === "overdue") && row.amountCents > 0 && remaining > 0,
  };
}

export function portalTotals(charges: readonly PortalCharge[]): PortalTotals {
  const totals: PortalTotals = { dueCents: 0, overdueCents: 0, openCount: 0, overdueCount: 0 };
  for (const charge of charges) {
    if (charge.status === "open") {
      totals.openCount += 1;
      totals.dueCents += charge.remainingCents;
    } else if (charge.status === "overdue") {
      totals.overdueCount += 1;
      totals.dueCents += charge.remainingCents;
      totals.overdueCents += charge.remainingCents;
    }
  }
  return totals;
}

/** À payer d'abord (en retard avant à venir, plus ancien d'abord), puis les payés et annulés, du plus récent au plus ancien. */
export function sortPortalCharges(charges: readonly PortalCharge[]): PortalCharge[] {
  const rank = (charge: PortalCharge) => (charge.status === "overdue" ? 0 : charge.status === "open" ? 1 : 2);
  const time = (charge: PortalCharge) => (charge.dueDate ? new Date(charge.dueDate).getTime() : 0);
  return [...charges].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return rank(a) < 2 ? time(a) - time(b) : time(b) - time(a);
  });
}

const AGREEMENT_RANK: Record<PortalAgreement["status"], number> = { active: 0, pending: 1, ended: 2 };

/** En cours d'abord, puis à venir, puis terminés (du plus récent au plus ancien). */
export function sortPortalAgreements(agreements: readonly PortalAgreement[]): PortalAgreement[] {
  const time = (agreement: PortalAgreement) => (agreement.startDate ? new Date(agreement.startDate).getTime() : 0);
  return [...agreements].sort((a, b) => AGREEMENT_RANK[a.status] - AGREEMENT_RANK[b.status] || time(b) - time(a));
}

/** Identifiant d'un reçu de paiement simulé : lisible, impossible à confondre avec un vrai reçu. */
export function simulatedReceiptId(randomHex: string): string {
  return `sim_${randomHex}`;
}

/** Sépare « Prénom Nom » d'un occupant pour créer son compte (le prénom est le premier mot, le reste est le nom). */
export function splitPersonName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Occupant", lastName: "—" };
  if (parts.length === 1) return { firstName: parts[0].slice(0, 50), lastName: "—" };
  return { firstName: parts[0].slice(0, 50), lastName: parts.slice(1).join(" ").slice(0, 50) };
}
