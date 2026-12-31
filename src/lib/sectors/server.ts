import "server-only";

import mongoose from "mongoose";
import type { NextRequest, NextResponse } from "next/server";
import { createErrorResponse, createSuccessResponse, handleApiError, withAccessAndDB, type AuthenticatedAccessUser } from "@/lib/api-utils";
import { isPropertySector, type PropertySector } from "@/lib/platform/catalog";
import { denialResponse, resolveSectorAccess, type SectorContext } from "@/lib/platform/sector-access-server";
import { roleAllows, type AccessArea } from "@/lib/platform/access";
import SectorProperty from "@/models/SectorProperty";
import SectorSpace from "@/models/SectorSpace";
import SectorParty from "@/models/SectorParty";
import SectorAgreement from "@/models/SectorAgreement";
import SectorCharge from "@/models/SectorCharge";
import SectorRecord from "@/models/SectorRecord";
import { agreementConflicts, isOccupyingAt, startOfUtcDay, type AgreementLite } from "./calc/common";
import { bookingConflicts } from "./calc/industrial";
import { getSectorProfile, occupyingStatusIds } from "./profiles";
import { todayInQuebec } from "@/lib/portfolio/reports";
import { planChargePayment, type ChargePaymentInput } from "./charge-payments";
import { CHARGE_EDIT_CORE, CHARGE_PAYMENT_CORE, PROPERTY_CORE, agreementCore, chargeCreateCore, partyCore, spaceCore } from "./core-fields";
import type { FieldDef, RecordKindDef, SectorProfile } from "./types";
import { RATE_PERIODS } from "./types";
import { parseDateOnly, parseDateTime, validateFields, type ValidationResult } from "./validation";

export const ENTITIES = ["properties", "spaces", "parties", "agreements", "charges", "records"] as const;
export type Entity = (typeof ENTITIES)[number];
export type Operation = "list" | "get" | "create" | "update" | "delete";

const ENTITY_AREA: Record<Exclude<Entity, "records">, AccessArea> = {
  properties: "assets",
  spaces: "assets",
  parties: "occupancy",
  agreements: "occupancy",
  charges: "finance",
};

const MAX_LIMIT = 200;

export const oid = (value: unknown): mongoose.Types.ObjectId | null =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value) ? new mongoose.Types.ObjectId(value) : null;

type Doc = Record<string, unknown>;

/** Représentation JSON : `id` à la place de `_id`, dates en ISO, sans champ interne. */
export function serialize(doc: unknown): Doc {
  const plain = JSON.parse(JSON.stringify(doc)) as Doc;
  plain.id = plain._id;
  delete plain._id;
  delete plain.__v;
  return plain;
}

function bad(errors: Record<string, string>) {
  return createErrorResponse("validation_failed", 400, JSON.stringify(errors));
}

function fail(status: number, code: string) {
  return createErrorResponse(code, status);
}

function orgFilter(ctx: SectorContext): Doc {
  return { organizationId: new mongoose.Types.ObjectId(ctx.organizationId), sector: ctx.sector };
}

function scopeIds(ctx: SectorContext) {
  return (ctx.propertyScope ?? []).map(oid).filter((id): id is mongoose.Types.ObjectId => id !== null);
}

/** Filtre de base d'une entité : toujours l'organisation et le secteur, plus les immeubles assignés s'il y en a. */
export function baseFilter(ctx: SectorContext, entity: Entity): Doc {
  const filter = orgFilter(ctx);
  if (!ctx.propertyScope) return filter;
  if (entity === "properties") return { ...filter, _id: { $in: scopeIds(ctx) } };
  if (entity === "parties") return { ...filter, $or: [{ createdBy: ctx.user.id }] };
  return { ...filter, propertyId: { $in: scopeIds(ctx) } };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function model(entity: Entity): mongoose.Model<any> {
  switch (entity) {
    case "properties": return SectorProperty;
    case "spaces": return SectorSpace;
    case "parties": return SectorParty;
    case "agreements": return SectorAgreement;
    case "charges": return SectorCharge;
    case "records": return SectorRecord;
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------------------------
// Champs de base (hors attributs propres au secteur)


function combine(...results: ValidationResult[]): { ok: true; values: Record<string, string | number | boolean>[] } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const values: Record<string, string | number | boolean>[] = [];
  for (const result of results) {
    if (result.ok) values.push(result.value);
    else Object.assign(errors, result.errors);
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values };
}

/** Fusionne les attributs : un champ vidé est supprimé, un champ absent est conservé. */
function mergeAttributes(existing: Doc, source: unknown, defs: readonly FieldDef[], validated: Record<string, unknown>): Doc {
  const merged = { ...existing, ...validated };
  const input = source && typeof source === "object" ? (source as Doc) : {};
  for (const def of defs) {
    const raw = input[def.key];
    if (def.key in input && (raw === null || raw === "")) delete merged[def.key];
  }
  return merged;
}

async function findRef(ctx: SectorContext, entity: "properties" | "spaces" | "parties" | "agreements", id: unknown) {
  const objectId = oid(id);
  if (!objectId) return null;
  const filter = baseFilter(ctx, entity);
  if (entity === "parties") delete filter.$or; // une entente peut viser un occupant créé par quelqu'un d'autre, la visibilité se règle à la lecture
  return model(entity).findOne({ $and: [filter, { _id: objectId }] }).lean() as Promise<Doc | null>;
}

// ---------------------------------------------------------------------------------------------
// Synchronisation du statut d'un espace

export async function syncSpaceStatus(ctx: Pick<SectorContext, "organizationId" | "sector">, profile: SectorProfile, spaceId: unknown, asOf = new Date()) {
  const id = typeof spaceId === "string" ? oid(spaceId) : (spaceId as mongoose.Types.ObjectId);
  if (!id) return;
  const space = await SectorSpace.findOne({ _id: id, organizationId: ctx.organizationId, sector: ctx.sector }).lean();
  if (!space || space.status === "maintenance" || space.status === "offline") return;
  const occupying = occupyingStatusIds(profile);
  const agreements = await SectorAgreement.find({ organizationId: ctx.organizationId, spaceId: id, status: { $in: occupying } }).lean();
  const today = startOfUtcDay(asOf);
  const now = agreements.some((agreement) => isOccupyingAt(liteAgreement(agreement), today, occupying));
  const future = agreements.some((agreement) => startOfUtcDay(agreement.startDate) > today);
  const status = now ? "occupied" : future ? "reserved" : "vacant";
  if (status !== space.status) await SectorSpace.updateOne({ _id: id }, { $set: { status } });
}

export function liteAgreement(agreement: Doc): AgreementLite {
  return {
    id: String(agreement._id),
    spaceId: String(agreement.spaceId),
    propertyId: String(agreement.propertyId),
    status: String(agreement.status),
    startDate: agreement.startDate as Date,
    endDate: (agreement.endDate as Date | undefined) ?? null,
    rateCents: Number(agreement.rateCents ?? 0),
    ratePeriod: (agreement.ratePeriod as AgreementLite["ratePeriod"]) ?? "month",
    partyId: agreement.partyId ? String(agreement.partyId) : undefined,
  };
}

function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: number }).code === 11000;
}

// ---------------------------------------------------------------------------------------------
// Liste

async function list(ctx: SectorContext, entity: Entity, request: NextRequest, profile: SectorProfile) {
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(params.get("limit") ?? "50", 10) || 50));
  const filter: Doc = { $and: [baseFilter(ctx, entity)] };
  const search = (params.get("search") ?? "").trim().slice(0, 80);
  const match = (key: string, value: string | null) => {
    if (value) filter[key] = value;
  };
  const matchId = (key: string, value: string | null) => {
    if (!value) return;
    filter[key] = oid(value) ?? new mongoose.Types.ObjectId("000000000000000000000000");
  };
  let sort: Record<string, 1 | -1> = { createdAt: -1 };

  switch (entity) {
    case "properties":
      match("status", params.get("status") ?? "active");
      if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };
      sort = { name: 1 };
      break;
    case "spaces":
      match("status", params.get("status"));
      match("spaceType", params.get("spaceType"));
      matchId("propertyId", params.get("propertyId"));
      if (search) filter.code = { $regex: escapeRegex(search), $options: "i" };
      sort = { code: 1 };
      break;
    case "parties":
      match("kind", params.get("kind"));
      match("status", params.get("status") ?? "active");
      if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };
      sort = { name: 1 };
      break;
    case "agreements":
      match("status", params.get("status"));
      matchId("spaceId", params.get("spaceId"));
      matchId("propertyId", params.get("propertyId"));
      matchId("partyId", params.get("partyId"));
      if (search) filter.partyName = { $regex: escapeRegex(search), $options: "i" };
      sort = { startDate: -1 };
      break;
    case "charges":
      match("status", params.get("status"));
      match("kind", params.get("kind"));
      matchId("agreementId", params.get("agreementId"));
      matchId("partyId", params.get("partyId"));
      matchId("propertyId", params.get("propertyId"));
      if (params.get("overdue") === "1") Object.assign(filter, { status: "pending", dueDate: { $lt: startOfUtcDay(new Date()) } });
      if (search) filter.description = { $regex: escapeRegex(search), $options: "i" };
      sort = { dueDate: -1 };
      break;
    case "records": {
      const kind = params.get("kind");
      const allowedKinds = profile.records.filter((record) => roleAllows(ctx.role, record.area ?? "operations", "read")).map((record) => record.kind);
      if (kind) {
        if (!allowedKinds.includes(kind)) return fail(403, "role_forbidden");
        filter.kind = kind;
      } else {
        filter.kind = { $in: allowedKinds };
      }
      match("status", params.get("status"));
      matchId("propertyId", params.get("propertyId"));
      matchId("spaceId", params.get("spaceId"));
      matchId("agreementId", params.get("agreementId"));
      if (search) filter.title = { $regex: escapeRegex(search), $options: "i" };
      sort = { sortDate: -1, createdAt: -1 };
      break;
    }
  }

  const [items, total] = await Promise.all([
    model(entity).find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    model(entity).countDocuments(filter),
  ]);
  return createSuccessResponse(items.map(serialize), undefined, { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
}

// ---------------------------------------------------------------------------------------------
// Création et mise à jour

type Written = { ok: true; response: NextResponse } | { ok: false; response: NextResponse };

async function writeProperty(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  const partial = !!existing;
  if (!existing && ctx.propertyScope) return { ok: false, response: fail(403, "role_forbidden") };
  const checked = combine(validateFields(PROPERTY_CORE, body, { partial }), validateFields(profile.propertyFields, body.attributes, { partial }));
  if (!checked.ok) return { ok: false, response: bad(checked.errors) };
  const [core, attributes] = checked.values;
  const patch: Doc = {};
  for (const key of ["name", "code", "areaSqft"] as const) if (key in core) patch[key] = core[key];
  const address = { ...((existing?.address as Doc | undefined) ?? {}) };
  for (const key of ["street", "city", "province", "postalCode", "country"] as const) if (key in core) address[key] = core[key];
  patch.address = address;
  patch.attributes = mergeAttributes((existing?.attributes as Doc) ?? {}, body.attributes, profile.propertyFields, attributes);
  if (existing) {
    const updated = await SectorProperty.findOneAndUpdate({ _id: existing._id, ...orgFilter(ctx) }, { $set: patch }, { new: true }).lean();
    return { ok: true, response: createSuccessResponse(serialize(updated)) };
  }
  const created = await SectorProperty.create({ ...orgFilter(ctx), ...patch, createdBy: ctx.user.id });
  return { ok: true, response: createSuccessResponse(serialize(created.toObject()), undefined, 201) };
}

async function writeSpace(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  const partial = !!existing;
  const checked = combine(validateFields(spaceCore(profile), body, { partial }), validateFields(profile.spaceFields, body.attributes, { partial }));
  if (!checked.ok) return { ok: false, response: bad(checked.errors) };
  const [values, attributes] = checked.values;
  const patch: Doc = { ...values };
  patch.attributes = mergeAttributes((existing?.attributes as Doc) ?? {}, body.attributes, profile.spaceFields, attributes);
  if (existing) {
    try {
      const updated = await SectorSpace.findOneAndUpdate({ _id: existing._id, ...orgFilter(ctx) }, { $set: patch }, { new: true }).lean();
      // Le statut vient des ententes : un « Occupé » écrit à la main sans entente est recalculé (seuls Maintenance et Hors service restent au choix).
      if (updated) await syncSpaceStatus(ctx, profile, updated._id);
      const settled = updated ? await SectorSpace.findById(updated._id).lean() : updated;
      return { ok: true, response: createSuccessResponse(serialize(settled)) };
    } catch (error) {
      if (isDuplicateKey(error)) return { ok: false, response: fail(409, "duplicate_code") };
      throw error;
    }
  }
  const property = await findRef(ctx, "properties", body.propertyId);
  if (!property || property.status !== "active") return { ok: false, response: fail(404, "property_not_found") };
  if (!patch.ratePeriod) patch.ratePeriod = profile.defaultRatePeriod;
  try {
    const created = await SectorSpace.create({ ...orgFilter(ctx), ...patch, propertyId: property._id, createdBy: ctx.user.id });
    await syncSpaceStatus(ctx, profile, created._id);
    const settled = await SectorSpace.findById(created._id).lean();
    return { ok: true, response: createSuccessResponse(serialize(settled), undefined, 201) };
  } catch (error) {
    if (isDuplicateKey(error)) return { ok: false, response: fail(409, "duplicate_code") };
    throw error;
  }
}

async function writeParty(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  const partial = !!existing;
  const checked = combine(validateFields(partyCore(profile), body, { partial }), validateFields(profile.partyFields, body.attributes, { partial }));
  if (!checked.ok) return { ok: false, response: bad(checked.errors) };
  const [values, attributes] = checked.values;
  const patch: Doc = { ...values };
  patch.attributes = mergeAttributes((existing?.attributes as Doc) ?? {}, body.attributes, profile.partyFields, attributes);
  if (existing) {
    const updated = await SectorParty.findOneAndUpdate({ _id: existing._id, ...orgFilter(ctx) }, { $set: patch }, { new: true }).lean();
    return { ok: true, response: createSuccessResponse(serialize(updated)) };
  }
  const created = await SectorParty.create({ ...orgFilter(ctx), ...patch, createdBy: ctx.user.id });
  return { ok: true, response: createSuccessResponse(serialize(created.toObject()), undefined, 201) };
}

async function writeAgreement(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  const partial = !!existing;
  const statusIds = profile.agreementStatuses.map((status) => status.id);
  // La fin est vérifiée plus bas (obligatoire selon le secteur) : ici elle n'est pas exigée champ par champ.
  const core = agreementCore(profile).map((field) => (field.key === "endDate" ? { ...field, required: false } : field));
  const checked = combine(validateFields(core, body, { partial }), validateFields(profile.agreementFields, body.terms, { partial }));
  if (!checked.ok) return { ok: false, response: bad(checked.errors) };
  const [values, terms] = checked.values;

  const current = existing ?? {};
  const status = String(values.status ?? current.status ?? statusIds[0]);
  if (existing) {
    const previous = profile.agreementStatuses.find((candidate) => candidate.id === existing.status);
    if (previous?.terminal && values.status && values.status !== existing.status) return { ok: false, response: fail(409, "agreement_closed") };
    if (previous?.terminal && Object.keys(values).some((key) => key !== "notes" && key !== "status")) return { ok: false, response: fail(409, "agreement_closed") };
  }

  let space: Doc | null;
  let party: Doc | null = null;
  if (existing) {
    space = (await SectorSpace.findOne({ _id: existing.spaceId, ...orgFilter(ctx) }).lean()) as Doc | null;
    if (existing.partyId) party = (await SectorParty.findOne({ _id: existing.partyId, ...orgFilter(ctx) }).lean()) as Doc | null;
  } else {
    space = await findRef(ctx, "spaces", body.spaceId);
    if (!space) return { ok: false, response: fail(404, "space_not_found") };
    if (body.partyId) {
      party = await findRef(ctx, "parties", body.partyId);
      if (!party) return { ok: false, response: fail(404, "party_not_found") };
    }
  }
  if (!space) return { ok: false, response: fail(404, "space_not_found") };

  const start = parseDateOnly(values.startDate ?? (existing ? (existing.startDate as Date).toISOString().slice(0, 10) : undefined));
  const endSource = "endDate" in values ? values.endDate : existing && body.endDate === undefined && (existing.endDate as Date | undefined) ? (existing.endDate as Date).toISOString().slice(0, 10) : undefined;
  const end = endSource ? parseDateOnly(endSource) : null;
  const errors: Record<string, string> = {};
  if (profile.agreementRequiresEnd && !end) errors.endDate = "required";
  if (start && end && end <= start) errors.endDate = "end_before_start";
  const partyName = String(values.partyName ?? current.partyName ?? party?.name ?? "").trim();
  if (!partyName) errors.partyName = "required";
  if (Object.keys(errors).length) return { ok: false, response: bad(errors) };

  const occupying = occupyingStatusIds(profile);
  if (occupying.includes(status) && start) {
    const others = await SectorAgreement.find({ organizationId: ctx.organizationId, spaceId: space._id, status: { $in: occupying } }).lean();
    const conflicts = agreementConflicts(
      others.map(liteAgreement),
      { id: existing ? String(existing._id) : undefined, spaceId: String(space._id), startDate: start, endDate: end },
      occupying,
      profile.capacityIsBeds ? Number(space.capacity ?? 1) : 1,
    );
    if (conflicts.length) return { ok: false, response: createErrorResponse("space_conflict", 409, JSON.stringify(conflicts.map((agreement) => agreement.id))) };
  }

  const patch: Doc = { ...values, status, partyName, startDate: start, terms: mergeAttributes((existing?.terms as Doc) ?? {}, body.terms, profile.agreementFields, terms) };
  if (end) patch.endDate = end;
  else delete patch.endDate;
  if (!existing) patch.ratePeriod = values.ratePeriod ?? profile.defaultRatePeriod;

  if (existing) {
    const unset: Doc = !end && "endDate" in body ? { endDate: 1 } : {};
    const updated = await SectorAgreement.findOneAndUpdate(
      { _id: existing._id, ...orgFilter(ctx) },
      { $set: patch, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true },
    ).lean();
    await syncSpaceStatus(ctx, profile, space._id);
    return { ok: true, response: createSuccessResponse(serialize(updated)) };
  }
  const created = await SectorAgreement.create({
    ...orgFilter(ctx),
    ...patch,
    propertyId: space.propertyId,
    spaceId: space._id,
    partyId: party?._id,
    createdBy: ctx.user.id,
  });
  await syncSpaceStatus(ctx, profile, space._id);
  return { ok: true, response: createSuccessResponse(serialize(created.toObject()), undefined, 201) };
}

async function writeCharge(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  if (existing) {
    if (existing.status === "void") return { ok: false, response: fail(409, "charge_void") };
    const checked = validateFields([...CHARGE_EDIT_CORE, ...CHARGE_PAYMENT_CORE], body, { partial: true });
    if (!checked.ok) return { ok: false, response: bad(checked.errors) };
    const { status, paidCents, paymentCents, paymentDate, paymentMethod, ...fields } = checked.value;
    const now = new Date();
    const plan = planChargePayment(
      existing,
      { status, paidCents, paymentCents, paymentDate, paymentMethod } as ChargePaymentInput,
      { today: todayInQuebec(now), now, userId: ctx.user.id },
    );
    if (!plan.ok) return { ok: false, response: fail(plan.status, plan.code) };
    const patch: Doc = { ...fields, ...plan.set };
    if (patch.dueDate) patch.dueDate = parseDateOnly(patch.dueDate);
    const updated = await SectorCharge.findOneAndUpdate(
      // Le solde doit être celui qu'on vient de lire : deux encaissements simultanés ne s'écrasent pas.
      { _id: existing._id, ...orgFilter(ctx), status: existing.status, paidCents: existing.paidCents ?? null },
      {
        $set: patch,
        ...(plan.clearPaidAt ? { $unset: { paidAt: 1 } } : {}),
        ...(plan.entries.length ? { $push: { payments: { $each: plan.entries } } } : {}),
      },
      { new: true },
    ).lean();
    if (!updated) return { ok: false, response: fail(409, "charge_changed") };
    return { ok: true, response: createSuccessResponse(serialize(updated)) };
  }

  const kind = typeof body.kind === "string" ? body.kind : "";
  const signedKinds = ["adjustment", "refund"];
  const checked = validateFields(chargeCreateCore(profile), body);
  const errors: Record<string, string> = checked.ok ? {} : { ...checked.errors };
  const amount = body.amountCents;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount)) errors.amountCents = "invalid";
  else if (amount < 0 && !signedKinds.includes(kind)) errors.amountCents = "out_of_range";
  if (Object.keys(errors).length || !checked.ok) return { ok: false, response: bad(errors) };

  let propertyId: unknown;
  let spaceId: unknown;
  let partyId: unknown;
  let agreementId: unknown;
  if (body.agreementId) {
    const agreement = await findRef(ctx, "agreements", body.agreementId);
    if (!agreement) return { ok: false, response: fail(404, "agreement_not_found") };
    ({ propertyId, spaceId, partyId } = agreement);
    agreementId = agreement._id;
  } else {
    if (body.propertyId) {
      const property = await findRef(ctx, "properties", body.propertyId);
      if (!property) return { ok: false, response: fail(404, "property_not_found") };
      propertyId = property._id;
    }
    if (body.spaceId) {
      const space = await findRef(ctx, "spaces", body.spaceId);
      if (!space) return { ok: false, response: fail(404, "space_not_found") };
      spaceId = space._id;
      propertyId = space.propertyId;
    }
    if (body.partyId) {
      const party = await findRef(ctx, "parties", body.partyId);
      if (!party) return { ok: false, response: fail(404, "party_not_found") };
      partyId = party._id;
    }
  }
  if (ctx.propertyScope && !propertyId) return { ok: false, response: bad({ propertyId: "required" }) };
  // Le préfixe « legacy: » appartient à l'outil de copie du résidentiel d'origine (il en fait la clé d'une facture copiée).
  if (typeof checked.value.reference === "string" && checked.value.reference.trim().toLowerCase().startsWith("legacy:")) {
    return { ok: false, response: bad({ reference: "reserved_prefix" }) };
  }
  try {
    const created = await SectorCharge.create({
      ...orgFilter(ctx),
      propertyId, spaceId, partyId, agreementId,
      kind: checked.value.kind,
      description: checked.value.description,
      amountCents: amount,
      dueDate: parseDateOnly(checked.value.dueDate),
      reference: checked.value.reference || undefined,
      createdBy: ctx.user.id,
    });
    return { ok: true, response: createSuccessResponse(serialize(created.toObject()), undefined, 201) };
  } catch (error) {
    if (isDuplicateKey(error)) return { ok: false, response: fail(409, "duplicate_reference") };
    throw error;
  }
}

function recordTitle(kind: RecordKindDef, body: Doc, data: Record<string, unknown>): string {
  const given = typeof body.title === "string" ? body.title.trim() : "";
  if (given) return given.slice(0, 200);
  const fromFields = (kind.titleFields ?? []).map((key) => String(data[key] ?? "")).filter(Boolean).join(" ");
  return fromFields ? `${kind.label.fr} ${fromFields}`.slice(0, 200) : "";
}

function sortDateOf(kind: RecordKindDef, data: Record<string, unknown>): Date | undefined {
  const raw = kind.dateField ? data[kind.dateField] : undefined;
  if (typeof raw !== "string") return undefined;
  return parseDateTime(raw) ?? parseDateOnly(raw) ?? undefined;
}

async function writeRecord(ctx: SectorContext, profile: SectorProfile, body: Doc, existing?: Doc): Promise<Written> {
  const kindId = String(existing?.kind ?? body.kind ?? "");
  const kind = profile.records.find((candidate) => candidate.kind === kindId);
  if (!kind) return { ok: false, response: bad({ kind: "invalid" }) };
  if (!roleAllows(ctx.role, kind.area ?? "operations", "write")) return { ok: false, response: fail(403, "role_forbidden") };
  const partial = !!existing;

  const checked = validateFields(kind.fields, body.data, { partial });
  if (!checked.ok) return { ok: false, response: bad(checked.errors) };
  const data = mergeAttributes((existing?.data as Doc) ?? {}, body.data, kind.fields, checked.value);
  const statusIds = kind.statuses.map((status) => status.id);
  const status = String(body.status ?? existing?.status ?? statusIds[0]);
  if (!statusIds.includes(status)) return { ok: false, response: bad({ status: "invalid" }) };
  const title = recordTitle(kind, body, data) || String(existing?.title ?? "");
  if (!title) return { ok: false, response: bad({ title: "required" }) };

  const refs: Doc = {};
  for (const [key, entity] of [["propertyId", "properties"], ["spaceId", "spaces"], ["partyId", "parties"], ["agreementId", "agreements"]] as const) {
    if (body[key] === undefined && existing) continue;
    if (body[key] === undefined || body[key] === null || body[key] === "") continue;
    const found = await findRef(ctx, entity, body[key]);
    if (!found) return { ok: false, response: fail(404, `${key.replace("Id", "")}_not_found`) };
    refs[key] = found._id;
    if (key === "spaceId" && !body.propertyId && !existing) refs.propertyId = found.propertyId;
  }
  if (ctx.propertyScope && !existing && !refs.propertyId) return { ok: false, response: bad({ propertyId: "required" }) };

  // Règles propres à certains enregistrements
  const effectiveSpace = (refs.spaceId ?? existing?.spaceId) as mongoose.Types.ObjectId | undefined;
  if (profile.sector === "industrial" && kind.kind === "dock_booking" && status !== "cancelled") {
    const start = parseDateTime(data.startAt);
    const end = parseDateTime(data.endAt);
    if (!effectiveSpace) return { ok: false, response: bad({ spaceId: "required" }) };
    if (!start || !end || end <= start) return { ok: false, response: bad({ endAt: "end_before_start" }) };
    const dock = await SectorSpace.findOne({ _id: effectiveSpace, ...orgFilter(ctx) }).lean();
    if (!dock || dock.spaceType !== "dock_door") return { ok: false, response: bad({ spaceId: "not_a_dock" }) };
    const others = await SectorRecord.find({ ...orgFilter(ctx), kind: "dock_booking", spaceId: effectiveSpace, status: { $ne: "cancelled" } }).lean();
    const conflicts = bookingConflicts(
      others.flatMap((other) => {
        const s = parseDateTime((other.data as Doc).startAt);
        const e = parseDateTime((other.data as Doc).endAt);
        return s && e ? [{ id: String(other._id), resourceId: String(effectiveSpace), start: s, end: e }] : [];
      }),
      { id: existing ? String(existing._id) : undefined, resourceId: String(effectiveSpace), start, end },
    );
    if (conflicts.length) return { ok: false, response: createErrorResponse("dock_conflict", 409, JSON.stringify(conflicts.map((booking) => booking.id))) };
  }
  if (profile.sector === "condominiums" && kind.kind === "ballot" && !existing) {
    const motionId = oid(data.motionId);
    if (!motionId || !effectiveSpace) return { ok: false, response: bad({ motionId: "required", spaceId: "required" }) };
    const motion = await SectorRecord.findOne({ _id: motionId, ...orgFilter(ctx), kind: "motion" }).lean();
    if (!motion) return { ok: false, response: fail(404, "motion_not_found") };
    if (motion.status !== "open") return { ok: false, response: fail(409, "voting_closed") };
    const already = await SectorRecord.exists({ ...orgFilter(ctx), kind: "ballot", spaceId: effectiveSpace, status: "cast", "data.motionId": String(motionId) });
    if (already) return { ok: false, response: fail(409, "already_voted") };
  }

  const sortDate = sortDateOf(kind, data);
  if (existing) {
    const updated = await SectorRecord.findOneAndUpdate({ _id: existing._id, ...orgFilter(ctx) }, { $set: { title, status, data, ...refs, sortDate } }, { new: true }).lean();
    return { ok: true, response: createSuccessResponse(serialize(updated)) };
  }
  const created = await SectorRecord.create({ ...orgFilter(ctx), kind: kind.kind, title, status, data, sortDate, ...refs, createdBy: ctx.user.id });
  return { ok: true, response: createSuccessResponse(serialize(created.toObject()), undefined, 201) };
}

// ---------------------------------------------------------------------------------------------
// Suppression

async function remove(ctx: SectorContext, profile: SectorProfile, entity: Entity, existing: Doc) {
  const org = orgFilter(ctx);
  switch (entity) {
    case "properties": {
      const occupying = occupyingStatusIds(profile);
      if (await SectorAgreement.exists({ ...org, propertyId: existing._id, status: { $in: occupying } })) return fail(409, "property_has_active_agreements");
      await SectorProperty.updateOne({ _id: existing._id, ...org }, { $set: { status: "archived" } });
      return createSuccessResponse({ id: String(existing._id), status: "archived" });
    }
    case "spaces": {
      const used = (await SectorAgreement.exists({ ...org, spaceId: existing._id })) || (await SectorCharge.exists({ ...org, spaceId: existing._id })) || (await SectorRecord.exists({ ...org, spaceId: existing._id }));
      if (used) return fail(409, "space_in_use");
      await SectorSpace.deleteOne({ _id: existing._id, ...org });
      return createSuccessResponse({ id: String(existing._id), deleted: true });
    }
    case "parties":
      await SectorParty.updateOne({ _id: existing._id, ...org }, { $set: { status: "archived" } });
      return createSuccessResponse({ id: String(existing._id), status: "archived" });
    case "charges": {
      if (existing.status === "void") return createSuccessResponse({ id: String(existing._id), status: "void" });
      if (existing.status === "paid" || Number(existing.paidCents) > 0) return fail(409, "refund_required");
      const voided = await SectorCharge.updateOne({ _id: existing._id, ...org, status: existing.status, paidCents: existing.paidCents ?? null }, { $set: { status: "void" } });
      if (voided.matchedCount === 0) return fail(409, "charge_changed");
      return createSuccessResponse({ id: String(existing._id), status: "void" });
    }
    case "records": {
      const kind = profile.records.find((candidate) => candidate.kind === existing.kind);
      if (!kind || !roleAllows(ctx.role, kind.area ?? "operations", "write")) return fail(403, "role_forbidden");
      await SectorRecord.deleteOne({ _id: existing._id, ...org });
      return createSuccessResponse({ id: String(existing._id), deleted: true });
    }
    case "agreements":
      return fail(405, "use_status_to_close_an_agreement");
  }
}

// ---------------------------------------------------------------------------------------------
// Point d'entrée des routes /api/sectors/[sector]/[entity] et /[entity]/[id]

type RouteContext = { params?: Promise<Record<string, string | string[]>> };

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function sectorEntityHandler(operation: Operation) {
  return withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest, routeContext: RouteContext) => {
    try {
      const params = (await routeContext?.params) ?? {};
      const sector = one(params.sector);
      const entity = one(params.entity);
      const id = one(params.id);
      if (!isPropertySector(sector) || !(ENTITIES as readonly string[]).includes(entity ?? "")) return fail(404, "not_found");
      const profile = getSectorProfile(sector);
      if (!profile) return fail(404, "sector_uses_original_screens");
      const entityName = entity as Entity;

      const level = operation === "list" || operation === "get" ? "read" : "write";
      let area: AccessArea = entityName === "records" ? "operations" : ENTITY_AREA[entityName];

      let existing: Doc | null = null;
      let body: Doc = {};
      if (operation === "create" || operation === "update") {
        const parsed: unknown = await request.json().catch(() => null);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(400, "invalid_body");
        body = parsed as Doc;
      }

      // Pour les enregistrements, la zone d'accès dépend du type.
      if (entityName === "records") {
        let kindId = request.nextUrl.searchParams.get("kind") ?? (typeof body.kind === "string" ? body.kind : undefined);
        if (id) {
          const objectId = oid(id);
          if (!objectId) return fail(404, "not_found");
          // Lecture préalable limitée à l'organisation pour connaître le type ; l'accès réel est vérifié juste après.
          const probe = await SectorRecord.findOne({ _id: objectId, sector }).select("organizationId kind").lean();
          kindId = probe?.kind;
        }
        const kind = profile.records.find((candidate) => candidate.kind === kindId);
        if (kind?.area) area = kind.area;
      }

      const access = await resolveSectorAccess(user, sector as PropertySector, area, level);
      if (!access.ok) return denialResponse(access.reason);
      const ctx = access.context;

      if (id) {
        const objectId = oid(id);
        if (!objectId) return fail(404, "not_found");
        // $and : le filtre d'immeubles assignés porte aussi sur _id et ne doit pas être écrasé par l'identifiant demandé.
        existing = (await model(entityName).findOne({ $and: [baseFilter(ctx, entityName), { _id: objectId }] }).lean()) as Doc | null;
        if (!existing) return fail(404, "not_found");
      }

      switch (operation) {
        case "list": return await list(ctx, entityName, request, profile);
        case "get": return createSuccessResponse(serialize(existing));
        case "delete": return await remove(ctx, profile, entityName, existing as Doc);
        case "create":
        case "update": {
          const writers = { properties: writeProperty, spaces: writeSpace, parties: writeParty, agreements: writeAgreement, charges: writeCharge, records: writeRecord } as const;
          const result = await writers[entityName](ctx, profile, body, existing ?? undefined);
          return result.response;
        }
      }
    } catch (error) {
      return handleApiError(error);
    }
  });
}
