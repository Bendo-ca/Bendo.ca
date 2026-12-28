import { Invoice, Lease, Property } from "@/models";
import { InvoiceStatus, LeaseStatus } from "@/types";
import { ownerPropertyFilter } from "@/lib/owner-scope";
import { summarizeResidential, type ResidentialSummary } from "./residential-summary";

/** Au-delà de ce nombre de factures ouvertes, le résumé le signale au lieu de charger sans limite. */
const INVOICE_LIMIT = 20000;
const PROPERTY_LIMIT = 5000;

type Viewer = Parameters<typeof ownerPropertyFilter>[0];

/**
 * Résumé du résidentiel d'origine pour la personne connectée. Même règle d'isolation que l'ancien tableau de bord :
 * l'administrateur voit tout, un propriétaire ne voit que les propriétés dont il est propriétaire ou gestionnaire.
 */
export async function loadResidentialSummary(user: Viewer, now = new Date()): Promise<ResidentialSummary & { truncated: boolean }> {
  const ownProperty = ownerPropertyFilter(user);
  const ownPropertyId = ownerPropertyFilter(user, "_id");
  const inThirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [properties, activeLeases, expiringLeases, openInvoices] = await Promise.all([
    Property.find({ deletedAt: null, ...ownPropertyId }).select("totalUnits units isMultiUnit").limit(PROPERTY_LIMIT).lean(),
    Lease.countDocuments({ status: LeaseStatus.ACTIVE, deletedAt: null, ...ownProperty }),
    Lease.countDocuments({ status: LeaseStatus.ACTIVE, deletedAt: null, endDate: { $gte: now, $lte: inThirtyDays }, ...ownProperty }),
    Invoice.find({ deletedAt: null, status: { $ne: InvoiceStatus.CANCELLED }, balanceRemaining: { $gt: 0 }, ...ownProperty })
      .select("balanceRemaining dueDate")
      .limit(INVOICE_LIMIT)
      .lean(),
  ]);

  return {
    ...summarizeResidential({ properties: properties as never[], activeLeases, expiringLeases, openInvoices: openInvoices as never[], now }),
    truncated: properties.length >= PROPERTY_LIMIT || openInvoices.length >= INVOICE_LIMIT,
  };
}
