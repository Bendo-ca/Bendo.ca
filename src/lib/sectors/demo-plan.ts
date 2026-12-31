/**
 * Bendo - Données d'exemple d'un secteur (pures, sans base de données)
 *
 * Sert à l'outil « demo:sectors » : remplir un compte de test, sur une installation locale, avec une propriété, des
 * espaces, des occupants, des ententes et quelques dossiers par secteur, pour voir les écrans « pleins ».
 * Tout vient du profil du secteur (types, statuts, genres) : rien n'est inventé en dehors de ce que le profil permet.
 * Les noms commencent par « Démo — » pour qu'on reconnaisse ces données et que l'outil ne les crée jamais deux fois.
 */
import type { PropertySector } from "@/lib/platform/catalog";
import type { RatePeriod, SectorProfile } from "./types";

export const DEMO_PROPERTY_PREFIX = "Démo — ";

export type DemoSpace = { code: string; spaceType: string; capacity: number; listRateCents: number; ratePeriod: RatePeriod };
export type DemoParty = { kind: string; name: string; email: string };
export type DemoAgreement = {
  spaceIndex: number;
  partyIndex: number;
  agreementType: string;
  status: string;
  /** Jours avant (négatif) ou après (positif) aujourd'hui. */
  startOffsetDays: number;
  endOffsetDays?: number;
  rateCents: number;
  terms?: Record<string, unknown>;
};
export type DemoRecord = {
  kind: string;
  title: string;
  status: string;
  data: Record<string, unknown>;
  /** Champs date du dossier, en jours avant/après aujourd'hui (l'outil les transforme en dates). */
  dateOffsets: Record<string, number>;
};
export type DemoPlan = {
  sector: PropertySector;
  propertyName: string;
  address: { street: string; city: string; province: string; postalCode: string };
  spaces: DemoSpace[];
  parties: DemoParty[];
  agreements: DemoAgreement[];
  records: DemoRecord[];
  /** Frais ajoutés directement quand le secteur n'a pas de facturation mensuelle automatique (copropriétés, hôtellerie). */
  manualCharges: { kind: string; description: string; amountCents: number; agreementIndex: number; dueOffsetDays: number }[];
};

/** Tarif d'exemple (en cents, par période du profil) : un ordre de grandeur crédible par secteur. */
const RATE_CENTS: Record<PropertySector, number> = {
  residential: 140000,
  commercial: 450000,
  industrial: 600000,
  self_storage: 12500,
  student_housing: 85000,
  senior_living: 280000,
  condominiums: 0,
  hospitality: 18000,
};

/** Secteurs dont les frais mensuels se génèrent à partir des ententes (action « generate-monthly-charges »). */
export const MONTHLY_CHARGE_SECTORS: readonly PropertySector[] = ["residential", "commercial", "industrial", "self_storage", "student_housing", "senior_living"];

const FIRST_NAMES = ["Alex", "Camille", "Dominique", "Sam"];
const LAST_NAMES = ["Exemple", "Démonstration"];

function partyName(index: number): string {
  return `${FIRST_NAMES[index % FIRST_NAMES.length]} ${LAST_NAMES[index % LAST_NAMES.length]}`;
}

export function buildDemoPlan(profile: SectorProfile): DemoPlan {
  const sector = profile.sector;
  const spaceTypes = profile.spaceTypes.map((type) => type.id);
  const rate = RATE_CENTS[sector];
  const occupyingStatus = profile.agreementStatuses.find((status) => status.occupying)?.id ?? profile.agreementStatuses[0].id;
  const hospitality = sector === "hospitality";
  const condominiums = sector === "condominiums";
  const spaces: DemoSpace[] = ["101", "102", "103"].map((code, index) => ({
    code,
    spaceType: spaceTypes[index % spaceTypes.length],
    capacity: 1,
    listRateCents: rate,
    ratePeriod: profile.defaultRatePeriod,
  }));
  const partyKind = profile.partyKinds[0].id;
  const parties: DemoParty[] = [0, 1, 2].map((index) => ({ kind: partyKind, name: partyName(index), email: `demo-${sector}-${index + 1}@exemple.invalid` }));
  const agreements: DemoAgreement[] = [0, 1].map((index) => ({
    spaceIndex: index,
    partyIndex: index,
    agreementType: profile.agreementTypes[0].id,
    status: occupyingStatus,
    startOffsetDays: hospitality ? -1 : -75,
    ...(hospitality || profile.agreementRequiresEnd ? { endOffsetDays: hospitality ? 3 : 300 } : {}),
    rateCents: rate,
    ...(sector === "senior_living" ? { terms: { serviceLevel: "light", servicePackageCents: 50000, mealPlanCents: 40000 } } : {}),
  }));

  const records: DemoRecord[] = [];
  const workOrder = profile.records.find((record) => record.kind === "work_order");
  if (workOrder) {
    records.push({
      kind: "work_order",
      title: "Réparer le robinet (exemple)",
      status: workOrder.statuses.find((status) => status.id === "open")?.id ?? workOrder.statuses[0].id,
      data: { description: "Données d'exemple : fuite au robinet de la salle de bain.", priority: "normal" },
      dateOffsets: { dueDate: 5 },
    });
  }
  const expense = profile.records.find((record) => record.kind === "operating_expense");
  if (expense) {
    records.push({
      kind: "operating_expense",
      title: "Électricité (exemple)",
      status: "posted",
      data: { category: "Électricité", amountCents: 42500, recoverable: false },
      dateOffsets: { expenseDate: -10 },
    });
  }

  const manualCharges: DemoPlan["manualCharges"] = [];
  if (!MONTHLY_CHARGE_SECTORS.includes(sector)) {
    const chargeKind = profile.chargeKinds[0].id;
    const amountCents = condominiums ? 35000 : 54000;
    const label = condominiums ? "Frais de condo (exemple)" : "Séjour (exemple)";
    for (const index of [0, 1]) manualCharges.push({ kind: chargeKind, description: label, amountCents, agreementIndex: index, dueOffsetDays: index === 0 ? -20 : 10 });
  }

  return {
    sector,
    propertyName: `${DEMO_PROPERTY_PREFIX}${profile.name.fr} (exemple)`,
    address: { street: "123 rue de l'Exemple", city: "Montréal", province: "QC", postalCode: "H2X 1Y1" },
    spaces,
    parties,
    agreements,
    records,
    manualCharges,
  };
}
