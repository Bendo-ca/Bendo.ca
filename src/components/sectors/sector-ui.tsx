"use client";

/**
 * Aides communes des écrans des secteurs : langue, montants, appels à l'API, textes et champ de formulaire.
 * Les libellés propres à un secteur viennent de son profil (src/lib/sectors/profiles) ; ici, seulement l'interface.
 */
import type { ReactNode } from "react";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { pick, type FieldDef, type Label, type Lang, type SectorProfile } from "@/lib/sectors/types";

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function useLang(): Lang {
  const { language } = useLocalizationContext();
  return language === "en" ? "en" : "fr";
}

export function money(cents: number | undefined | null, lang: Lang): string {
  return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD" }).format((cents ?? 0) / 100);
}

export function shortDate(value: unknown, lang: Lang): string {
  if (typeof value !== "string" || value.length < 10) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export type Pagination = { page: number; limit: number; total: number; totalPages: number };
export type ApiResult<T = any> = { ok: boolean; status: number; data?: T; error?: string; message?: string; pagination?: Pagination }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function sectorApi<T = any>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const response = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const json = await response.json().catch(() => null);
    return { ok: response.ok && json?.success !== false, status: response.status, data: json?.data, error: json?.error, message: json?.message, pagination: json?.pagination };
  } catch {
    return { ok: false, status: 0, error: "network" };
  }
}

const L = (fr: string, en: string): Label => ({ fr, en });

/** Messages d'erreur du serveur (codes stables) en langue de l'interface. */
const ERROR_TEXT: Record<string, Label> = {
  network: L("Connexion impossible. Réessayez.", "Could not reach the server. Try again."),
  validation_failed: L("Certaines valeurs sont invalides.", "Some values are invalid."),
  space_conflict: L("Cet espace est déjà occupé pour ces dates.", "This space is already taken for these dates."),
  dock_conflict: L("Ce quai est déjà réservé à ces heures.", "This dock is already booked at those times."),
  duplicate_code: L("Ce code existe déjà dans cet immeuble.", "This code already exists in this building."),
  duplicate_reference: L("Cette référence existe déjà.", "This reference already exists."),
  agreement_closed: L("Cette entente est terminée : elle ne peut plus être modifiée.", "This agreement is closed and can no longer be edited."),
  refund_required: L("Un frais payé ne s'annule pas : créez un remboursement.", "A paid charge cannot be voided: create a refund."),
  charge_changed: L("Ce frais vient d'être modifié par quelqu'un d'autre. Rechargez la page et réessayez.", "Someone else just changed this charge. Reload the page and try again."),
  payment_exceeds_balance: L("Ce montant dépasse ce qui reste à payer sur ce frais.", "This amount is more than what is left to pay on this charge."),
  payment_in_future: L("La date du paiement ne peut pas être dans le futur.", "The payment date cannot be in the future."),
  payment_invalid: L("Entrez un montant plus grand que zéro.", "Enter an amount greater than zero."),
  nothing_to_pay: L("Il n'y a rien à encaisser sur ce frais.", "There is nothing to collect on this charge."),
  charge_void: L("Ce frais est annulé.", "This charge is void."),
  email_required: L("Ajoutez d'abord le courriel de cette personne (bouton Modifier).", "Add this person's email first (Edit button)."),
  already_linked: L("Cette personne a déjà accès à son espace.", "This person already has access to their space."),
  party_archived: L("Cette fiche est archivée.", "This record is archived."),
  email_belongs_to_staff: L("Ce courriel est celui d'un compte du personnel (propriétaire ou administrateur) : il ne peut pas servir de portail d'occupant.", "This email belongs to a staff account (owner or administrator) and cannot be used as an occupant portal."),
  account_inactive: L("Le compte associé à ce courriel est désactivé.", "The account for this email is deactivated."),
  invitation_failed: L("L'invitation n'a pas pu être créée. Réessayez.", "The invitation could not be created. Try again."),
  already_voted: L("Cette unité a déjà voté.", "This unit has already voted."),
  voting_closed: L("Le vote est fermé.", "Voting is closed."),
  shares_not_100: L("Les quotes-parts ne totalisent pas 100 %.", "Ownership shares do not add up to 100%."),
  property_has_active_agreements: L("Cet immeuble a encore des ententes actives.", "This building still has active agreements."),
  space_in_use: L("Cet espace a des ententes, des frais ou des dossiers : il ne peut pas être supprimé.", "This space has agreements, charges or records and cannot be deleted."),
  role_forbidden: L("Votre rôle ne permet pas cette action.", "Your role does not allow this action."),
  sector_not_in_plan: L("Ce secteur n'est pas inclus dans votre abonnement.", "This sector is not included in your plan."),
  sector_not_allowed: L("Vous n'avez pas accès à ce secteur.", "You do not have access to this sector."),
  not_member: L("Aucun espace de travail ne vous donne accès à ce secteur.", "No workspace gives you access to this sector."),
  not_found: L("Introuvable.", "Not found."),
  not_booked: L("Cette réservation n'est pas dans le bon état.", "This booking is not in the right state."),
  not_in_house: L("Ce client n'est pas à l'hôtel.", "This guest is not in house."),
  arrival_not_reached: L("La date d'arrivée n'est pas encore atteinte.", "The arrival date has not been reached."),
  invalid_dates: L("Dates invalides.", "Invalid dates."),
  user_not_eligible: L("Cette personne doit déjà avoir un compte Bendo approuvé (pas un compte locataire).", "This person needs an approved Bendo account (not a tenant account)."),
  invalid_input: L("Certaines informations demandées sont manquantes ou invalides.", "Some required information is missing or invalid."),
  invalid_body: L("La demande est incomplète.", "The request is incomplete."),
  invalid_month: L("Mois invalide.", "Invalid month."),
  invalid_year: L("Année invalide.", "Invalid year."),
  invalid_motion: L("Choisissez une proposition de vote.", "Choose a motion to count."),
  motion_not_found: L("Proposition introuvable.", "Motion not found."),
  invalid_properties: L("Un des immeubles choisis n'existe pas dans cette organisation.", "One of the selected buildings does not exist in this organization."),
  invalid_email: L("Courriel invalide.", "Invalid email address."),
  invalid_role: L("Rôle invalide.", "Invalid role."),
  invalid_sectors: L("Secteurs invalides.", "Invalid sectors."),
  sector_not_enabled: L("Ce secteur n'est pas ouvert dans cette organisation.", "This sector is not open in this organization."),
  already_enabled: L("Ce secteur est déjà ouvert.", "This sector is already open."),
  cannot_change_own_membership: L("Vous ne pouvez pas modifier votre propre accès.", "You cannot change your own access."),
  self: L("Vous ne pouvez pas vous retirer vous-même.", "You cannot remove yourself."),
  last_admin: L("Il doit rester au moins un administrateur dans l'organisation.", "The organization must keep at least one administrator."),
  agreement_not_found: L("Entente introuvable.", "Agreement not found."),
  party_not_found: L("Personne introuvable.", "Person not found."),
  property_not_found: L("Immeuble introuvable.", "Building not found."),
  space_not_found: L("Espace introuvable.", "Space not found."),
  stay_not_found: L("Séjour introuvable.", "Stay not found."),
  use_status_to_close_an_agreement: L("Pour clore une entente, changez son statut.", "To close an agreement, change its status."),
  sector_uses_original_screens: L("Ce secteur utilise les écrans d'origine de Bendo.", "This sector uses Bendo's original screens."),
  member_inactive: L("Votre accès à cette organisation est inactif.", "Your access to this organization is inactive."),
  organization_inactive: L("Cette organisation est suspendue.", "This organization is suspended."),
  module_unknown: L("Ce module n'existe pas pour ce secteur.", "This module does not exist for this sector."),
  module_not_enabled: L("Ce module n'est pas activé pour votre organisation.", "This module is not enabled for your organization."),
  module_not_entitled: L("Votre abonnement n'inclut pas ce module.", "Your plan does not include this module."),
  module_experimental: L("Ce module est encore expérimental.", "This module is still experimental."),
  country_unsupported: L("Ce pays n'est pas encore pris en charge.", "This country is not supported yet."),
  unauthorized: L("Votre session a expiré. Reconnectez-vous.", "Your session has expired. Please sign in again."),
};

export function errorText(result: ApiResult, lang: Lang): string {
  const base = result.error && ERROR_TEXT[result.error] ? pick(ERROR_TEXT[result.error], lang) : result.error || (lang === "fr" ? "Une erreur est survenue." : "Something went wrong.");
  if (result.error === "validation_failed" && result.message) {
    try {
      const fields = Object.entries(JSON.parse(result.message) as Record<string, string>).map(([key, code]) => `${key}: ${code}`);
      if (fields.length) return `${base} (${fields.join(", ")})`;
    } catch {
      /* message non JSON : on garde le texte de base */
    }
  }
  return base;
}

const STATUS_TEXT: Record<string, Label> = {
  vacant: L("Vacant", "Vacant"), occupied: L("Occupé", "Occupied"), reserved: L("Réservé", "Reserved"), maintenance: L("En entretien", "Maintenance"), offline: L("Hors service", "Offline"),
  pending: L("En attente", "Pending"), paid: L("Payé", "Paid"), void: L("Annulé", "Void"),
  active: L("Actif", "Active"), archived: L("Archivé", "Archived"),
};

/** Statuts d'un frais : ils passent avant ceux du profil (en résidence pour aînés, « pending » est aussi « Admission prévue » pour une entente). */
export const CHARGE_STATUS_OPTIONS: readonly { id: string; label: Label }[] = [
  { id: "pending", label: L("En attente", "Pending") },
  { id: "paid", label: L("Payé", "Paid") },
  { id: "void", label: L("Annulé", "Void") },
];

function prettify(id: string): string {
  return id.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase());
}

/** Libellé d'une valeur de liste : d'abord le profil du secteur, puis les statuts communs, sinon l'identifiant lisible. */
export function optionLabel(profile: SectorProfile, id: unknown, lang: Lang, extra: readonly { id: string; label: Label }[] = []): string {
  if (typeof id !== "string" || !id) return "";
  const lists = [extra, profile.spaceTypes, profile.partyKinds, profile.agreementTypes, profile.agreementStatuses, profile.chargeKinds, profile.records.flatMap((record) => record.statuses)];
  for (const list of lists) {
    const found = list.find((option) => option.id === id);
    if (found) return pick(found.label, lang);
  }
  return STATUS_TEXT[id] ? pick(STATUS_TEXT[id], lang) : prettify(id);
}

const PERIOD_TEXT: Record<string, Label> = {
  night: L("nuit", "night"),
  week: L("semaine", "week"),
  month: L("mois", "month"),
  semester: L("semestre", "semester"),
  year: L("an", "year"),
};

/** Période d'un tarif, en minuscules, dans la langue choisie (« mois », « nuit »…). */
export function periodLabel(id: unknown, lang: Lang): string {
  return typeof id === "string" && PERIOD_TEXT[id] ? pick(PERIOD_TEXT[id], lang) : "";
}

export const UI = {
  loading: L("Chargement…", "Loading…"),
  empty: L("Rien à afficher pour l'instant.", "Nothing to show yet."),
  search: L("Rechercher", "Search"),
  add: L("Ajouter", "Add"),
  edit: L("Modifier", "Edit"),
  save: L("Enregistrer", "Save"),
  cancel: L("Annuler", "Cancel"),
  close: L("Fermer", "Close"),
  archive: L("Archiver", "Archive"),
  delete: L("Supprimer", "Delete"),
  voidCharge: L("Annuler le frais", "Void charge"),
  recordPayment: L("Encaisser", "Record payment"),
  confirmDelete: L("Confirmer cette action ?", "Confirm this action?"),
  previous: L("Précédent", "Previous"),
  next: L("Suivant", "Next"),
  none: L("— Aucun —", "— None —"),
  choose: L("— Choisir —", "— Choose —"),
  pageOf: L("Page", "Page"),
  tabOverview: L("Aperçu", "Overview"),
  tabProperties: L("Immeubles", "Buildings"),
  tabSpaces: L("Espaces", "Spaces"),
  tabParties: L("Occupants", "Occupants"),
  tabAgreements: L("Ententes", "Agreements"),
  tabCharges: L("Frais et paiements", "Charges and payments"),
  tabRecords: L("Opérations", "Operations"),
  tabTools: L("Outils et calculs", "Tools and calculations"),
  tabTeam: L("Équipe", "Team"),
  alerts: L("À surveiller", "Needs attention"),
  noAlerts: L("Rien d'urgent.", "Nothing urgent."),
  run: L("Lancer", "Run"),
  result: L("Résultat", "Result"),
  truncated: L("Les chiffres sont calculés sur les 20 000 premiers éléments de chaque liste.", "Figures use the first 20,000 items of each list."),
  readOnly: L("Votre rôle permet de consulter, pas de modifier.", "Your role is read-only here."),
  kind: L("Type", "Type"),
  status: L("Statut", "Status"),
  charges: { amount: L("Montant", "Amount"), paid: L("Payé", "Paid"), due: L("Échéance", "Due") },
  property: L("Immeuble", "Building"),
  space: L("Espace", "Space"),
  party: L("Occupant", "Occupant"),
  agreement: L("Entente", "Agreement"),
  title: L("Titre", "Title"),
  date: L("Date", "Date"),
  name: L("Nom", "Name"),
  rate: L("Tarif", "Rate"),
  period: L("Période", "Period"),
};

export const t = (label: Label, lang: Lang) => pick(label, lang);

const control =
  "flex h-10 w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800";

export type FieldInputProps = {
  def: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  lang: Lang;
  profile?: SectorProfile;
  labelOf?: (id: string) => string;
  disabled?: boolean;
};

/** Un champ de formulaire piloté par sa définition. Les montants se saisissent en dollars et sont envoyés en cents. */
export function FieldInput({ def, value, onChange, lang, profile, labelOf, disabled }: FieldInputProps): ReactNode {
  const id = `field-${def.key}`;
  const label = (
    <label htmlFor={id} className="mb-1 block text-sm font-medium">
      {pick(def.label, lang)}
      {def.required ? <span className="text-red-600"> *</span> : null}
    </label>
  );
  let input: ReactNode;
  switch (def.type) {
    case "boolean":
      input = (
        <input id={id} type="checkbox" className="h-5 w-5" checked={value === true} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      );
      break;
    case "select":
      input = (
        <select id={id} className={control} value={typeof value === "string" ? value : ""} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          <option value="">{pick(def.required ? UI.choose : UI.none, lang)}</option>
          {(def.options ?? []).map((option) => (
            <option key={option} value={option}>
              {labelOf ? labelOf(option) : profile ? optionLabel(profile, option, lang) : option}
            </option>
          ))}
        </select>
      );
      break;
    case "longtext":
      input = <textarea id={id} className={`${control} h-24`} value={typeof value === "string" ? value : ""} disabled={disabled} onChange={(event) => onChange(event.target.value)} />;
      break;
    case "date":
      input = <input id={id} type="date" className={control} value={typeof value === "string" ? value.slice(0, 10) : ""} disabled={disabled} onChange={(event) => onChange(event.target.value)} />;
      break;
    case "datetime":
      input = <input id={id} type="datetime-local" className={control} value={typeof value === "string" ? value.slice(0, 16) : ""} disabled={disabled} onChange={(event) => onChange(event.target.value)} />;
      break;
    case "money":
    case "number":
    case "percent":
      input = (
        <input
          id={id}
          type="number"
          step={def.type === "money" ? "0.01" : def.type === "percent" ? "0.01" : "any"}
          className={control}
          value={value === undefined || value === null ? "" : String(value)}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      );
      break;
    default:
      input = (
        <input
          id={id}
          type={def.type === "email" ? "email" : def.type === "phone" ? "tel" : "text"}
          maxLength={def.maxLength}
          className={control}
          value={typeof value === "string" ? value : ""}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
  return (
    <div key={def.key}>
      {label}
      {input}
    </div>
  );
}

/** Convertit la valeur saisie (texte) vers ce que le serveur attend ; undefined = champ vide, non envoyé. */
export function toApiValue(def: FieldDef, value: unknown): unknown {
  if (value === undefined || value === null || value === "") return undefined;
  switch (def.type) {
    case "money": {
      const number = Number(value);
      return Number.isFinite(number) ? Math.round(number * 100) : undefined;
    }
    case "number":
    case "percent": {
      const number = Number(value);
      return Number.isFinite(number) ? number : undefined;
    }
    case "boolean":
      return value === true;
    default:
      return value;
  }
}

/** Valeur renvoyée par le serveur vers ce que le champ de formulaire affiche. */
export function toFormValue(def: FieldDef, value: unknown): unknown {
  if (value === undefined || value === null) return undefined;
  if (def.type === "money" && typeof value === "number") return (value / 100).toFixed(2);
  if (def.type === "date" && typeof value === "string") return value.slice(0, 10);
  return value;
}
