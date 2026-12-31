import "server-only";

import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { todayInQuebec } from "@/lib/portfolio/reports";
import { journalEntries } from "@/lib/sectors/charge-payments";
import { isPaymentSimulationEnabled } from "@/lib/payments/simulation-mode";
import { isPropertySector, type PropertySector } from "@/lib/platform/catalog";
import { getSectorProfile } from "@/lib/sectors/profiles";
import type { SectorLookups } from "@/lib/portfolio/model";
import Organization from "@/models/Organization";
import SectorAgreement from "@/models/SectorAgreement";
import SectorCharge from "@/models/SectorCharge";
import SectorParty from "@/models/SectorParty";
import SectorProperty from "@/models/SectorProperty";
import SectorSpace from "@/models/SectorSpace";
import {
  isLegacyLinked,
  portalAgreement,
  portalCharge,
  portalTotals,
  simulatedReceiptId,
  sortPortalAgreements,
  sortPortalCharges,
  type PortalAgreement,
  type PortalCharge,
  type PortalPayload,
} from "./model";

type Doc = Record<string, unknown>;
const asDocs = (value: unknown): Doc[] => value as Doc[];
const idOf = (doc: Doc): string => String(doc._id);
const oid = (value: string) => new mongoose.Types.ObjectId(value);

/** Plafond par collection : au-delà, la réponse le dit (`truncated`) au lieu de charger sans limite. */
const CAP = 1000;

/** Les fiches d'occupant rattachées à ce compte, avec leur organisation et leur secteur (organisation active, secteur ouvert seulement). */
async function linkedParties(userId: string): Promise<Array<{ partyId: string; organizationId: string; organizationName: string; sector: PropertySector }>> {
  const parties = asDocs(await SectorParty.find({ userId }).select("_id organizationId sector").limit(200).lean());
  if (parties.length === 0) return [];
  const orgIds = [...new Set(parties.map((party) => String(party.organizationId)))];
  const organizations = asDocs(await Organization.find({ _id: { $in: orgIds.map(oid) }, status: "active" }).select("name").lean());
  const names = new Map(organizations.map((organization) => [idOf(organization), String(organization.name ?? "")]));
  return parties.flatMap((party) => {
    const organizationId = String(party.organizationId);
    const sector = String(party.sector);
    // Le secteur doit exister (le résidentiel du moteur reste fermé tant que son interrupteur est éteint).
    if (!names.has(organizationId) || !isPropertySector(sector) || !getSectorProfile(sector)) return [];
    return [{ partyId: idOf(party), organizationId, organizationName: names.get(organizationId)!, sector }];
  });
}

/**
 * Ce que voit l'occupant : ses ententes et ses frais, dans tous les secteurs où une fiche lui est rattachée.
 * Une personne ne reçoit jamais que les fiches rattachées à SON compte ; les fiches copiées des écrans d'origine en sont exclues.
 */
export async function loadPortal(userId: string, now = new Date()): Promise<PortalPayload> {
  const paymentsAvailable = isPaymentSimulationEnabled();
  const links = await linkedParties(userId);
  const groups = new Map<string, { organizationId: string; organizationName: string; sector: PropertySector; partyIds: string[] }>();
  for (const link of links) {
    const key = `${link.organizationId}:${link.sector}`;
    const group = groups.get(key) ?? { organizationId: link.organizationId, organizationName: link.organizationName, sector: link.sector, partyIds: [] };
    group.partyIds.push(link.partyId);
    groups.set(key, group);
  }

  const agreements: PortalAgreement[] = [];
  const charges: PortalCharge[] = [];
  let truncated = false;

  for (const group of groups.values()) {
    const profile = getSectorProfile(group.sector)!;
    const org = oid(group.organizationId);
    const partyObjectIds = group.partyIds.map(oid);
    const agreementDocs = asDocs(await SectorAgreement.find({ organizationId: org, sector: group.sector, partyId: { $in: partyObjectIds } }).sort({ startDate: -1 }).limit(CAP).lean()).filter((doc) => !isLegacyLinked(doc));
    const agreementIds = agreementDocs.map((doc) => doc._id as mongoose.Types.ObjectId);
    // Par occupant OU par entente : un frais d'une entente de l'occupant lui appartient même sans fiche d'occupant sur le frais.
    const chargeDocs = asDocs(
      await SectorCharge.find({ organizationId: org, sector: group.sector, $or: [{ partyId: { $in: partyObjectIds } }, { agreementId: { $in: agreementIds } }] })
        .sort({ dueDate: -1 })
        .limit(CAP)
        .lean(),
    ).filter((doc) => !isLegacyLinked(doc));
    truncated = truncated || agreementDocs.length >= CAP || chargeDocs.length >= CAP;

    const propertyIds = [...new Set([...agreementDocs, ...chargeDocs].map((doc) => doc.propertyId).filter(Boolean).map(String))];
    const spaceIds = [...new Set([...agreementDocs, ...chargeDocs].map((doc) => doc.spaceId).filter(Boolean).map(String))];
    const [properties, spaces] = await Promise.all([
      propertyIds.length ? SectorProperty.find({ organizationId: org, _id: { $in: propertyIds.map(oid) } }).select("name address").lean() : [],
      spaceIds.length ? SectorSpace.find({ organizationId: org, _id: { $in: spaceIds.map(oid) } }).select("code spaceType").lean() : [],
    ]);
    const lookups: SectorLookups = {
      sector: group.sector,
      organizationId: group.organizationId,
      organizationName: group.organizationName,
      profile,
      properties: new Map(asDocs(properties).map((doc) => [idOf(doc), doc])),
      spaces: new Map(asDocs(spaces).map((doc) => [idOf(doc), doc])),
      // L'occupant se voit lui-même : pas besoin des autres occupants (et on ne les charge pas).
      parties: new Map(),
    };
    for (const doc of agreementDocs) agreements.push(portalAgreement(doc, lookups, now));
    for (const doc of chargeDocs) charges.push(portalCharge(doc, lookups, now, paymentsAvailable));
  }

  const sortedCharges = sortPortalCharges(charges);
  return {
    agreements: sortPortalAgreements(agreements),
    charges: sortedCharges,
    totals: portalTotals(sortedCharges),
    paymentsSimulated: paymentsAvailable,
    truncated,
  };
}

export type PayResult = { ok: true; charge: PortalCharge } | { ok: false; status: number; error: string };

/**
 * Paiement d'un frais par l'occupant, en SIMULATION seulement (aucun argent réel). Refusé si les paiements simulés ne sont pas
 * activés : tant qu'aucun fournisseur réel n'est branché, le portail ne peut pas encaisser. Le solde complet est payé d'un coup ;
 * deux appels simultanés ne paient qu'une fois (mise à jour conditionnelle).
 */
export async function payPortalCharge(userId: string, chargeId: string, now = new Date()): Promise<PayResult> {
  if (!isPaymentSimulationEnabled()) return { ok: false, status: 503, error: "payments_unavailable" };
  if (!mongoose.isValidObjectId(chargeId)) return { ok: false, status: 400, error: "invalid_id" };

  const links = await linkedParties(userId);
  if (links.length === 0) return { ok: false, status: 404, error: "charge_not_found" };
  const partyIds = links.map((link) => oid(link.partyId));
  const orgIds = [...new Set(links.map((link) => link.organizationId))].map(oid);

  const charge = (await SectorCharge.findOne({ _id: oid(chargeId), organizationId: { $in: orgIds } }).lean()) as Doc | null;
  if (!charge) return { ok: false, status: 404, error: "charge_not_found" };

  const link = links.find((candidate) => candidate.organizationId === String(charge.organizationId) && candidate.sector === String(charge.sector));
  let mine = Boolean(link) && Boolean(charge.partyId) && partyIds.some((id) => String(id) === String(charge.partyId));
  if (!mine && link && charge.agreementId) {
    // Frais sans fiche d'occupant : il appartient à l'occupant si l'entente est la sienne.
    mine = Boolean(await SectorAgreement.exists({ _id: charge.agreementId as mongoose.Types.ObjectId, organizationId: charge.organizationId as mongoose.Types.ObjectId, partyId: { $in: partyIds } }));
  }
  if (!mine || !link) return { ok: false, status: 404, error: "charge_not_found" };
  if (isLegacyLinked(charge)) return { ok: false, status: 409, error: "paid_in_original_screens" };
  if (charge.status === "void") return { ok: false, status: 409, error: "charge_void" };
  if (charge.status === "paid") return { ok: false, status: 409, error: "already_paid" };
  const amount = Number(charge.amountCents);
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, status: 409, error: "not_payable" };

  const updated = (await SectorCharge.findOneAndUpdate(
    // Conditions : toujours à recevoir et inchangé depuis la lecture ; sinon quelqu'un l'a payé ou modifié entre-temps.
    { _id: charge._id, organizationId: charge.organizationId, status: "pending", paidCents: Number(charge.paidCents ?? 0), amountCents: amount },
    {
      $push: { payments: { $each: journalEntries(charge, { ...charge, status: "paid", paidCents: amount }, { day: todayInQuebec(now), now, userId, source: "portal" }) } },
      $set: { status: "paid", paidCents: amount, paidAt: now, paymentProvider: "simulated", paymentReference: simulatedReceiptId(randomBytes(8).toString("hex")), paidByUserId: userId },
    },
    { new: true },
  ).lean()) as Doc | null;
  if (!updated) return { ok: false, status: 409, error: "charge_changed" };

  const profile = getSectorProfile(link.sector)!;
  const org = oid(link.organizationId);
  const [property, space] = await Promise.all([
    updated.propertyId ? SectorProperty.findOne({ _id: updated.propertyId as mongoose.Types.ObjectId, organizationId: org }).select("name address").lean() : null,
    updated.spaceId ? SectorSpace.findOne({ _id: updated.spaceId as mongoose.Types.ObjectId, organizationId: org }).select("code spaceType").lean() : null,
  ]);
  const lookups: SectorLookups = {
    sector: link.sector,
    organizationId: link.organizationId,
    organizationName: link.organizationName,
    profile,
    properties: new Map(property ? [[idOf(property as Doc), property as Doc]] : []),
    spaces: new Map(space ? [[idOf(space as Doc), space as Doc]] : []),
    parties: new Map(),
  };
  return { ok: true, charge: portalCharge(updated, lookups, now, true) };
}

export type LinkResult = { ok: true; partyId: string; sector: string } | { ok: false; status: number; error: string };

/**
 * Rattache une fiche d'occupant à un compte. Conditions : la fiche existe dans l'organisation indiquée, son courriel est celui
 * du compte, et elle n'est rattachée à aucun compte. La mise à jour est conditionnelle : on ne remplace jamais un rattachement.
 */
export async function linkPartyToUser(input: { organizationId: string; partyId: string; userId: string; email: string }): Promise<LinkResult> {
  const party = (await SectorParty.findOne({ _id: oid(input.partyId), organizationId: oid(input.organizationId) }).lean()) as Doc | null;
  if (!party) return { ok: false, status: 404, error: "party_not_found" };
  if (String(party.email ?? "").trim().toLowerCase() !== input.email.trim().toLowerCase()) return { ok: false, status: 403, error: "email_mismatch" };
  if (party.userId) return { ok: false, status: 409, error: String(party.userId) === input.userId ? "already_linked_to_you" : "already_linked" };
  const result = await SectorParty.updateOne(
    { _id: party._id, organizationId: party.organizationId, $or: [{ userId: { $exists: false } }, { userId: null }, { userId: "" }] },
    { $set: { userId: input.userId } },
  );
  if (result.modifiedCount !== 1) return { ok: false, status: 409, error: "already_linked" };
  return { ok: true, partyId: String(party._id), sector: String(party.sector) };
}
