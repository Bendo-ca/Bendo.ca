/**
 * Types communs du moteur des secteurs. Les montants sont toujours en cents (entiers).
 * Ce fichier ne dépend ni de la base de données ni de React : il sert au serveur, au navigateur et aux tests.
 */
import type { PropertySector } from "@/lib/platform/catalog";

export type Label = { fr: string; en: string };
export type Lang = "fr" | "en";

export function pick(label: Label, lang: Lang): string {
  return lang === "fr" ? label.fr : label.en;
}

export type FieldType = "text" | "longtext" | "number" | "money" | "percent" | "date" | "datetime" | "boolean" | "select" | "email" | "phone";

export type FieldDef = {
  key: string;
  type: FieldType;
  label: Label;
  required?: boolean;
  /** Valeurs permises (type select). */
  options?: readonly string[];
  min?: number;
  max?: number;
  maxLength?: number;
};

export type OptionDef = { id: string; label: Label };

export type StatusDef = OptionDef & {
  /** Occupe l'espace (bloque les chevauchements et compte dans le taux d'occupation). */
  occupying?: boolean;
  /** État final : on ne peut plus en sortir. */
  terminal?: boolean;
};

export type RecordKindDef = {
  kind: string;
  label: Label;
  fields: readonly FieldDef[];
  statuses: readonly OptionDef[];
  /** Zone d'accès exigée pour écrire (par défaut « operations »). */
  area?: "operations" | "finance" | "occupancy" | "assets";
  /** Champ date utilisé pour le tri et les rappels. */
  dateField?: string;
  /** Le titre est calculé à partir de ces champs quand il n'est pas fourni. */
  titleFields?: readonly string[];
};

export const RATE_PERIODS = ["night", "week", "month", "semester", "year"] as const;
export type RatePeriod = (typeof RATE_PERIODS)[number];

export type SectorProfile = {
  sector: PropertySector;
  name: Label;
  tagline: Label;
  terms: {
    property: Label;
    properties: Label;
    space: Label;
    spaces: Label;
    party: Label;
    parties: Label;
    agreement: Label;
    agreements: Label;
  };
  /** Vrai si la capacité d'un espace compte des lits (la capacité sert alors d'unité facturable). */
  capacityIsBeds: boolean;
  ratePeriods: readonly RatePeriod[];
  defaultRatePeriod: RatePeriod;
  /** Faut-il une date de fin à chaque entente (séjours, semestres) ? */
  agreementRequiresEnd: boolean;
  propertyFields: readonly FieldDef[];
  spaceTypes: readonly OptionDef[];
  spaceFields: readonly FieldDef[];
  partyKinds: readonly OptionDef[];
  partyFields: readonly FieldDef[];
  agreementTypes: readonly OptionDef[];
  agreementStatuses: readonly StatusDef[];
  agreementFields: readonly FieldDef[];
  chargeKinds: readonly OptionDef[];
  records: readonly RecordKindDef[];
  /** Actions propres au secteur, affichées sur l'écran des opérations. */
  actions: readonly { id: string; label: Label; description: Label }[];
};

export type Dated = { startDate: Date; endDate?: Date | null };
