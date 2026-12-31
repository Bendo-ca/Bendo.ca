import "server-only";

import mongoose from "mongoose";
import { createErrorResponse, createSuccessResponse } from "@/lib/api-utils";
import { roleAllows, type AccessArea } from "@/lib/platform/access";
import { ACTION_ACCESS } from "./action-access";
import type { PropertySector } from "@/lib/platform/catalog";
import type { SectorContext } from "@/lib/platform/sector-access-server";
import SectorProperty from "@/models/SectorProperty";
import SectorSpace from "@/models/SectorSpace";
import SectorParty from "@/models/SectorParty";
import SectorAgreement from "@/models/SectorAgreement";
import SectorCharge from "@/models/SectorCharge";
import SectorRecord from "@/models/SectorRecord";
import { addDays, monthlyEquivalentCents, prorateMonthCents, startOfUtcDay } from "./calc/common";
import { camReconciliation, dcfValueCents, directCapitalizationValueCents, escalatedRentPsfCents } from "./calc/commercial";
import { allocateByShare, monthlyFeeSchedule, requiredAnnualContributionCents, reserveProjection, tallyBallots, validateShares } from "./calc/condominiums";
import { DEFAULT_DELINQUENCY_POLICY, daysLate, delinquencyStage, suggestListRateCents } from "./calc/self-storage";
import { assignMoveSlots, suggestRoommatePairs, type RoommateProfile } from "./calc/student";
import { accommodationTaxCents, availableRooms, cancellationFeeCents, nightsToPost, type Stay } from "./calc/hospitality";
import { computeDashboard, type DashboardInput } from "./dashboard";
import { getSectorProfile, occupyingStatusIds } from "./profiles";
import { liteAgreement, oid, syncSpaceStatus } from "./server";
import { invitePartyAction } from "./invite-party";
import type { SectorProfile } from "./types";
import { parseDateOnly, parseDateTime, toDateOnly } from "./validation";

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Outcome = { status?: number; data: unknown } | { error: string; status: number; detail?: string };

export type ActionDef = {
  run: (ctx: SectorContext, profile: SectorProfile, body: Doc) => Promise<Outcome>;
};

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const org = (ctx: SectorContext) => ({ organizationId: new mongoose.Types.ObjectId(ctx.organizationId), sector: ctx.sector });
/** Filtre d'immeubles actifs : organisation + secteur, immeubles assignés, et immeuble demandé — tous combinés avec $and pour qu'aucun ne remplace l'autre. */
const activePropertiesQuery = (ctx: SectorContext, requested?: unknown): Doc => {
  const clauses: Doc[] = [{ ...org(ctx), status: "active" }];
  if (ctx.propertyScope) clauses.push({ _id: { $in: ctx.propertyScope.map(oid).filter(Boolean) } });
  if (requested !== undefined && requested !== null && requested !== "") {
    const wanted = requested instanceof mongoose.Types.ObjectId ? requested : oid(requested);
    clauses.push({ _id: { $in: wanted ? [wanted] : [] } });
  }
  return { $and: clauses };
};
const propertyFilter = (ctx: SectorContext): Doc => (ctx.propertyScope ? { propertyId: { $in: ctx.propertyScope.map(oid).filter(Boolean) } } : {});
const ymOf = (date: Date) => date.toISOString().slice(0, 7);

function parseMonth(value: unknown): Date | null {
  if (value === undefined || value === null || value === "") {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1));
}

async function insertCharges(docs: Doc[]) {
  if (docs.length === 0) return;
  try {
    await SectorCharge.insertMany(docs, { ordered: false });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000 && !((error as { writeErrors?: { code?: number }[] }).writeErrors ?? []).every((e) => e.code === 11000)) throw error;
  }
}

/** Ne garde que les charges dont la référence n'existe pas encore : relancer une génération ne crée jamais de doublon. */
async function insertMissing(ctx: SectorContext, docs: Doc[]) {
  const references = docs.map((doc) => doc.reference as string);
  const existing = references.length ? await SectorCharge.find({ organizationId: ctx.organizationId, reference: { $in: references } }).select("reference").lean() : [];
  const known = new Set(existing.map((charge) => charge.reference));
  const missing = docs.filter((doc) => !known.has(doc.reference));
  await insertCharges(missing);
  return { created: missing.length, skipped: docs.length - missing.length, totalCents: missing.reduce((sum, doc) => sum + Number(doc.amountCents), 0) };
}

// ---------------------------------------------------------------------------------------------
// Chargement des données pour le tableau de bord et les rapports

export async function loadDashboardInput(ctx: SectorContext, profile: SectorProfile, asOf: Date, propertyId?: string | null): Promise<DashboardInput & { truncated: boolean }> {
  const LIMIT = 20_000;
  // Immeubles assignés et immeuble demandé sont combinés avec $and : le second ne remplace jamais le premier.
  const requested = propertyId ? [oid(propertyId)].filter(Boolean) : null;
  const filter: Doc = { $and: [org(ctx), propertyFilter(ctx), ...(requested ? [{ propertyId: { $in: requested } }] : [])] };
  const propertyQuery: Doc = activePropertiesQuery(ctx, propertyId || undefined);

  const readable = profile.records.filter((record) => roleAllows(ctx.role, record.area ?? "operations", "read")).map((record) => record.kind);
  const [properties, spaces, agreements, charges, parties, records] = await Promise.all([
    SectorProperty.find(propertyQuery).limit(LIMIT).lean(),
    SectorSpace.find(filter).limit(LIMIT).lean(),
    SectorAgreement.find(filter).limit(LIMIT).lean(),
    roleAllows(ctx.role, "finance", "read") ? SectorCharge.find({ ...filter, status: { $ne: "void" } }).limit(LIMIT).lean() : Promise.resolve([]),
    SectorParty.find({ ...org(ctx), status: "active", ...(ctx.propertyScope ? { createdBy: ctx.user.id } : {}) }).limit(LIMIT).lean(),
    SectorRecord.find({ ...filter, kind: { $in: readable } }).limit(LIMIT).lean(),
  ]);
  const truncated = [properties, spaces, agreements, charges, parties, records].some((list) => list.length >= LIMIT);
  return {
    profile,
    asOf,
    truncated,
    properties: properties.map((p) => ({ id: String(p._id), name: p.name, areaSqft: p.areaSqft ?? undefined, attributes: (p.attributes ?? {}) as Doc })),
    spaces: spaces.map((s) => ({ id: String(s._id), propertyId: String(s.propertyId), code: s.code, spaceType: s.spaceType, areaSqft: s.areaSqft ?? undefined, capacity: s.capacity ?? 1, status: s.status, listRateCents: s.listRateCents ?? 0, ratePeriod: s.ratePeriod ?? "month", attributes: (s.attributes ?? {}) as Doc })),
    agreements: agreements.map((a) => ({ ...liteAgreement(a as Doc), partyName: a.partyName, terms: (a.terms ?? {}) as Doc })),
    charges: charges.map((c) => ({ status: c.status, amountCents: c.amountCents, paidCents: c.paidCents ?? 0, dueDate: c.dueDate, kind: c.kind, agreementId: c.agreementId ? String(c.agreementId) : undefined, spaceId: c.spaceId ? String(c.spaceId) : undefined })),
    parties: parties.map((p) => ({ id: String(p._id), kind: p.kind, attributes: (p.attributes ?? {}) as Doc })),
    records: records.map((r) => ({ kind: r.kind, status: r.status, data: (r.data ?? {}) as Doc, sortDate: r.sortDate ?? null, spaceId: r.spaceId ? String(r.spaceId) : undefined, propertyId: r.propertyId ? String(r.propertyId) : undefined })),
  };
}

// ---------------------------------------------------------------------------------------------
// Facturation mensuelle des baux

function chargeLines(sector: PropertySector, agreement: Doc, month: Date) {
  const terms = (agreement.terms ?? {}) as Doc;
  const start = agreement.startDate as Date;
  const end = (agreement.endDate as Date | undefined) ?? null;
  const prorate = (amount: number) => prorateMonthCents(amount, month, start, end);
  const base = monthlyEquivalentCents(num(agreement.rateCents), agreement.ratePeriod ?? "month");
  const lines: { kind: string; amountCents: number }[] = [];
  switch (sector) {
    case "commercial":
    case "industrial": {
      const percent = num(terms.escalationPercent);
      const escalationStart = parseDateOnly(terms.escalationStartDate) ?? start;
      const rent = percent > 0 ? escalatedRentPsfCents(base, percent, escalationStart, month) : base;
      lines.push({ kind: "base_rent", amountCents: prorate(rent) }, { kind: "cam", amountCents: prorate(num(terms.camMonthlyCents)) });
      break;
    }
    case "self_storage":
      lines.push({ kind: "rent", amountCents: prorate(Math.round(base * (1 - num(terms.discountPercent) / 100))) }, { kind: "insurance", amountCents: prorate(num(terms.insurancePremiumCents)) });
      break;
    case "student_housing":
      lines.push({ kind: "rent", amountCents: prorate(base) }, { kind: "meal_plan", amountCents: prorate(num(terms.mealPlanCents)) });
      break;
    case "residential":
      lines.push({ kind: "rent", amountCents: prorate(base) });
      break;
    case "senior_living":
      lines.push({ kind: "accommodation", amountCents: prorate(base) }, { kind: "service_package", amountCents: prorate(num(terms.servicePackageCents)) }, { kind: "meal_plan", amountCents: prorate(num(terms.mealPlanCents)) });
      break;
    default:
      break;
  }
  return lines.filter((line) => line.amountCents > 0);
}

const generateMonthlyCharges: ActionDef = {
  async run(ctx, profile, body) {
    const month = parseMonth(body.month);
    if (!month) return { error: "invalid_month", status: 400 };
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const agreements = await SectorAgreement.find({
      ...org(ctx), ...propertyFilter(ctx),
      status: { $in: occupyingStatusIds(profile) },
      startDate: { $lt: next },
      $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gt: month } }],
    }).lean();
    const ym = ymOf(month);
    const docs: Doc[] = [];
    for (const agreement of agreements) {
      for (const line of chargeLines(ctx.sector, agreement as Doc, month)) {
        const kind = profile.chargeKinds.find((candidate) => candidate.id === line.kind);
        docs.push({
          ...org(ctx),
          propertyId: agreement.propertyId, spaceId: agreement.spaceId, agreementId: agreement._id, partyId: agreement.partyId,
          kind: line.kind,
          description: `${kind?.label.fr ?? line.kind} / ${kind?.label.en ?? line.kind} ${ym}`,
          amountCents: line.amountCents, paidCents: 0, dueDate: month, status: "pending",
          reference: `m:${ym}:${agreement._id}:${line.kind}`, createdBy: ctx.user.id,
        });
      }
    }
    return { data: { month: ym, agreements: agreements.length, ...(await insertMissing(ctx, docs)) } };
  },
};

// ---------------------------------------------------------------------------------------------
// Commercial

const camReport: ActionDef = {
  async run(ctx, profile, body) {
    const year = Number.isInteger(body.year) ? Number(body.year) : new Date().getUTCFullYear();
    if (year < 2000 || year > 2200) return { error: "invalid_year", status: 400 };
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
    const wantsPost = body.post === true;
    if (wantsPost && !roleAllows(ctx.role, "finance", "write")) return { error: "role_forbidden", status: 403 };

    const properties = await SectorProperty.find(activePropertiesQuery(ctx, body.propertyId)).lean();
    const results = [];
    const toPost: Doc[] = [];
    for (const property of properties) {
      const [spaces, agreements, expenses] = await Promise.all([
        SectorSpace.find({ ...org(ctx), propertyId: property._id }).lean(),
        SectorAgreement.find({ ...org(ctx), propertyId: property._id, status: { $in: ["active", "ended"] }, startDate: { $lt: yearEnd }, $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gt: yearStart } }] }).lean(),
        SectorRecord.find({ ...org(ctx), propertyId: property._id, kind: "operating_expense", status: "posted" }).lean(),
      ]);
      const recoverable = expenses.filter((e) => (e.data as Doc).recoverable === true && String((e.data as Doc).expenseDate ?? "").startsWith(String(year))).reduce((sum, e) => sum + num((e.data as Doc).amountCents), 0);
      const buildingArea = num((property.attributes as Doc)?.rentableAreaSqft) || spaces.reduce((sum, s) => sum + (s.areaSqft ?? 0), 0);
      const camCharges = await SectorCharge.find({ ...org(ctx), propertyId: property._id, kind: "cam", status: { $ne: "void" }, dueDate: { $gte: yearStart, $lt: yearEnd } }).lean();
      const tenants = agreements.map((agreement) => {
        const space = spaces.find((s) => String(s._id) === String(agreement.spaceId));
        const from = agreement.startDate > yearStart ? agreement.startDate : yearStart;
        const until = agreement.endDate && agreement.endDate < yearEnd ? agreement.endDate : yearEnd;
        const days = Math.max(0, Math.round((until.getTime() - from.getTime()) / 86_400_000));
        const cap = (agreement.terms as Doc)?.camCapCents;
        return {
          agreementId: String(agreement._id),
          areaSqft: space?.areaSqft ?? 0,
          monthsOccupied: Math.min(12, Math.round((days / 365) * 12 * 100) / 100),
          estimatesPaidCents: camCharges.filter((c) => String(c.agreementId) === String(agreement._id)).reduce((sum, c) => sum + c.amountCents, 0),
          capCents: typeof cap === "number" ? cap : undefined,
        };
      });
      const reconciliation = camReconciliation({ recoverableExpensesCents: recoverable, buildingAreaSqft: buildingArea, tenants });
      const rows = reconciliation.rows.map((row) => ({ ...row, tenant: agreements.find((a) => String(a._id) === row.agreementId)?.partyName ?? "" }));
      results.push({ propertyId: String(property._id), propertyName: property.name, year, recoverableExpensesCents: recoverable, buildingAreaSqft: buildingArea, ...reconciliation, rows });
      if (wantsPost) {
        for (const row of rows) {
          if (row.balanceCents <= 0) continue;
          const agreement = agreements.find((a) => String(a._id) === row.agreementId)!;
          toPost.push({ ...org(ctx), propertyId: property._id, spaceId: agreement.spaceId, agreementId: agreement._id, partyId: agreement.partyId, kind: "cam", description: `Rapprochement des charges communes / CAM reconciliation ${year}`, amountCents: row.balanceCents, paidCents: 0, dueDate: new Date(), status: "pending", reference: `cam-rec:${year}:${agreement._id}`, createdBy: ctx.user.id });
        }
      }
    }
    const posting = wantsPost ? await insertMissing(ctx, toPost) : undefined;
    return { data: { year, properties: results, posted: posting, note: "Les soldes en faveur du locataire (crédits) ne sont pas publiés automatiquement : saisissez un ajustement après vérification." } };
  },
};

const valuation: ActionDef = {
  async run(ctx, profile, body) {
    const input = await loadDashboardInput(ctx, profile, new Date(), typeof body.propertyId === "string" ? body.propertyId : null);
    const dashboard = computeDashboard(input);
    const noi = dashboard.kpis.find((kpi) => kpi.id === "noi")?.value ?? 0;
    const capRate = num(body.capRatePercent);
    const growth = num(body.growthPercent);
    const years = Number.isInteger(body.years) && body.years >= 1 && body.years <= 30 ? Number(body.years) : 5;
    const discount = num(body.discountRatePercent);
    const flows = Array.from({ length: years }, (_, index) => Math.round(noi * Math.pow(1 + growth / 100, index + 1)));
    return {
      data: {
        noiCents: noi,
        currentCapRatePct: dashboard.kpis.find((kpi) => kpi.id === "capRate")?.value ?? 0,
        directCapitalizationValueCents: capRate > 0 ? directCapitalizationValueCents(noi, capRate) : null,
        dcfValueCents: discount > 0 ? dcfValueCents({ cashFlowsCents: flows, discountRatePercent: discount, terminalCapRatePercent: num(body.terminalCapRatePercent) || undefined }) : null,
        assumptions: { capRatePercent: capRate || null, discountRatePercent: discount || null, growthPercent: growth, years, terminalCapRatePercent: num(body.terminalCapRatePercent) || null },
        note: "Estimation fondée sur les revenus en place et les dépenses des 12 derniers mois ; ce n'est pas une évaluation agréée.",
      },
    };
  },
};

// ---------------------------------------------------------------------------------------------
// Copropriété

async function unitsOf(ctx: SectorContext, propertyId: mongoose.Types.ObjectId) {
  const spaces = await SectorSpace.find({ ...org(ctx), propertyId, status: { $ne: "offline" } }).sort({ code: 1 }).lean();
  return spaces.map((space) => ({ id: String(space._id), code: space.code, sharePercent: num((space.attributes as Doc)?.ownershipSharePercent), propertyId: space.propertyId }));
}

async function ownerOf(ctx: SectorContext) {
  const ownerships = await SectorAgreement.find({ ...org(ctx), agreementType: "ownership", status: "active" }).lean();
  return new Map(ownerships.map((agreement) => [String(agreement.spaceId), agreement]));
}

const allocateFees: ActionDef = {
  async run(ctx, profile, body) {
    const year = Number.isInteger(body.year) ? Number(body.year) : new Date().getUTCFullYear();
    const month = Number.isInteger(body.month) && body.month >= 1 && body.month <= 12 ? Number(body.month) : new Date().getUTCMonth() + 1;
    const properties = await SectorProperty.find(activePropertiesQuery(ctx, body.propertyId)).lean();
    const owners = await ownerOf(ctx);
    const dueDate = new Date(Date.UTC(year, month - 1, 1));
    const docs: Doc[] = [];
    const problems: { propertyId: string; propertyName: string; reason: string }[] = [];
    let withoutOwner = 0;
    for (const property of properties) {
      const lines = await SectorRecord.find({ ...org(ctx), propertyId: property._id, kind: "budget_line", status: "approved", "data.year": year }).lean();
      if (lines.length === 0) continue;
      const operating = lines.filter((line) => (line.data as Doc).lineType === "expense").reduce((sum, line) => sum + num((line.data as Doc).amountCents), 0);
      const reserve = lines.filter((line) => (line.data as Doc).lineType === "reserve").reduce((sum, line) => sum + num((line.data as Doc).amountCents), 0);
      const units = await unitsOf(ctx, property._id);
      const shares = validateShares(units);
      if (!shares.ok) {
        problems.push({ propertyId: String(property._id), propertyName: property.name, reason: `Les quotes-parts totalisent ${shares.totalPercent} % au lieu de 100 %` });
        continue;
      }
      const schedule = monthlyFeeSchedule({ operatingBudgetCents: operating, reserveContributionCents: reserve, units });
      for (const unit of units) {
        const amount = schedule.monthlyByUnit.get(unit.id)?.[month - 1] ?? 0;
        if (amount <= 0) continue;
        const ownership = owners.get(unit.id);
        if (!ownership) withoutOwner += 1;
        docs.push({ ...org(ctx), propertyId: property._id, spaceId: new mongoose.Types.ObjectId(unit.id), agreementId: ownership?._id, partyId: ownership?.partyId, kind: "condo_fee", description: `Frais de copropriété / Condo fee ${year}-${String(month).padStart(2, "0")} — ${unit.code}`, amountCents: amount, paidCents: 0, dueDate, status: "pending", reference: `fee:${year}-${String(month).padStart(2, "0")}:${unit.id}`, createdBy: ctx.user.id });
      }
    }
    const result = await insertMissing(ctx, docs);
    return { data: { year, month, ...result, unitsWithoutOwner: withoutOwner, problems } };
  },
};

const specialAssessment: ActionDef = {
  async run(ctx, profile, body) {
    const propertyId = oid(body.propertyId);
    const total = body.totalCents;
    const due = parseDateOnly(body.dueDate);
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 200) : "";
    if (!propertyId || !Number.isSafeInteger(total) || total <= 0 || !due || !description) return { error: "invalid_input", status: 400, detail: JSON.stringify({ propertyId: !propertyId, totalCents: !(Number.isSafeInteger(total) && total > 0), dueDate: !due, description: !description }) };
    const property = await SectorProperty.findOne(activePropertiesQuery(ctx, propertyId)).lean();
    if (!property) return { error: "property_not_found", status: 404 };
    const units = await unitsOf(ctx, propertyId);
    const shares = validateShares(units);
    if (!shares.ok) return { error: "shares_not_100", status: 409, detail: String(shares.totalPercent) };
    const owners = await ownerOf(ctx);
    const parts = allocateByShare(total, units);
    const slug = description.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    const docs = units.flatMap((unit) => {
      const amount = parts.get(unit.id) ?? 0;
      if (amount <= 0) return [];
      const ownership = owners.get(unit.id);
      return [{ ...org(ctx), propertyId, spaceId: new mongoose.Types.ObjectId(unit.id), agreementId: ownership?._id, partyId: ownership?.partyId, kind: "special_assessment", description: `${description} — ${unit.code}`, amountCents: amount, paidCents: 0, dueDate: due, status: "pending", reference: `sa:${propertyId}:${toDateOnly(due)}:${slug}:${unit.id}`, createdBy: ctx.user.id }];
    });
    return { data: { assessmentCents: total, ...(await insertMissing(ctx, docs)) } };
  },
};

const reserveProjectionAction: ActionDef = {
  async run(ctx, profile, body) {
    const year = new Date().getUTCFullYear();
    const years = Number.isInteger(body.years) && body.years >= 1 && body.years <= 40 ? Number(body.years) : 10;
    const filter: Doc = { $and: [org(ctx), propertyFilter(ctx), ...(body.propertyId ? [{ propertyId: { $in: [oid(body.propertyId)].filter(Boolean) } }] : [])] };
    const [transactions, study, budget] = await Promise.all([
      SectorRecord.find({ ...filter, kind: "reserve_transaction", status: "posted" }).lean(),
      SectorRecord.find({ ...filter, kind: "reserve_study_item", status: "planned" }).lean(),
      SectorRecord.find({ ...filter, kind: "budget_line", status: "approved", "data.year": year, "data.lineType": "reserve" }).lean(),
    ]);
    const balance = transactions.reduce((sum, t) => sum + ((t.data as Doc).direction === "out" ? -1 : 1) * num((t.data as Doc).amountCents), 0);
    const expenditures: Record<number, number> = {};
    for (const item of study) expenditures[num((item.data as Doc).year)] = (expenditures[num((item.data as Doc).year)] ?? 0) + num((item.data as Doc).estimatedCostCents);
    const contribution = Number.isSafeInteger(body.annualContributionCents) ? Number(body.annualContributionCents) : budget.reduce((sum, line) => sum + num((line.data as Doc).amountCents), 0);
    const interest = num(body.interestPercent);
    return {
      data: {
        balanceCents: balance,
        annualContributionCents: contribution,
        requiredAnnualContributionCents: requiredAnnualContributionCents({ startYear: year, balanceCents: balance, expendituresByYear: expenditures, years, interestPercent: interest }),
        projection: reserveProjection({ startYear: year, balanceCents: balance, annualContributionCents: contribution, expendituresByYear: expenditures, years, interestPercent: interest }),
      },
    };
  },
};

const tallyVotes: ActionDef = {
  async run(ctx, profile, body) {
    const motionId = oid(body.motionId);
    if (!motionId) return { error: "invalid_motion", status: 400 };
    const motion = await SectorRecord.findOne({ _id: motionId, ...org(ctx), kind: "motion" }).lean();
    if (!motion) return { error: "motion_not_found", status: 404 };
    const propertyFilterForUnits = motion.propertyId ? { propertyId: motion.propertyId } : propertyFilter(ctx);
    const spaces = await SectorSpace.find({ ...org(ctx), ...propertyFilterForUnits, status: { $ne: "offline" } }).lean();
    const units = spaces.map((space) => ({ id: String(space._id), sharePercent: num((space.attributes as Doc)?.ownershipSharePercent) }));
    const ballots = await SectorRecord.find({ ...org(ctx), kind: "ballot", status: "cast", "data.motionId": String(motionId) }).lean();
    const data = motion.data as Doc;
    const result = tallyBallots({
      units,
      ballots: ballots.map((ballot) => ({ unitId: String(ballot.spaceId), choice: (ballot.data as Doc).choice })),
      quorumPercent: typeof data.quorumPercent === "number" ? data.quorumPercent : undefined,
      requiredPercent: typeof data.requiredPercent === "number" ? data.requiredPercent : undefined,
    });
    if (body.close === true && motion.status === "open") await SectorRecord.updateOne({ _id: motionId }, { $set: { status: "closed" } });
    return { data: { motionId: String(motionId), title: motion.title, ballots: ballots.length, ...result, closed: body.close === true || motion.status === "closed", sharesValid: validateShares(units).ok } };
  },
};

// ---------------------------------------------------------------------------------------------
// Entreposage libre-service

const suggestPricing: ActionDef = {
  async run(ctx, profile, body) {
    const spaces = await SectorSpace.find({ ...org(ctx), ...propertyFilter(ctx), status: { $ne: "offline" } }).lean();
    const groups = new Map<string, typeof spaces>();
    for (const space of spaces) {
      const key = `${space.propertyId}:${space.spaceType}`;
      groups.set(key, [...(groups.get(key) ?? []), space]);
    }
    const suggestions: Doc[] = [];
    for (const [key, group] of groups) {
      const occupied = group.filter((space) => space.status === "occupied" || space.status === "reserved").length;
      const occupancyPct = Math.round((occupied / group.length) * 10_000) / 100;
      for (const space of group.filter((candidate) => candidate.status === "vacant")) {
        const suggested = suggestListRateCents({ currentRateCents: space.listRateCents ?? 0, categoryOccupancyPct: occupancyPct });
        suggestions.push({ spaceId: String(space._id), code: space.code, propertyId: String(space.propertyId), spaceType: space.spaceType, categoryOccupancyPct: occupancyPct, currentRateCents: space.listRateCents ?? 0, suggestedRateCents: suggested, group: key });
      }
    }
    let applied = 0;
    if (body.apply === true) {
      for (const suggestion of suggestions) {
        if (suggestion.suggestedRateCents === suggestion.currentRateCents) continue;
        await SectorSpace.updateOne({ _id: suggestion.spaceId, ...org(ctx) }, { $set: { listRateCents: suggestion.suggestedRateCents } });
        applied += 1;
      }
    }
    return { data: { suggestions, applied, note: "Seuls les tarifs affichés des cases vacantes changent ; les clients en place ne sont jamais touchés." } };
  },
};

const runDelinquency: ActionDef = {
  async run(ctx, profile, body) {
    const asOf = startOfUtcDay(parseDateOnly(body.asOf) ?? new Date());
    const policy = DEFAULT_DELINQUENCY_POLICY;
    const overdue = await SectorCharge.find({ ...org(ctx), ...propertyFilter(ctx), status: "pending", dueDate: { $lt: asOf }, agreementId: { $exists: true, $ne: null } }).lean();
    const byAgreement = new Map<string, typeof overdue>();
    for (const charge of overdue) {
      if (charge.kind === "late_fee" || charge.amountCents <= charge.paidCents) continue;
      byAgreement.set(String(charge.agreementId), [...(byAgreement.get(String(charge.agreementId)) ?? []), charge]);
    }
    const summary = { reminder: 0, late_fee: 0, access_suspended: 0, lien_notice: 0, restored: 0, lateFeesCreated: 0 };
    const lateFees: Doc[] = [];
    for (const [agreementId, charges] of byAgreement) {
      const agreement = await SectorAgreement.findOne({ _id: agreementId, ...org(ctx) }).lean();
      if (!agreement || !occupyingStatusIds(profile).includes(agreement.status)) continue;
      const oldest = Math.max(...charges.map((charge) => daysLate(charge.dueDate, asOf)));
      const stage = delinquencyStage(oldest, policy);
      if (stage === "current") continue;
      summary[stage] += 1;
      if (stage !== "reminder") {
        for (const charge of charges.filter((candidate) => daysLate(candidate.dueDate, asOf) >= policy.lateFeeDay)) {
          lateFees.push({ ...org(ctx), propertyId: agreement.propertyId, spaceId: agreement.spaceId, agreementId: agreement._id, partyId: agreement.partyId, kind: "late_fee", description: `Frais de retard / Late fee — ${charge.description}`.slice(0, 300), amountCents: policy.lateFeeCents, paidCents: 0, dueDate: asOf, status: "pending", reference: `late:${charge._id}`, createdBy: ctx.user.id });
        }
      }
      if (stage === "access_suspended" || stage === "lien_notice") await SectorAgreement.updateOne({ _id: agreement._id }, { $set: { "terms.accessStatus": "suspended" } });
      if (stage === "lien_notice") {
        const existing = await SectorRecord.exists({ ...org(ctx), kind: "lien_notice", agreementId: agreement._id, status: { $in: ["draft", "approved", "sent"] } });
        if (!existing) {
          await SectorRecord.create({ ...org(ctx), kind: "lien_notice", propertyId: agreement.propertyId, spaceId: agreement.spaceId, agreementId: agreement._id, partyId: agreement.partyId, title: `Avis de privilège — ${agreement.partyName}`, status: "draft", sortDate: asOf, data: { noticeDate: toDateOnly(asOf), balanceCents: charges.reduce((sum, c) => sum + (c.amountCents - c.paidCents), 0), notes: "Brouillon généré automatiquement : à faire valider avant tout envoi selon la loi applicable." }, createdBy: ctx.user.id });
        }
      }
    }
    const fees = await insertMissing(ctx, lateFees);
    summary.lateFeesCreated = fees.created;
    // Rétablir l'accès des clients qui ont tout payé.
    const suspended = await SectorAgreement.find({ ...org(ctx), ...propertyFilter(ctx), "terms.accessStatus": "suspended", status: { $in: occupyingStatusIds(profile) } }).lean();
    for (const agreement of suspended) {
      if (!byAgreement.has(String(agreement._id))) {
        await SectorAgreement.updateOne({ _id: agreement._id }, { $set: { "terms.accessStatus": "active" } });
        summary.restored += 1;
      }
    }
    return { data: { asOf: toDateOnly(asOf), policy, ...summary } };
  },
};

// ---------------------------------------------------------------------------------------------
// Résidences étudiantes

const suggestRoommates: ActionDef = {
  async run(ctx, profile, body) {
    const students = await SectorParty.find({ ...org(ctx), kind: "student", status: "active" }).lean();
    const profiles: RoommateProfile[] = students.map((student) => {
      const a = (student.attributes ?? {}) as Doc;
      return { id: String(student._id), sleep: a.sleep ?? "flexible", cleanliness: typeof a.cleanliness === "number" ? a.cleanliness : 3, smoking: a.smoking === true, guests: a.guests ?? "sometimes", study: a.study ?? "mixed", gender: a.gender, genderPreference: a.genderPreference };
    });
    const names = new Map(students.map((student) => [String(student._id), student.name]));
    const result = suggestRoommatePairs(profiles);
    return { data: { pairs: result.pairs.map((pair) => ({ ...pair, aName: names.get(pair.a), bName: names.get(pair.b) })), unpaired: result.unpaired.map((id) => ({ id, name: names.get(id) })) } };
  },
};

const assignSlots: ActionDef = {
  async run(ctx, profile, body) {
    const moveType = body.moveType === "move_out" ? "move_out" : "move_in";
    const today = startOfUtcDay(new Date());
    const horizon = addDays(today, 60);
    const slots = await SectorRecord.find({ ...org(ctx), kind: "move_slot", status: "open", "data.moveType": moveType }).sort({ sortDate: 1 }).lean();
    const agreements = await SectorAgreement.find({ ...org(ctx), ...propertyFilter(ctx), status: "active", ...(moveType === "move_in" ? { startDate: { $gte: today, $lt: horizon } } : { endDate: { $gte: today, $lt: horizon } }) }).sort(moveType === "move_in" ? { startDate: 1 } : { endDate: 1 }).lean();
    const names = new Map(agreements.map((agreement) => [String(agreement._id), agreement.partyName]));
    const result = assignMoveSlots(agreements.map((agreement) => String(agreement._id)), slots.map((slot) => ({ id: String(slot._id), capacity: num((slot.data as Doc).capacity) })));
    const slotInfo = new Map(slots.map((slot) => [String(slot._id), { title: slot.title, start: (slot.data as Doc).slotStart }]));
    return { data: { moveType, assignments: result.assignments.map((a) => ({ agreementId: a.studentId, student: names.get(a.studentId), slotId: a.slotId, slot: slotInfo.get(a.slotId) })), unassigned: result.unassigned.map((id) => ({ agreementId: id, student: names.get(id) })) } };
  },
};

// ---------------------------------------------------------------------------------------------
// Hôtellerie

async function stayOf(ctx: SectorContext, body: Doc) {
  const id = oid(body.agreementId);
  if (!id) return null;
  return SectorAgreement.findOne({ _id: id, ...org(ctx), ...propertyFilter(ctx) }).lean();
}

const availability: ActionDef = {
  async run(ctx, profile, body) {
    const start = parseDateOnly(body.start);
    const end = parseDateOnly(body.end);
    if (!start || !end || end <= start) return { error: "invalid_dates", status: 400 };
    const [rooms, stays] = await Promise.all([
      SectorSpace.find({ $and: [org(ctx), propertyFilter(ctx), ...(body.propertyId ? [{ propertyId: { $in: [oid(body.propertyId)].filter(Boolean) } }] : [])] }).sort({ code: 1 }).lean(),
      SectorAgreement.find({ ...org(ctx), ...propertyFilter(ctx), status: { $in: ["booked", "in_house", "checked_out"] }, startDate: { $lt: end }, endDate: { $gt: start } }).lean(),
    ]);
    const free = new Set(availableRooms(rooms.map((room) => ({ id: String(room._id), status: room.status })), stays.map((stay) => ({ id: String(stay._id), spaceId: String(stay.spaceId), status: stay.status, startDate: stay.startDate, endDate: stay.endDate ?? stay.startDate, rateCents: stay.rateCents })) as Stay[], start, end));
    return { data: { start: toDateOnly(start), end: toDateOnly(end), rooms: rooms.filter((room) => free.has(String(room._id))).map((room) => ({ id: String(room._id), code: room.code, spaceType: room.spaceType, propertyId: String(room.propertyId), rateCents: room.listRateCents, capacity: room.capacity })) } };
  },
};

const checkIn: ActionDef = {
  async run(ctx, profile, body) {
    const stay = await stayOf(ctx, body);
    if (!stay) return { error: "stay_not_found", status: 404 };
    if (stay.status !== "booked") return { error: "not_booked", status: 409 };
    if (startOfUtcDay(stay.startDate) > startOfUtcDay(new Date())) return { error: "arrival_not_reached", status: 409 };
    await SectorAgreement.updateOne({ _id: stay._id }, { $set: { status: "in_house" } });
    await SectorSpace.updateOne({ _id: stay.spaceId }, { $set: { "attributes.housekeepingStatus": "inspected" } });
    await syncSpaceStatus(ctx, profile, stay.spaceId);
    return { data: { agreementId: String(stay._id), status: "in_house" } };
  },
};

const checkOut: ActionDef = {
  async run(ctx, profile, body) {
    const stay = await stayOf(ctx, body);
    if (!stay) return { error: "stay_not_found", status: 404 };
    if (stay.status !== "in_house") return { error: "not_in_house", status: 409 };
    await SectorAgreement.updateOne({ _id: stay._id }, { $set: { status: "checked_out" } });
    const room = await SectorSpace.findOneAndUpdate({ _id: stay.spaceId, ...org(ctx) }, { $set: { "attributes.housekeepingStatus": "dirty" } }, { new: true }).lean();
    await SectorRecord.create({ ...org(ctx), kind: "housekeeping_task", propertyId: stay.propertyId, spaceId: stay.spaceId, title: `Nettoyage chambre ${room?.code ?? ""}`.trim(), status: "todo", sortDate: startOfUtcDay(new Date()), data: { taskDate: toDateOnly(new Date()), taskType: "checkout_clean" }, createdBy: ctx.user.id });
    await syncSpaceStatus(ctx, profile, stay.spaceId);
    return { data: { agreementId: String(stay._id), status: "checked_out" } };
  },
};

const nightAudit: ActionDef = {
  async run(ctx, profile, body) {
    const auditDate = startOfUtcDay(parseDateOnly(body.date) ?? new Date());
    const stays = await SectorAgreement.find({ ...org(ctx), ...propertyFilter(ctx), status: { $in: ["in_house", "checked_out"] }, startDate: { $lte: auditDate } }).lean();
    const properties = await SectorProperty.find({ ...org(ctx), _id: { $in: [...new Set(stays.map((stay) => String(stay.propertyId)))].map((id) => new mongoose.Types.ObjectId(id)) } }).lean();
    const taxByProperty = new Map(properties.map((property) => [String(property._id), num((property.attributes as Doc)?.accommodationTaxPercent)]));
    const docs: Doc[] = [];
    for (const stay of stays) {
      if (!stay.endDate) continue;
      const candidates = nightsToPost({ startDate: stay.startDate, endDate: stay.endDate }, new Set(), auditDate);
      for (const night of candidates) {
        const day = toDateOnly(night);
        const base = { ...org(ctx), propertyId: stay.propertyId, spaceId: stay.spaceId, agreementId: stay._id, partyId: stay.partyId, paidCents: 0, dueDate: night, status: "pending", createdBy: ctx.user.id };
        docs.push({ ...base, kind: "room", description: `Nuitée / Room night ${day}`, amountCents: stay.rateCents, reference: `night:${stay._id}:${day}` });
        const tax = (stay.terms as Doc)?.taxExempt === true ? 0 : accommodationTaxCents(stay.rateCents, taxByProperty.get(String(stay.propertyId)));
        if (tax > 0) docs.push({ ...base, kind: "tax", description: `Taxe d'hébergement / Accommodation tax ${day}`, amountCents: tax, reference: `tax:${stay._id}:${day}` });
      }
    }
    const result = await insertMissing(ctx, docs);
    const roomNights = docs.filter((doc) => doc.kind === "room").length;
    const day = toDateOnly(auditDate);
    const existing = await SectorRecord.findOne({ ...org(ctx), kind: "night_audit", "data.auditDate": day }).lean();
    if (!existing) await SectorRecord.create({ ...org(ctx), kind: "night_audit", title: `Audit de nuit ${day}`, status: "closed", sortDate: auditDate, data: { auditDate: day, roomsPosted: roomNights, amountCents: result.totalCents }, createdBy: ctx.user.id });
    return { data: { date: day, ...result } };
  },
};

const cancelStay: ActionDef = {
  async run(ctx, profile, body) {
    const stay = await stayOf(ctx, body);
    if (!stay) return { error: "stay_not_found", status: 404 };
    if (stay.status !== "booked") return { error: "not_booked", status: 409 };
    const cancelledAt = parseDateTime(body.cancelledAt) ?? new Date();
    const property = await SectorProperty.findOne({ _id: stay.propertyId, ...org(ctx) }).lean();
    const attributes = (property?.attributes ?? {}) as Doc;
    const nights = Math.max(0, Math.round(((stay.endDate ?? stay.startDate).getTime() - stay.startDate.getTime()) / 86_400_000));
    const fee = typeof attributes.cancellationFeeNights === "number" && attributes.cancellationFeeNights > 0
      ? cancellationFeeCents({ checkIn: new Date(stay.startDate.getTime() + 15 * 3_600_000), cancelledAt, nightlyRateCents: stay.rateCents, nights, freeCancelHoursBefore: num(attributes.freeCancelHoursBefore), feeNights: attributes.cancellationFeeNights })
      : 0;
    await SectorAgreement.updateOne({ _id: stay._id }, { $set: { status: "cancelled" } });
    if (fee > 0) await insertCharges([{ ...org(ctx), propertyId: stay.propertyId, spaceId: stay.spaceId, agreementId: stay._id, partyId: stay.partyId, kind: "cancellation_fee", description: "Frais d'annulation / Cancellation fee", amountCents: fee, paidCents: 0, dueDate: startOfUtcDay(cancelledAt), status: "pending", reference: `cancel:${stay._id}`, createdBy: ctx.user.id }]);
    await syncSpaceStatus(ctx, profile, stay.spaceId);
    return { data: { agreementId: String(stay._id), status: "cancelled", feeCents: fee } };
  },
};

// ---------------------------------------------------------------------------------------------

export const SECTOR_ACTIONS: Record<string, Record<string, ActionDef>> = {
  commercial: { "generate-monthly-charges": generateMonthlyCharges, "cam-reconciliation": camReport, valuation, "invite-party": invitePartyAction },
  condominiums: { "allocate-fees": allocateFees, "special-assessment": specialAssessment, "reserve-projection": reserveProjectionAction, "tally-votes": tallyVotes, "invite-party": invitePartyAction },
  self_storage: { "generate-monthly-charges": generateMonthlyCharges, "suggest-pricing": suggestPricing, "run-delinquency": runDelinquency, "invite-party": invitePartyAction },
  industrial: { "generate-monthly-charges": generateMonthlyCharges, "invite-party": invitePartyAction },
  student_housing: { "generate-monthly-charges": generateMonthlyCharges, "suggest-roommates": suggestRoommates, "assign-move-slots": assignSlots, "invite-party": invitePartyAction },
  senior_living: { "generate-monthly-charges": generateMonthlyCharges, "invite-party": invitePartyAction },
  residential: { "generate-monthly-charges": generateMonthlyCharges, "invite-party": invitePartyAction },
  hospitality: { availability, "check-in": checkIn, "check-out": checkOut, "night-audit": nightAudit, "cancel-stay": cancelStay },
};

export function findAction(sector: string, id: string): (ActionDef & { area: AccessArea; level: "read" | "write" }) | undefined {
  if (!Object.prototype.hasOwnProperty.call(SECTOR_ACTIONS[sector] ?? {}, id)) return undefined;
  const access = ACTION_ACCESS[id];
  return access ? { ...SECTOR_ACTIONS[sector][id], ...access } : undefined;
}

export function outcomeToResponse(outcome: Outcome) {
  if ("error" in outcome) return createErrorResponse(outcome.error, outcome.status, outcome.detail);
  return createSuccessResponse(outcome.data, undefined, outcome.status ?? 200);
}

export { getSectorProfile };
