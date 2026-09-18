import { Types } from "mongoose";
import { UnitFinancialPeriod } from "@/models";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";

interface UnitSnapshot {
  propertyId: string;
  unitId: string;
  monthlyRent: number;
  status: string;
  userId: string;
  currency?: string;
}

export async function recordUnitFinancialSnapshot(snapshot: UnitSnapshot) {
  if (!Types.ObjectId.isValid(snapshot.userId)) return;
  const effectiveFrom = new Date();
  effectiveFrom.setUTCHours(0, 0, 0, 0);
  const effectiveTo = new Date(effectiveFrom.getTime() - 1);
  const monthlyRentMinor = Math.round(snapshot.monthlyRent * 100);
  const rentable = snapshot.status !== "unavailable";
  const current = await UnitFinancialPeriod.findOne({
    organizationKey: SINGLE_COMPANY_KEY,
    propertyId: snapshot.propertyId,
    unitId: snapshot.unitId,
    effectiveTo: { $exists: false },
  }).sort({ effectiveFrom: -1 }).lean();

  if (current && current.monthlyRentMinor === monthlyRentMinor && current.rentable === rentable) return;
  await UnitFinancialPeriod.updateOne(
    { organizationKey: SINGLE_COMPANY_KEY, propertyId: snapshot.propertyId, unitId: snapshot.unitId, effectiveFrom },
    { $set: { monthlyRentMinor, rentable, currency: snapshot.currency || "CAD", source: "manual", createdBy: snapshot.userId }, $setOnInsert: { organizationKey: SINGLE_COMPANY_KEY, propertyId: snapshot.propertyId, unitId: snapshot.unitId, effectiveFrom } },
    { upsert: true, runValidators: true },
  );
  await UnitFinancialPeriod.updateMany(
    { organizationKey: SINGLE_COMPANY_KEY, propertyId: snapshot.propertyId, unitId: snapshot.unitId, effectiveFrom: { $lt: effectiveFrom }, effectiveTo: { $exists: false } },
    { $set: { effectiveTo } },
  );
}
