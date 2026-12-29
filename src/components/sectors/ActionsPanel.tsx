"use client";

/**
 * Outils et calculs propres au secteur (facturation du mois, rapprochements, audit de nuit, etc.).
 * Chaque outil est exécuté par le serveur, qui revérifie le rôle et l'abonnement ; ici, seulement le formulaire et l'affichage.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PropertySector } from "@/lib/platform/catalog";
import { roleAllows, type OrgRole } from "@/lib/platform/access";
import { ACTION_ACCESS } from "@/lib/sectors/action-access";
import { pick, type Label, type Lang, type SectorProfile } from "@/lib/sectors/types";
import { resultLabel, resultValue } from "./result-labels";
import { UI, errorText, money, sectorApi, t, type Row } from "./sector-ui";

type Param = {
  key: string;
  kind: "month" | "int" | "percent" | "money" | "date" | "bool" | "text" | "property" | "motion" | "moveType";
  label: Label;
  required?: boolean;
  initial?: () => unknown;
};

const L = (fr: string, en: string): Label => ({ fr, en });
const now = new Date();
const thisMonth = () => now.toISOString().slice(0, 7);
const thisYear = () => now.getUTCFullYear();
const today = () => now.toISOString().slice(0, 10);

const PARAMS: Record<string, Param[]> = {
  "generate-monthly-charges": [{ key: "month", kind: "month", label: L("Mois à facturer", "Month to bill"), initial: thisMonth }],
  "cam-reconciliation": [
    { key: "year", kind: "int", label: L("Année", "Year"), initial: thisYear },
    { key: "post", kind: "bool", label: L("Publier les soldes à payer comme frais", "Post balances due as charges") },
  ],
  valuation: [
    { key: "capRatePercent", kind: "percent", label: L("Taux de capitalisation (%)", "Cap rate (%)") },
    { key: "discountRatePercent", kind: "percent", label: L("Taux d'actualisation (%)", "Discount rate (%)") },
    { key: "growthPercent", kind: "percent", label: L("Croissance annuelle du revenu net (%)", "Annual NOI growth (%)") },
    { key: "terminalCapRatePercent", kind: "percent", label: L("Taux de capitalisation terminal (%)", "Terminal cap rate (%)") },
    { key: "years", kind: "int", label: L("Années de projection", "Projection years"), initial: () => 5 },
  ],
  "allocate-fees": [
    { key: "year", kind: "int", label: L("Année", "Year"), initial: thisYear },
    { key: "month", kind: "int", label: L("Mois (1 à 12)", "Month (1–12)"), initial: () => now.getUTCMonth() + 1 },
    { key: "propertyId", kind: "property", label: L("Immeuble (tous si vide)", "Building (all if empty)") },
  ],
  "special-assessment": [
    { key: "propertyId", kind: "property", label: L("Immeuble", "Building"), required: true },
    { key: "totalCents", kind: "money", label: L("Montant total ($)", "Total amount ($)"), required: true },
    { key: "dueDate", kind: "date", label: L("Échéance", "Due date"), required: true, initial: today },
    { key: "description", kind: "text", label: L("Motif", "Reason"), required: true },
  ],
  "reserve-projection": [
    { key: "years", kind: "int", label: L("Années", "Years"), initial: () => 10 },
    { key: "interestPercent", kind: "percent", label: L("Intérêt annuel (%)", "Annual interest (%)") },
    { key: "annualContributionCents", kind: "money", label: L("Contribution annuelle ($) — budget approuvé si vide", "Annual contribution ($) — approved budget if empty") },
  ],
  "tally-votes": [
    { key: "motionId", kind: "motion", label: L("Résolution", "Motion"), required: true },
    { key: "close", kind: "bool", label: L("Fermer le vote après le dépouillement", "Close voting after counting") },
  ],
  "suggest-pricing": [{ key: "apply", kind: "bool", label: L("Appliquer les tarifs suggérés aux espaces vacants", "Apply suggested rates to vacant spaces") }],
  "run-delinquency": [{ key: "asOf", kind: "date", label: L("À la date du", "As of"), initial: today }],
  "suggest-roommates": [],
  "assign-move-slots": [{ key: "moveType", kind: "moveType", label: L("Type de déménagement", "Move type"), initial: () => "move_in" }],
  availability: [
    { key: "start", kind: "date", label: L("Arrivée", "Arrival"), required: true, initial: today },
    { key: "end", kind: "date", label: L("Départ", "Departure"), required: true },
  ],
  "night-audit": [{ key: "date", kind: "date", label: L("Nuit à auditer", "Night to audit"), initial: today }],
};

// Les actions « une réservation à la fois » sont des boutons dans la liste des ententes.
const ROW_ACTIONS = new Set(["check-in", "check-out", "cancel-stay", "invite-party"]);

const control = "flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800";

export function ActionsPanel({ sector, profile, lang, role, properties }: { sector: PropertySector; profile: SectorProfile; lang: Lang; role: OrgRole; properties: Row[] }) {
  const actions = profile.actions.filter((action) => !ROW_ACTIONS.has(action.id));
  if (actions.length === 0) return <p className="text-sm text-muted-foreground">{t(UI.empty, lang)}</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {actions.map((action) => (
        <ActionCard key={action.id} sector={sector} actionId={action.id} title={pick(action.label, lang)} description={pick(action.description, lang)} lang={lang} role={role} properties={properties} />
      ))}
    </div>
  );
}


function ActionCard({ sector, actionId, title, description, lang, role, properties }: { sector: PropertySector; actionId: string; title: string; description: string; lang: Lang; role: OrgRole; properties: Row[] }) {
  const params = PARAMS[actionId] ?? [];
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(params.map((param) => [param.key, param.initial?.()])));
  const [motions, setMotions] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const access = ACTION_ACCESS[actionId];
  const allowed = !!access && roleAllows(role, access.area, access.level);

  useEffect(() => {
    if (!params.some((param) => param.kind === "motion")) return;
    void sectorApi<Row[]>("GET", `/api/sectors/${sector}/records?kind=motion&limit=100`).then((response) => setMotions(response.data ?? []));
  }, [sector, params]);

  const run = async () => {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = {};
    for (const param of params) {
      const raw = values[param.key];
      if (raw === undefined || raw === "" || raw === null) continue;
      if (param.kind === "money") body[param.key] = Math.round(Number(raw) * 100);
      else if (param.kind === "int" || param.kind === "percent") body[param.key] = Number(raw);
      else body[param.key] = raw;
    }
    const response = await sectorApi("POST", `/api/sectors/${sector}/actions/${actionId}`, body);
    setBusy(false);
    if (!response.ok) {
      setResult(null);
      setError(errorText(response, lang));
      return;
    }
    setResult(response.data);
  };

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <header>
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        {params.map((param) => (
          <div key={param.key} className={param.kind === "bool" ? "flex items-center gap-2 sm:col-span-2" : ""}>
            {param.kind === "bool" ? (
              <>
                <input id={`${actionId}-${param.key}`} type="checkbox" className="h-5 w-5" checked={values[param.key] === true} onChange={(event) => setValues({ ...values, [param.key]: event.target.checked })} />
                <label htmlFor={`${actionId}-${param.key}`} className="text-sm">{pick(param.label, lang)}</label>
              </>
            ) : (
              <>
                <label className="mb-1 block text-sm font-medium" htmlFor={`${actionId}-${param.key}`}>{pick(param.label, lang)}{param.required ? <span className="text-red-600"> *</span> : null}</label>
                {param.kind === "property" ? (
                  <select id={`${actionId}-${param.key}`} className={control} value={String(values[param.key] ?? "")} onChange={(event) => setValues({ ...values, [param.key]: event.target.value })}>
                    <option value="">{t(param.required ? UI.choose : UI.none, lang)}</option>
                    {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
                  </select>
                ) : param.kind === "motion" ? (
                  <select id={`${actionId}-${param.key}`} className={control} value={String(values[param.key] ?? "")} onChange={(event) => setValues({ ...values, [param.key]: event.target.value })}>
                    <option value="">{t(UI.choose, lang)}</option>
                    {motions.map((motion) => <option key={motion.id} value={motion.id}>{motion.title}</option>)}
                  </select>
                ) : param.kind === "moveType" ? (
                  <select id={`${actionId}-${param.key}`} className={control} value={String(values[param.key] ?? "move_in")} onChange={(event) => setValues({ ...values, [param.key]: event.target.value })}>
                    <option value="move_in">{lang === "fr" ? "Emménagement" : "Move in"}</option>
                    <option value="move_out">{lang === "fr" ? "Déménagement" : "Move out"}</option>
                  </select>
                ) : (
                  <input
                    id={`${actionId}-${param.key}`}
                    className={control}
                    type={param.kind === "month" ? "month" : param.kind === "date" ? "date" : param.kind === "text" ? "text" : "number"}
                    step={param.kind === "money" || param.kind === "percent" ? "0.01" : undefined}
                    value={String(values[param.key] ?? "")}
                    onChange={(event) => setValues({ ...values, [param.key]: event.target.value })}
                  />
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {allowed ? <Button disabled={busy} onClick={() => void run()}>{t(UI.run, lang)}</Button> : <p className="text-sm text-muted-foreground">{t(UI.readOnly, lang)}</p>}
      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      {result !== null ? (
        <div className="rounded-md bg-muted/40 p-3 text-sm">
          <p className="mb-2 font-medium">{t(UI.result, lang)}</p>
          <ResultView value={result} lang={lang} />
        </div>
      ) : null}
    </section>
  );
}

/** Affiche n'importe quel résultat de calcul : montants en dollars, listes en tableaux, sans montrer de code. */
export function ResultView({ value, lang, name = "" }: { value: unknown; lang: Lang; name?: string }): React.ReactNode {
  if (value === null || value === undefined) return <span>—</span>;
  if (typeof value === "number") return <span>{name.endsWith("Cents") ? money(value, lang) : name.toLowerCase().includes("pct") || name.toLowerCase().includes("percent") ? `${value} %` : value}</span>;
  if (typeof value === "boolean") return <span>{value ? (lang === "fr" ? "Oui" : "Yes") : lang === "fr" ? "Non" : "No"}</span>;
  if (typeof value === "string") return <span>{resultValue(value, lang)}</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span>{t(UI.empty, lang)}</span>;
    if (value.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
      const rows = value.slice(0, 50) as Record<string, unknown>[];
      const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((key) => rows.some((row) => ["string", "number", "boolean"].includes(typeof row[key])) && !/(^|_)id$/i.test(key) && !key.endsWith("Id")).slice(0, 8);
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr>{keys.map((key) => <th key={key} className="px-2 py-1 text-left font-medium">{resultLabel(key, lang)}</th>)}</tr></thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className="border-t">{keys.map((key) => <td key={key} className="px-2 py-1"><ResultView value={row[key]} lang={lang} name={key} /></td>)}</tr>
              ))}
            </tbody>
          </table>
          {value.length > rows.length ? <p className="mt-1 text-xs text-muted-foreground">+ {value.length - rows.length}</p> : null}
        </div>
      );
    }
    return <span>{value.map(String).join(", ")}</span>;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  return (
    <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
      {entries.map(([key, item]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{resultLabel(key, lang)}</dt>
          <dd><ResultView value={item} lang={lang} name={key} /></dd>
        </div>
      ))}
    </dl>
  );
}
