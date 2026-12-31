"use client";

/**
 * Liste + formulaire pour une famille de données d'un secteur (immeubles, espaces, occupants, ententes, frais,
 * enregistrements). Tout vient du profil du secteur : libellés, champs, statuts. Le serveur revérifie chaque règle.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CHARGE_EDIT_CORE, PROPERTY_CORE, agreementCore, chargeCreateCore, partyCore, spaceCore } from "@/lib/sectors/core-fields";
import { f } from "@/lib/sectors/profiles/helpers";
import { pick, type FieldDef, type Label, type Lang, type RecordKindDef, type SectorProfile } from "@/lib/sectors/types";
import type { PropertySector } from "@/lib/platform/catalog";
import { localizedChargeDescription } from "@/lib/sectors/charge-text";
import { PaymentDialog } from "./PaymentDialog";
import {
  CHARGE_STATUS_OPTIONS, FieldInput, UI, errorText, money, optionLabel, periodLabel, sectorApi, shortDate, t, toApiValue, toFormValue,
  type ApiResult, type Pagination, type Row,
} from "./sector-ui";

export type EntityName = "properties" | "spaces" | "parties" | "agreements" | "charges" | "records";
export type Refs = { properties: Row[]; spaces: Row[]; parties: Row[]; agreements: Row[] };

type Spec = {
  core: FieldDef[];
  nestedKey: "attributes" | "terms" | "data" | null;
  nested: readonly FieldDef[];
  refs: { key: "propertyId" | "spaceId" | "partyId" | "agreementId"; label: Label; required?: boolean; createOnly?: boolean }[];
};

function specFor(entity: EntityName, profile: SectorProfile, editing: boolean, kind?: RecordKindDef): Spec {
  switch (entity) {
    case "properties":
      return { core: [...PROPERTY_CORE], nestedKey: "attributes", nested: profile.propertyFields, refs: [] };
    case "spaces":
      return {
        core: spaceCore(profile).filter((field) => editing || field.key !== "status"),
        nestedKey: "attributes",
        nested: profile.spaceFields,
        refs: [{ key: "propertyId", label: profile.terms.property, required: true, createOnly: true }],
      };
    case "parties":
      return { core: partyCore(profile), nestedKey: "attributes", nested: profile.partyFields, refs: [] };
    case "agreements":
      return {
        core: agreementCore(profile),
        nestedKey: "terms",
        nested: profile.agreementFields,
        refs: [
          { key: "spaceId", label: UI.space, required: true, createOnly: true },
          { key: "partyId", label: UI.party, createOnly: true },
        ],
      };
    case "charges":
      return editing
        ? { core: [...CHARGE_EDIT_CORE], nestedKey: null, nested: [], refs: [] }
        : {
            core: [...chargeCreateCore(profile), f("amountCents", "money", "Montant ($) — négatif seulement pour un ajustement ou un remboursement", "Amount ($) — negative only for an adjustment or refund", { required: true })],
            nestedKey: null,
            nested: [],
            refs: [{ key: "agreementId", label: UI.agreement, createOnly: true }, { key: "propertyId", label: profile.terms.property, createOnly: true }],
          };
    case "records": {
      const def = kind!;
      return {
        core: [f("title", "text", "Titre", "Title", { maxLength: 200 }), f("status", "select", "Statut", "Status", { options: def.statuses.map((status) => status.id) })],
        nestedKey: "data",
        nested: def.fields,
        refs: [{ key: "propertyId", label: profile.terms.property }, { key: "spaceId", label: UI.space }, { key: "agreementId", label: UI.agreement }],
      };
    }
  }
}

const AREA: Record<Exclude<EntityName, "records">, "assets" | "occupancy" | "finance"> = { properties: "assets", spaces: "assets", parties: "occupancy", agreements: "occupancy", charges: "finance" };
export { AREA as ENTITY_AREA };

type Props = {
  sector: PropertySector;
  profile: SectorProfile;
  entity: EntityName;
  kind?: RecordKindDef;
  refs: Refs;
  lang: Lang;
  canWrite: boolean;
  onChanged: () => void;
  /** Ouvre le formulaire d'ajout dès l'affichage. */
  openCreateOnMount?: boolean;
};

const PAGE_SIZE = 20;

export function EntityManager({ sector, profile, entity, kind, refs, lang, canWrite, onChanged, openCreateOnMount = false }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Ouvre directement le formulaire d'ajout (arrivée depuis « Ajouter une propriété »), seulement si la personne peut écrire.
  const [editing, setEditing] = useState<Row | "new" | null>(openCreateOnMount && canWrite ? "new" : null);

  const [paying, setPaying] = useState<Row | null>(null);

  const base = `/api/sectors/${sector}/${entity}`;
  const load = useCallback(async () => {
    setLoading(true);
    const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search.trim()) query.set("search", search.trim());
    if (entity === "records" && kind) query.set("kind", kind.kind);
    const result = await sectorApi<Row[]>("GET", `${base}?${query}`);
    setLoading(false);
    if (!result.ok) {
      setMessage(errorText(result, lang));
      setRows([]);
      return;
    }
    setMessage(null);
    setRows(result.data ?? []);
    setPagination(result.pagination ?? null);
  }, [base, entity, kind, lang, page, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    void load();
    onChanged();
  };

  const run = async (result: ApiResult) => {
    setNotice(null);
    if (!result.ok) {
      setMessage(errorText(result, lang));
      return;
    }
    setMessage(null);
    refresh();
  };

  // « Inviter au portail » : l'occupant reçoit un courriel ; on dit lequel (nouveau compte ou rattachement d'un compte existant).
  const invite = async (row: Row) => {
    setNotice(null);
    const result = await sectorApi("POST", `/api/sectors/${sector}/actions/invite-party`, { partyId: row.id });
    if (!result.ok) {
      setMessage(errorText(result, lang));
      return;
    }
    setMessage(null);
    const data = (result.data ?? {}) as { mode?: string; emailSent?: boolean };
    const fr = data.mode === "link_request" ? "Cette personne a déjà un compte : un courriel lui demande de le relier à son espace." : "Un courriel d'invitation lui a été envoyé pour créer son accès.";
    const en = data.mode === "link_request" ? "This person already has an account: an email asks them to link it to their space." : "An invitation email was sent so they can create their access.";
    const failed = data.emailSent === false ? (lang === "fr" ? " Le courriel n'a pas pu partir : vous pouvez renvoyer l'invitation." : " The email could not be sent: you can send the invitation again.") : "";
    setNotice((lang === "fr" ? fr : en) + failed);
  };

  const names = useMemo(() => {
    const map = (list: Row[], label: (row: Row) => string) => new Map(list.map((row) => [String(row.id), label(row)]));
    return {
      properties: map(refs.properties, (row) => row.name),
      spaces: map(refs.spaces, (row) => row.code),
      parties: map(refs.parties, (row) => row.name),
      agreements: map(refs.agreements, (row) => `${row.partyName ?? ""} — ${refs.spaces.find((space) => space.id === row.spaceId)?.code ?? ""}`),
    };
  }, [refs]);

  const columns = columnsFor(entity, profile, lang, names, kind);
  const writable = canWrite;
  const hospitalityActions = new Set(profile.actions.map((action) => action.id));

  const removeLabel = entity === "properties" || entity === "parties" ? UI.archive : entity === "charges" ? UI.voidCharge : UI.delete;
  const remove = async (row: Row) => {
    if (!window.confirm(t(UI.confirmDelete, lang))) return;
    await run(await sectorApi("DELETE", `${base}/${row.id}`));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="h-10 w-64 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800"
          placeholder={t(UI.search, lang)}
          value={search}
          onChange={(event) => {
            setPage(1);
            setSearch(event.target.value);
          }}
        />
        {writable ? <Button onClick={() => setEditing("new")}>{t(UI.add, lang)}</Button> : <span className="text-sm text-muted-foreground">{t(UI.readOnly, lang)}</span>}
      </div>
      {message ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{message}</p> : null}
      {notice ? <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{notice}</p> : null}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              {columns.map((column) => (
                <th key={column.header} className="px-3 py-2 font-medium">{column.header}</th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={columns.length + 1}>{t(UI.loading, lang)}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={columns.length + 1}>{t(UI.empty, lang)}</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t">
                  {columns.map((column) => (
                    <td key={column.header} className="px-3 py-2">{column.cell(row)}</td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {writable ? (
                      <div className="flex justify-end gap-1">
                        {entity === "agreements" ? <StayButtons row={row} base={sector} actions={hospitalityActions} lang={lang} onDone={run} /> : null}
                        {entity === "parties" && hospitalityActions.has("invite-party") && row.status !== "archived" ? (
                          row.userId ? (
                            <span className="self-center px-1 text-xs text-emerald-700 dark:text-emerald-300">{lang === "fr" ? "Accès au portail ✓" : "Portal access ✓"}</span>
                          ) : row.email ? (
                            <Button size="sm" variant="outline" onClick={() => void invite(row)}>{lang === "fr" ? "Inviter au portail" : "Invite to portal"}</Button>
                          ) : null
                        ) : null}
                        {entity === "charges" && row.status === "pending" && Number(row.amountCents) > 0 ? (
                          <Button size="sm" variant="outline" data-quick-action="record-payment" onClick={() => setPaying(row)}>{t(UI.recordPayment, lang)}</Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => setEditing(row)}>{t(UI.edit, lang)}</Button>
                        {entity !== "agreements" && !(entity === "charges" && row.status !== "pending") ? (
                          <Button size="sm" variant="outline" onClick={() => void remove(row)}>{t(removeLabel, lang)}</Button>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t(UI.previous, lang)}</Button>
          <span>{t(UI.pageOf, lang)} {pagination.page} / {pagination.totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>{t(UI.next, lang)}</Button>
        </div>
      ) : null}
      {paying ? (
        <PaymentDialog
          sector={sector}
          charge={{
            id: String(paying.id),
            title: localizedChargeDescription(String(paying.description ?? ""), profile.chargeKinds.find((kind) => kind.id === paying.kind)?.label, lang),
            amountCents: Number(paying.amountCents) || 0,
            paidCents: Number(paying.paidCents) || 0,
          }}
          lang={lang}
          onClose={() => setPaying(null)}
          onSaved={() => {
            setPaying(null);
            setMessage(null);
            refresh();
          }}
        />
      ) : null}
      {editing ? (
        <EntityForm
          key={editing === "new" ? "new" : editing.id}
          sector={sector}
          profile={profile}
          entity={entity}
          kind={kind}
          refs={refs}
          lang={lang}
          row={editing === "new" ? null : editing}
          base={base}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function StayButtons({ row, base, actions, lang, onDone }: { row: Row; base: string; actions: Set<string>; lang: Lang; onDone: (result: ApiResult) => Promise<void> }) {
  const call = (action: string) => async () => onDone(await sectorApi("POST", `/api/sectors/${base}/actions/${action}`, { agreementId: row.id }));
  const text = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <>
      {actions.has("check-in") && row.status === "booked" ? <Button size="sm" onClick={() => void call("check-in")()}>{text("Arrivée", "Check in")}</Button> : null}
      {actions.has("check-out") && row.status === "in_house" ? <Button size="sm" onClick={() => void call("check-out")()}>{text("Départ", "Check out")}</Button> : null}
      {actions.has("cancel-stay") && row.status === "booked" ? <Button size="sm" variant="outline" onClick={() => void call("cancel-stay")()}>{text("Annuler", "Cancel")}</Button> : null}
    </>
  );
}

type Column = { header: string; cell: (row: Row) => React.ReactNode };

function columnsFor(entity: EntityName, profile: SectorProfile, lang: Lang, names: Record<"properties" | "spaces" | "parties" | "agreements", Map<string, string>>, kind?: RecordKindDef): Column[] {
  const label = (id: unknown) => optionLabel(profile, id, lang);
  const chargeStatus = (id: unknown) => optionLabel(profile, id, lang, CHARGE_STATUS_OPTIONS);
  switch (entity) {
    case "properties":
      return [
        { header: t(UI.name, lang), cell: (row) => row.name },
        { header: lang === "fr" ? "Ville" : "City", cell: (row) => row.address?.city ?? "" },
        ...profile.propertyFields.slice(0, 2).map((field) => ({ header: pick(field.label, lang), cell: (row: Row) => formatValue(field, row.attributes?.[field.key], lang) })),
        { header: t(UI.status, lang), cell: (row) => label(row.status) },
      ];
    case "spaces":
      return [
        { header: lang === "fr" ? "Code" : "Code", cell: (row) => row.code },
        { header: pick(profile.terms.property, lang), cell: (row) => names.properties.get(String(row.propertyId)) ?? "" },
        { header: t(UI.kind, lang), cell: (row) => label(row.spaceType) },
        { header: lang === "fr" ? (profile.capacityIsBeds ? "Lits" : "Capacité") : profile.capacityIsBeds ? "Beds" : "Capacity", cell: (row) => row.capacity ?? 1 },
        { header: t(UI.rate, lang), cell: (row) => (row.listRateCents ? money(row.listRateCents, lang) : "") },
        { header: t(UI.status, lang), cell: (row) => label(row.status) },
      ];
    case "parties":
      return [
        { header: t(UI.name, lang), cell: (row) => row.name },
        { header: t(UI.kind, lang), cell: (row) => label(row.kind) },
        { header: lang === "fr" ? "Courriel" : "Email", cell: (row) => row.email ?? "" },
        { header: lang === "fr" ? "Téléphone" : "Phone", cell: (row) => row.phone ?? "" },
      ];
    case "agreements":
      return [
        { header: t(UI.party, lang), cell: (row) => row.partyName },
        { header: t(UI.space, lang), cell: (row) => names.spaces.get(String(row.spaceId)) ?? "" },
        { header: t(UI.kind, lang), cell: (row) => label(row.agreementType) },
        { header: lang === "fr" ? "Dates" : "Dates", cell: (row) => `${shortDate(row.startDate, lang)} → ${shortDate(row.endDate, lang) || "…"}` },
        { header: t(UI.rate, lang), cell: (row) => (row.rateCents ? `${money(row.rateCents, lang)} / ${periodLabel(row.ratePeriod, lang)}`.replace(/ \/ $/, "") : "") },
        { header: t(UI.status, lang), cell: (row) => label(row.status) },
      ];
    case "charges":
      return [
        { header: lang === "fr" ? "Description" : "Description", cell: (row) => localizedChargeDescription(String(row.description ?? ""), profile.chargeKinds.find((kind) => kind.id === row.kind)?.label, lang) },
        { header: t(UI.kind, lang), cell: (row) => label(row.kind) },
        { header: pick(UI.charges.amount, lang), cell: (row) => money(row.amountCents, lang) },
        { header: pick(UI.charges.paid, lang), cell: (row) => money(row.paidCents, lang) },
        { header: pick(UI.charges.due, lang), cell: (row) => shortDate(row.dueDate, lang) },
        { header: t(UI.status, lang), cell: (row) => chargeStatus(row.status) },
      ];
    case "records":
      return [
        { header: t(UI.title, lang), cell: (row) => row.title },
        { header: t(UI.status, lang), cell: (row) => optionLabel(profile, row.status, lang, kind?.statuses ?? []) },
        { header: t(UI.date, lang), cell: (row) => shortDate(row.sortDate, lang) },
        ...(kind?.fields.slice(0, 2) ?? []).map((field) => ({ header: pick(field.label, lang), cell: (row: Row) => formatValue(field, row.data?.[field.key], lang) })),
      ];
  }
}

function formatValue(field: FieldDef, value: unknown, lang: Lang): string {
  if (value === undefined || value === null || value === "") return "";
  if (field.type === "money" && typeof value === "number") return money(value, lang);
  if (field.type === "percent") return `${value} %`;
  if (field.type === "boolean") return value ? (lang === "fr" ? "Oui" : "Yes") : lang === "fr" ? "Non" : "No";
  if (field.type === "date" || field.type === "datetime") return shortDate(String(value), lang) || String(value);
  return String(value);
}

type FormProps = Omit<Props, "canWrite" | "onChanged"> & { row: Row | null; base: string; onClose: () => void; onSaved: () => void };

function EntityForm({ profile, entity, kind, refs, lang, row, base, onClose, onSaved }: FormProps) {
  const editing = row !== null;
  const spec = useMemo(() => specFor(entity, profile, editing, kind), [entity, profile, editing, kind]);
  const [core, setCore] = useState<Record<string, unknown>>(() => {
    const initial: Record<string, unknown> = {};
    for (const field of spec.core) initial[field.key] = row ? toFormValue(field, entity === "properties" && ["street", "city", "province", "postalCode", "country"].includes(field.key) ? row.address?.[field.key] : row[field.key]) : undefined;
    if (!row && entity === "records" && kind) initial.status = kind.statuses[0]?.id;
    if (!row && entity === "agreements") initial.status = profile.agreementStatuses[0]?.id;
    return initial;
  });
  const [nested, setNested] = useState<Record<string, unknown>>(() => {
    const initial: Record<string, unknown> = {};
    const source = spec.nestedKey && row ? row[spec.nestedKey] ?? {} : {};
    for (const field of spec.nested) initial[field.key] = toFormValue(field, source[field.key]);
    return initial;
  });
  // Une seule propriété dans l'organisation : elle est déjà choisie (un novice n'a pas à deviner « — Aucun — »).
  const [links, setLinks] = useState<Record<string, string>>((): Record<string, string> => {
    const only = refs.properties.length === 1 ? String(refs.properties[0].id ?? "") : "";
    return !row && only && spec.refs.some((ref) => ref.key === "propertyId") ? { propertyId: only } : {};
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lists: Record<string, Row[]> = {
    propertyId: refs.properties,
    spaceId: refs.spaces,
    partyId: refs.parties,
    agreementId: refs.agreements,
  };
  const refName = (key: string, item: Row) => (key === "spaceId" ? item.code : key === "agreementId" ? `${item.partyName ?? ""} — ${refs.spaces.find((space) => space.id === item.spaceId)?.code ?? ""}` : item.name);

  const submit = async () => {
    setSaving(true);
    setError(null);
    const body: Record<string, unknown> = {};
    for (const field of spec.core) {
      const value = toApiValue(field, core[field.key]);
      // Solde et statut d'un frais : envoyés seulement s'ils ont été changés ici, pour ne pas écraser un paiement arrivé entre-temps.
      if (editing && entity === "charges" && (field.key === "status" || field.key === "paidCents") && value === (row?.[field.key] ?? undefined)) continue;
      if (value !== undefined) body[field.key] = value;
    }
    if (spec.nestedKey) {
      const data: Record<string, unknown> = {};
      for (const field of spec.nested) {
        const value = toApiValue(field, nested[field.key]);
        // En modification, un champ vidé est envoyé à null pour être retiré.
        if (value !== undefined) data[field.key] = value;
        else if (editing && row?.[spec.nestedKey]?.[field.key] !== undefined) data[field.key] = null;
      }
      body[spec.nestedKey] = data;
    }
    if (!editing) {
      for (const ref of spec.refs) if (links[ref.key]) body[ref.key] = links[ref.key];
      if (entity === "records" && kind) body.kind = kind.kind;
    } else if (entity === "records") {
      for (const ref of spec.refs) if (links[ref.key]) body[ref.key] = links[ref.key];
    }
    const finalResult = editing ? await sectorApi("PUT", `${base}/${row?.id}`, body) : await sectorApi("POST", base, body);
    setSaving(false);
    if (!finalResult.ok) {
      setError(errorText(finalResult, lang));
      return;
    }
    onSaved();
  };

  const labelOf = (id: string) => optionLabel(profile, id, lang, entity === "charges" ? CHARGE_STATUS_OPTIONS : (kind?.statuses ?? [])) || id;
  const title = entity === "records" && kind ? pick(kind.label, lang) : "";

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? t(UI.edit, lang) : t(UI.add, lang)} {title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {spec.refs
            .filter((ref) => !(editing && ref.createOnly))
            .map((ref) => (
              <div key={ref.key}>
                <label className="mb-1 block text-sm font-medium">{t(ref.label, lang)}{ref.required ? <span className="text-red-600"> *</span> : null}</label>
                <select
                  className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800"
                  value={links[ref.key] ?? (row ? String(row[ref.key] ?? "") : "")}
                  onChange={(event) => setLinks({ ...links, [ref.key]: event.target.value })}
                >
                  <option value="">{t(ref.required ? UI.choose : UI.none, lang)}</option>
                  {lists[ref.key].map((item) => (
                    <option key={item.id} value={item.id}>{refName(ref.key, item)}</option>
                  ))}
                </select>
              </div>
            ))}
          {spec.core.map((field) => (
            <FieldInput key={field.key} def={field} value={core[field.key]} onChange={(value) => setCore({ ...core, [field.key]: value })} lang={lang} profile={profile} labelOf={labelOf} />
          ))}
          {spec.nested.map((field) => (
            <FieldInput key={`n-${field.key}`} def={field} value={nested[field.key]} onChange={(value) => setNested({ ...nested, [field.key]: value })} lang={lang} profile={profile} />
          ))}
        </div>
        {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t(UI.cancel, lang)}</Button>
          <Button disabled={saving} onClick={() => void submit()}>{t(UI.save, lang)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
