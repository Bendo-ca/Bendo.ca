import type { Label, Lang } from "@/lib/sectors/types";
import { pick } from "@/lib/sectors/types";

const L = (fr: string, en: string): Label => ({ fr, en });

/** Libellés des champs renvoyés par les outils de calcul. Une clé inconnue retombe sur un libellé lisible tiré de son nom. */
const KEYS: Record<string, Label> = {
  a: L("A", "A"), b: L("B", "B"), aName: L("Personne A", "Person A"), bName: L("Personne B", "Person B"),
  abstainShare: L("Abstentions", "Abstentions"), againstShare: L("Contre", "Against"), forShare: L("Pour", "For"), forPct: L("Pour (%)", "For (%)"),
  access_suspended: L("Accès suspendu", "Access suspended"), late_fee: L("Frais de retard", "Late fees"), lien_notice: L("Avis de privilège (brouillon)", "Lien notice (draft)"), reminder: L("Rappels", "Reminders"),
  agreementId: L("Entente", "Agreement"), agreements: L("Ententes", "Agreements"), annualContributionCents: L("Cotisation annuelle", "Annual contribution"),
  applied: L("Appliqué", "Applied"), asOf: L("En date du", "As of"), assessmentCents: L("Cotisation spéciale", "Special assessment"), assignments: L("Attributions", "Assignments"),
  assumptions: L("Hypothèses", "Assumptions"), balanceCents: L("Solde", "Balance"), ballots: L("Bulletins", "Ballots"), buildingAreaSqft: L("Superficie de l'immeuble (pi²)", "Building area (sq ft)"),
  capRatePercent: L("Taux de capitalisation (%)", "Cap rate (%)"), capacity: L("Capacité", "Capacity"), capped: L("Plafonné", "Capped"), categoryOccupancyPct: L("Occupation par catégorie (%)", "Occupancy by category (%)"),
  closed: L("Clos", "Closed"), code: L("Code", "Code"), contributionCents: L("Contribution", "Contribution"), created: L("Créés", "Created"),
  currentCapRatePct: L("Taux de capitalisation actuel", "Current cap rate"), currentRateCents: L("Tarif actuel", "Current rate"), date: L("Date", "Date"),
  dcfValueCents: L("Valeur par flux actualisés", "Discounted cash flow value"), directCapitalizationValueCents: L("Valeur par capitalisation directe", "Direct capitalization value"),
  discountRatePercent: L("Taux d'actualisation (%)", "Discount rate (%)"), end: L("Fin", "End"), endBalanceCents: L("Solde de fin", "Ending balance"),
  estimatesPaidCents: L("Estimations payées", "Estimates paid"), expenditureCents: L("Dépenses", "Spending"), feeCents: L("Frais", "Fee"), group: L("Groupe", "Group"),
  growthPercent: L("Croissance (%)", "Growth (%)"), id: L("Identifiant", "ID"), interestCents: L("Intérêts", "Interest"), lateFeeCents: L("Frais de retard", "Late fee"),
  lateFeeDay: L("Jour des frais de retard", "Late fee day"), lateFeesCreated: L("Frais de retard créés", "Late fees created"), lienNoticeDay: L("Jour de l'avis de privilège", "Lien notice day"),
  month: L("Mois", "Month"), motionId: L("Proposition", "Motion"), moveType: L("Type de mouvement", "Move type"), noiCents: L("Revenu net d'exploitation", "Net operating income"),
  note: L("Note", "Note"), owedCents: L("Dû", "Owed"), pairs: L("Paires", "Pairs"), policy: L("Politique", "Policy"), problems: L("Problèmes", "Problems"),
  projection: L("Projection", "Projection"), properties: L("Immeubles", "Properties"), propertyId: L("Immeuble", "Property"), propertyName: L("Immeuble", "Property"),
  quorumMet: L("Quorum atteint", "Quorum met"), rateCents: L("Tarif", "Rate"), recoverableExpensesCents: L("Dépenses récupérables", "Recoverable expenses"),
  recoveryRatePct: L("Taux de récupération (%)", "Recovery rate (%)"), reminderDay: L("Jour du rappel", "Reminder day"), representedPct: L("Représentation (%)", "Represented (%)"),
  requiredAnnualContributionCents: L("Cotisation annuelle requise", "Required annual contribution"), restored: L("Accès rétablis", "Access restored"), result: L("Résultat", "Result"),
  rooms: L("Chambres", "Rooms"), rows: L("Lignes", "Rows"), score: L("Compatibilité", "Compatibility"), sharePct: L("Quote-part (%)", "Share (%)"),
  sharesValid: L("Quotes-parts valides", "Shares valid"), shortfall: L("Manque à gagner", "Shortfall"), skipped: L("Ignorés", "Skipped"), slot: L("Créneau", "Slot"), slotId: L("Créneau", "Slot"),
  spaceId: L("Espace", "Space"), spaceType: L("Type d'espace", "Space type"), start: L("Début", "Start"), startBalanceCents: L("Solde de départ", "Starting balance"),
  status: L("Statut", "Status"), student: L("Étudiant", "Student"), suggestedRateCents: L("Tarif suggéré", "Suggested rate"), suggestions: L("Suggestions", "Suggestions"),
  suspendAccessDay: L("Jour de suspension de l'accès", "Access suspension day"), tenant: L("Locataire", "Tenant"), terminalCapRatePercent: L("Taux de capitalisation terminal (%)", "Terminal cap rate (%)"),
  title: L("Titre", "Title"), totalCents: L("Total", "Total"), totalOwedCents: L("Total dû", "Total owed"), unassigned: L("Non attribués", "Unassigned"),
  uncappedCents: L("Avant plafond", "Before cap"), unitsWithoutOwner: L("Unités sans propriétaire", "Units without owner"), unpaired: L("Sans jumelage", "Unpaired"),
  unrecoveredCents: L("Non récupéré", "Unrecovered"), year: L("Année", "Year"), years: L("Années", "Years"),
};

/** Valeurs de texte renvoyées par certains outils. */
const VALUES: Record<string, Label> = {
  carried: L("Adoptée", "Carried"), defeated: L("Rejetée", "Defeated"), no_quorum: L("Quorum non atteint", "No quorum"),
  move_in: L("Emménagement", "Move-in"), move_out: L("Départ", "Move-out"),
};

function fallback(key: string): string {
  return key.replace(/Cents$/, "").replace(/([A-Z])/g, " $1").replaceAll("_", " ").toLowerCase().replace(/^./, (character) => character.toUpperCase());
}

export function resultLabel(key: string, lang: Lang): string {
  return Object.prototype.hasOwnProperty.call(KEYS, key) ? pick(KEYS[key], lang) : fallback(key);
}

export function resultValue(value: string, lang: Lang): string {
  return Object.prototype.hasOwnProperty.call(VALUES, value) ? pick(VALUES[value], lang) : value;
}
