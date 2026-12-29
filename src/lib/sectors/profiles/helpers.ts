import type { FieldDef, FieldType, OptionDef, RecordKindDef, StatusDef } from "../types";

export const o = (id: string, fr: string, en: string): OptionDef => ({ id, label: { fr, en } });

export const st = (id: string, fr: string, en: string, extra: Partial<StatusDef> = {}): StatusDef => ({ id, label: { fr, en }, ...extra });

export const f = (
  key: string,
  type: FieldType,
  fr: string,
  en: string,
  extra: Partial<Omit<FieldDef, "key" | "type" | "label">> = {},
): FieldDef => ({ key, type, label: { fr, en }, ...extra });

export const sel = (key: string, fr: string, en: string, options: readonly OptionDef[], extra: Partial<FieldDef> = {}): FieldDef =>
  f(key, "select", fr, en, { options: options.map((option) => option.id), ...extra });

/** Statuts d'entente par défaut : brouillon, active (occupe l'espace), terminée, annulée. */
export const LEASE_STATUSES: readonly StatusDef[] = [
  st("draft", "Brouillon", "Draft"),
  st("active", "Active", "Active", { occupying: true }),
  st("ended", "Terminée", "Ended", { terminal: true }),
  st("cancelled", "Annulée", "Cancelled", { terminal: true }),
];

const OPEN_STATUSES = [o("open", "Ouvert", "Open"), o("in_progress", "En cours", "In progress"), o("done", "Terminé", "Done"), o("cancelled", "Annulé", "Cancelled")];

export const WORK_ORDER: RecordKindDef = {
  kind: "work_order",
  label: { fr: "Bon de travail", en: "Work order" },
  fields: [
    f("description", "longtext", "Description", "Description"),
    sel("priority", "Priorité", "Priority", [o("low", "Basse", "Low"), o("normal", "Normale", "Normal"), o("high", "Haute", "High"), o("urgent", "Urgente", "Urgent")]),
    f("dueDate", "date", "Échéance", "Due date"),
    f("costCents", "money", "Coût ($)", "Cost ($)"),
    f("vendor", "text", "Fournisseur", "Vendor"),
  ],
  statuses: OPEN_STATUSES,
  dateField: "dueDate",
};

export const INSPECTION: RecordKindDef = {
  kind: "inspection",
  label: { fr: "Inspection", en: "Inspection" },
  fields: [
    f("inspectionDate", "date", "Date", "Date", { required: true }),
    f("inspector", "text", "Inspecteur", "Inspector"),
    f("notes", "longtext", "Constats", "Findings"),
  ],
  statuses: [o("scheduled", "Planifiée", "Scheduled"), o("passed", "Réussie", "Passed"), o("needs_action", "À corriger", "Needs action"), o("failed", "Échec", "Failed")],
  dateField: "inspectionDate",
  titleFields: ["inspectionDate"],
};

export const OPERATING_EXPENSE: RecordKindDef = {
  kind: "operating_expense",
  label: { fr: "Dépense d'exploitation", en: "Operating expense" },
  area: "finance",
  fields: [
    f("category", "text", "Catégorie", "Category", { required: true, maxLength: 80 }),
    f("amountCents", "money", "Montant ($)", "Amount ($)", { required: true }),
    f("expenseDate", "date", "Date", "Date", { required: true }),
    f("recoverable", "boolean", "Récupérable auprès des occupants", "Recoverable from occupants"),
  ],
  statuses: [o("posted", "Inscrite", "Posted"), o("void", "Annulée", "Void")],
  dateField: "expenseDate",
};

export const DOCUMENT: RecordKindDef = {
  kind: "document",
  label: { fr: "Document", en: "Document" },
  fields: [
    f("documentType", "text", "Type", "Type", { maxLength: 80 }),
    f("expiryDate", "date", "Expiration", "Expiry date"),
    f("reference", "text", "Référence ou lien", "Reference or link", { maxLength: 300 }),
  ],
  statuses: [o("valid", "Valide", "Valid"), o("expired", "Expiré", "Expired"), o("archived", "Archivé", "Archived")],
  dateField: "expiryDate",
};

export const CAPEX_PROJECT: RecordKindDef = {
  kind: "capex_project",
  label: { fr: "Projet d'immobilisation", en: "Capital project" },
  area: "finance",
  fields: [
    f("budgetCents", "money", "Budget ($)", "Budget ($)", { required: true }),
    f("plannedYear", "number", "Année prévue", "Planned year", { min: 2000, max: 2200 }),
    f("description", "longtext", "Description", "Description"),
  ],
  statuses: [o("planned", "Planifié", "Planned"), o("approved", "Approuvé", "Approved"), o("in_progress", "En cours", "In progress"), o("done", "Terminé", "Done"), o("cancelled", "Annulé", "Cancelled")],
};

export const COMMON_CHARGE_KINDS: readonly OptionDef[] = [o("late_fee", "Frais de retard", "Late fee"), o("other", "Autre", "Other")];

/**
 * Action commune à tous les secteurs sauf l'hôtellerie : donner à un occupant un accès à son espace (portail).
 * C'est un bouton de la liste des occupants (voir ROW_ACTIONS du panneau d'actions), pas un outil du panneau.
 */
export const INVITE_PARTY_ACTION = {
  id: "invite-party",
  label: { fr: "Inviter au portail", en: "Invite to the portal" },
  description: {
    fr: "Envoie à l'occupant un courriel pour qu'il crée son accès (ou relie son compte existant) et voie son entente et ses frais.",
    en: "Emails the occupant so they can create their access (or link their existing account) and see their agreement and charges.",
  },
} as const;
