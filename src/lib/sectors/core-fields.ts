/**
 * Champs communs à tous les secteurs (nom, code, dates, montants…), avec leurs libellés.
 * Le serveur s'en sert pour valider, le navigateur pour construire les formulaires : une seule définition.
 */
import { SPACE_STATUS_IDS } from "./space-statuses";
import { PAYMENT_METHODS } from "./charge-payments";
import { f } from "./profiles/helpers";
import type { FieldDef, SectorProfile } from "./types";

const text = (key: string, fr: string, en: string, max: number, required = false) => f(key, "text", fr, en, { maxLength: max, required });

export const PROPERTY_CORE: readonly FieldDef[] = [
  text("name", "Nom", "Name", 160, true),
  text("code", "Code", "Code", 40),
  f("areaSqft", "number", "Superficie (pi²)", "Area (sq ft)", { min: 0 }),
  text("street", "Adresse", "Street address", 200),
  text("city", "Ville", "City", 100),
  text("province", "Province", "Province", 100),
  text("postalCode", "Code postal", "Postal code", 20),
  text("country", "Pays (code à 2 lettres)", "Country (2-letter code)", 2),
];

export const PARTY_CORE_BASE: readonly FieldDef[] = [
  text("name", "Nom", "Name", 160, true),
  f("email", "email", "Courriel", "Email"),
  f("phone", "phone", "Téléphone", "Phone"),
];

export function partyCore(profile: SectorProfile): FieldDef[] {
  return [f("kind", "select", "Type", "Type", { required: true, options: profile.partyKinds.map((kind) => kind.id) }), ...PARTY_CORE_BASE];
}

export function spaceCore(profile: SectorProfile): FieldDef[] {
  return [
    text("code", "Code", "Code", 40, true),
    f("spaceType", "select", "Type", "Type", { required: true, options: profile.spaceTypes.map((type) => type.id) }),
    f("areaSqft", "number", "Superficie (pi²)", "Area (sq ft)", { min: 0 }),
    f("capacity", "number", profile.capacityIsBeds ? "Nombre de lits" : "Capacité", profile.capacityIsBeds ? "Number of beds" : "Capacity", { min: 1, max: 1000 }),
    f("listRateCents", "money", "Tarif affiché ($)", "List rate ($)"),
    ...(profile.ratePeriods.length > 1 ? [f("ratePeriod", "select", "Période du tarif", "Rate period", { options: profile.ratePeriods })] : []),
    f("status", "select", "Statut (suit les ententes ; seuls Maintenance et Hors service se choisissent)", "Status (follows agreements; only Maintenance and Offline are your choice)", { options: SPACE_STATUS_IDS }),
  ];
}

export function agreementCore(profile: SectorProfile): FieldDef[] {
  return [
    f("agreementType", "select", "Type", "Type", { required: true, options: profile.agreementTypes.map((type) => type.id) }),
    f("status", "select", "Statut", "Status", { options: profile.agreementStatuses.map((status) => status.id) }),
    f("startDate", "date", "Début", "Start", { required: true }),
    f("endDate", "date", "Fin", "End", { required: profile.agreementRequiresEnd }),
    f("rateCents", "money", "Tarif ($)", "Rate ($)"),
    ...(profile.ratePeriods.length > 1 ? [f("ratePeriod", "select", "Période du tarif", "Rate period", { options: profile.ratePeriods })] : []),
    f("depositCents", "money", "Dépôt ($)", "Deposit ($)"),
    text("partyName", "Nom de l'occupant", "Occupant name", 160),
    f("notes", "longtext", "Notes", "Notes", { maxLength: 4000 }),
  ];
}

export function chargeCreateCore(profile: SectorProfile): FieldDef[] {
  return [
    f("kind", "select", "Type de frais", "Charge type", { required: true, options: profile.chargeKinds.map((kind) => kind.id) }),
    text("description", "Description", "Description", 300, true),
    f("dueDate", "date", "Échéance", "Due date", { required: true }),
    text("reference", "Référence", "Reference", 120),
  ];
}

export const CHARGE_EDIT_CORE: readonly FieldDef[] = [
  text("description", "Description", "Description", 300),
  f("dueDate", "date", "Échéance", "Due date"),
  f("status", "select", "Statut", "Status", { options: ["pending", "paid", "void"] }),
  f("paidCents", "money", "Montant payé ($)", "Amount paid ($)"),
];

/** Encaisser un paiement : s'ajoute à ce qui est déjà payé et s'inscrit au journal (voir charge-payments.ts). */
export const CHARGE_PAYMENT_CORE: readonly FieldDef[] = [
  f("paymentCents", "money", "Montant reçu ($)", "Amount received ($)", { required: true }),
  f("paymentDate", "date", "Date du paiement", "Payment date", { required: true }),
  f("paymentMethod", "select", "Mode de paiement", "Payment method", { options: PAYMENT_METHODS }),
];
