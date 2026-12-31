/**
 * Bendo - Données d'exemple pour un compte de test (tous les secteurs ouverts dans son organisation)
 *
 * Ajoute, dans l'organisation d'un compte EXISTANT, une propriété « Démo — … » par secteur avec des espaces, des
 * occupants, des ententes, les frais du mois précédent et du mois courant (un payé, le reste à recevoir ou en retard)
 * et quelques dossiers (bon de travail, dépense). Sert à voir les écrans « pleins » et à faire une démonstration.
 *
 * Sans danger si on le relance : un secteur qui a déjà sa propriété « Démo — » est laissé tel quel.
 * Il n'efface ni ne modifie jamais rien. Il ne touche pas aux mots de passe.
 * Il refuse de s'exécuter si l'adresse de l'application n'est pas celle de la machine locale.
 *
 * Il faut écrire exprès deux options :
 *   --email=<courriel du compte>   le compte dont l'organisation reçoit les données
 *   --confirm-demo                 « oui, ce sont des données d'exemple, sur une installation de test »
 *
 * Usage (installation Docker locale) :
 *   docker compose --env-file .env.production run --rm migrate npm run demo:sectors -- --email=vous@exemple.com --confirm-demo
 */
import type mongoose from "mongoose";
import connectDB, { disconnectDB, waitForDatabaseIndexes } from "../lib/mongodb";
import { User } from "../models";
import Organization from "../models/Organization";
import OrganizationMember from "../models/OrganizationMember";
import SectorAgreement from "../models/SectorAgreement";
import SectorCharge from "../models/SectorCharge";
import SectorParty from "../models/SectorParty";
import SectorProperty from "../models/SectorProperty";
import SectorRecord from "../models/SectorRecord";
import SectorSpace from "../models/SectorSpace";
import { isLocalAppUrl } from "../lib/platform/local-guard";
import { PROPERTY_SECTORS, type PropertySector } from "../lib/platform/catalog";
import { residentialEngineEnabled } from "../lib/platform/residential-engine";
import type { SectorContext } from "../lib/platform/sector-access-server";
import { SECTOR_ACTIONS } from "../lib/sectors/actions";
import { MONTHLY_CHARGE_SECTORS, buildDemoPlan } from "../lib/sectors/demo-plan";
import type { ChargePayment } from "../lib/sectors/charge-payments";
import { getSectorProfile } from "../lib/sectors/profiles";
import { residentialProfile } from "../lib/sectors/profiles/residential";
import { syncSpaceStatus } from "../lib/sectors/server";

const DAY = 24 * 60 * 60 * 1000;
const startOfToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};
const day = (offset: number) => new Date(startOfToday().getTime() + offset * DAY);
const monthStart = (offset: number) => {
  const today = startOfToday();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
};
const ymOf = (date: Date) => date.toISOString().slice(0, 7);

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const appUrl = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (!isLocalAppUrl(appUrl)) {
    console.error("Refusé : cet outil ne s'exécute que sur une installation locale (adresse localhost). Des données d'exemple n'ont rien à faire sur un vrai serveur.");
    process.exit(1);
  }
  const email = (option("email") ?? "").trim().toLowerCase();
  if (!email || !process.argv.includes("--confirm-demo")) {
    console.error("Il faut écrire exprès :  --email=<courriel du compte>  et  --confirm-demo  (« ce sont des données d'exemple »).");
    console.error("Exemple :  npm run demo:sectors -- --email=vous@exemple.com --confirm-demo");
    process.exit(1);
  }

  await connectDB();
  await waitForDatabaseIndexes();
  try {
    const user = await User.findOne({ email }).select("_id email").lean();
    if (!user) {
      console.error("Aucun compte avec ce courriel.");
      process.exit(1);
    }
    const userId = String(user._id);
    const memberships = await OrganizationMember.find({ userId, role: { $in: ["org_owner", "org_admin"] } }).lean();
    if (memberships.length === 0) {
      console.error("Ce compte n'est propriétaire ni administrateur d'aucune organisation : rien à remplir.");
      process.exit(1);
    }

    let created = 0;
    for (const membership of memberships) {
      const organization = await Organization.findById(membership.organizationId).lean();
      if (!organization) continue;
      const organizationId = organization._id as mongoose.Types.ObjectId;
      console.log(`\nOrganisation « ${organization.name} »`);
      const allowed = new Set<string>(membership.allowedSectors ?? []);
      for (const sector of PROPERTY_SECTORS) {
        if (!organization.enabledSectors.includes(sector) || (allowed.size > 0 && !allowed.has(sector))) {
          console.log(`  - ${sector} : secteur non ouvert pour ce compte, ignoré`);
          continue;
        }
        if (sector === "residential" && !residentialEngineEnabled()) {
          console.log("  - residential : le moteur résidentiel est éteint (RESIDENTIAL_ENGINE_ENABLED), ignoré");
          continue;
        }
        const profile = sector === "residential" ? residentialProfile : getSectorProfile(sector);
        if (!profile) continue;
        created += await seedSector({ userId, organizationId, organizationName: organization.name, role: membership.role, sector, profile });
      }
    }
    console.log(created > 0 ? `\nTerminé : ${created} propriété(s) d'exemple ajoutée(s). Rechargez l'application.` : "\nRien à ajouter : les données d'exemple existent déjà.");
  } finally {
    await disconnectDB();
  }
}

/** Ligne de journal d'un frais d'exemple déjà payé, à la date de son échéance. */
function demoPayment(amountCents: number, paidOn: Date, recordedBy: string): ChargePayment {
  return { amountCents, paidOn, recordedAt: new Date(), recordedBy, source: "manual", method: "transfer" };
}

async function seedSector(input: { userId: string; organizationId: mongoose.Types.ObjectId; organizationName: string; role: string; sector: PropertySector; profile: NonNullable<ReturnType<typeof getSectorProfile>> }): Promise<number> {
  const { userId, organizationId, organizationName, role, sector, profile } = input;
  const plan = buildDemoPlan(profile);
  const scope = { organizationId, sector };
  if (await SectorProperty.exists({ ...scope, name: plan.propertyName })) {
    console.log(`  = ${sector} : déjà présent, laissé tel quel`);
    return 0;
  }

  const property = await SectorProperty.create({ ...scope, name: plan.propertyName, address: { ...plan.address, country: "CA" }, createdBy: userId });
  const spaces = [];
  for (const space of plan.spaces) {
    spaces.push(await SectorSpace.create({ ...scope, propertyId: property._id, code: space.code, spaceType: space.spaceType, capacity: space.capacity, listRateCents: space.listRateCents, ratePeriod: space.ratePeriod, createdBy: userId }));
  }
  const parties = [];
  for (const party of plan.parties) parties.push(await SectorParty.create({ ...scope, kind: party.kind, name: party.name, email: party.email, createdBy: userId }));
  const agreements = [];
  for (const agreement of plan.agreements) {
    agreements.push(
      await SectorAgreement.create({
        ...scope,
        propertyId: property._id,
        spaceId: spaces[agreement.spaceIndex]._id,
        partyId: parties[agreement.partyIndex]._id,
        partyName: plan.parties[agreement.partyIndex].name,
        agreementType: agreement.agreementType,
        status: agreement.status,
        startDate: day(agreement.startOffsetDays),
        ...(agreement.endOffsetDays !== undefined ? { endDate: day(agreement.endOffsetDays) } : {}),
        rateCents: agreement.rateCents,
        ratePeriod: profile.defaultRatePeriod,
        ...(agreement.terms ? { terms: agreement.terms } : {}),
        createdBy: userId,
      }),
    );
  }
  // Le statut des espaces vient des ententes, comme dans l'application.
  const ctx = { user: { id: userId }, organizationId: String(organizationId), organizationName, baseCurrency: "CAD", plan: "enterprise", sector, role, propertyScope: null } as unknown as SectorContext;
  for (const space of spaces) await syncSpaceStatus(ctx, profile, space._id);

  let chargeCount = 0;
  if (MONTHLY_CHARGE_SECTORS.includes(sector)) {
    // Mois précédent puis mois courant, avec l'action réelle de facturation (mêmes lignes que dans l'application).
    const action = SECTOR_ACTIONS[sector]?.["generate-monthly-charges"];
    for (const offset of [-1, 0]) {
      if (!action) break;
      const outcome = await action.run(ctx, profile, { month: ymOf(monthStart(offset)) });
      if ("data" in outcome) chargeCount += Number((outcome.data as { created?: number }).created ?? 0);
    }
    // Le premier frais de chaque mois est payé en entier ; les autres restent à recevoir (en retard si l'échéance est passée).
    for (const offset of [-1, 0]) {
      const settled = await SectorCharge.findOne({ ...scope, propertyId: property._id, dueDate: monthStart(offset) }).sort({ createdAt: 1 });
      if (settled) await SectorCharge.updateOne({ _id: settled._id }, { $set: { paidCents: settled.amountCents, status: "paid", paidAt: settled.dueDate, payments: [demoPayment(settled.amountCents, settled.dueDate, userId)] } });
    }
  } else {
    for (const [index, charge] of plan.manualCharges.entries()) {
      const agreement = agreements[charge.agreementIndex];
      await SectorCharge.create({
        ...scope,
        propertyId: property._id,
        spaceId: agreement.spaceId,
        agreementId: agreement._id,
        partyId: agreement.partyId,
        kind: charge.kind,
        description: charge.description,
        amountCents: charge.amountCents,
        // Le premier frais direct est déjà payé, le suivant reste à recevoir.
        paidCents: index === 0 ? charge.amountCents : 0,
        dueDate: day(charge.dueOffsetDays),
        status: index === 0 ? "paid" : "pending",
        ...(index === 0 ? { paidAt: day(charge.dueOffsetDays), payments: [demoPayment(charge.amountCents, day(charge.dueOffsetDays), userId)] } : {}),
        createdBy: userId,
      });
      chargeCount += 1;
    }
  }

  for (const record of plan.records) {
    const data: Record<string, unknown> = { ...record.data };
    let sortDate: Date | undefined;
    const definition = profile.records.find((candidate) => candidate.kind === record.kind);
    for (const [field, offset] of Object.entries(record.dateOffsets)) {
      const date = day(offset);
      data[field] = date.toISOString().slice(0, 10);
      if (definition?.dateField === field) sortDate = date;
    }
    await SectorRecord.create({ ...scope, kind: record.kind, propertyId: property._id, title: record.title, status: record.status, data, ...(sortDate ? { sortDate } : {}), createdBy: userId });
  }

  console.log(`  + ${sector} : « ${plan.propertyName} » — ${spaces.length} espaces, ${parties.length} occupants, ${agreements.length} ententes, ${chargeCount} frais, ${plan.records.length} dossiers`);
  return 1;
}

main().catch((error) => {
  console.error("Échec :", error instanceof Error ? error.message : error);
  process.exit(1);
});
