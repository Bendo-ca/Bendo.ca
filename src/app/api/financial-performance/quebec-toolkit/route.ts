import { CapitalProject, Expense, Lease, Property, QuebecFinancialProfile, ensureQuebecFinancialProfileIndexes } from "@/models";
import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { inferQuebecTaxClass, QUEBEC_TAX_CLASSES, rl31Readiness } from "@/lib/finance/quebec-toolkit";
import { Types } from "mongoose";

export const dynamic = "force-dynamic";

const amount = (value: unknown) => Number(value || 0);
const minor = (value: unknown) => Number(value || 0) / 100;
const dateOnly = (value: unknown) => value ? new Date(String(value)).toISOString().slice(0, 10) : "";

export const GET = withPermissionAndDB(
  ["financial_dashboard_view", "financial_reports", "financial_management"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser) => {
  try {
    const propertyIds = await resolvePropertyScope(user);
    await ensureQuebecFinancialProfileIndexes();
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const [properties, leases, expenses, capitalProjects, profiles] = await Promise.all([
      Property.find({ _id: { $in: propertyIds }, deletedAt: null }).select("name address type units").lean(),
      Lease.find({ propertyId: { $in: propertyIds } }).select("propertyId unitId tenantId startDate endDate status terms.rentAmount").populate("tenantId", "firstName lastName email").lean(),
      Expense.find({ propertyId: { $in: propertyIds }, date: { $gte: yearStart }, deletedAt: null }).select("propertyId category description amount amountMinor date dueDate vendorName financialClassification taxAmount taxMinor").lean(),
      CapitalProject.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds } }).lean(),
      QuebecFinancialProfile.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds } }).lean(),
    ]);

    const propertyMap = new Map(properties.map((property: any) => [String(property._id), property]));
    const profileMap = new Map(profiles.map((profile: any) => [String(profile.propertyId), profile]));
    const units = properties.flatMap((property: any) => (property.units || []).map((unit: any) => ({ ...unit, propertyId: property._id, propertyName: property.name, address: property.address, propertyType: property.type })));
    const unitMap = new Map(units.map((unit: any) => [String(unit._id), unit]));

    const classify = (property: any, unit?: any) => {
      const profile = profileMap.get(String(property?._id));
      return profile?.taxClass || inferQuebecTaxClass(property?.type, unit ? [unit.unitType] : (property?.units || []).map((item: any) => item.unitType));
    };

    const activeResidentialLeases = leases.filter((lease: any) => {
      const property = propertyMap.get(String(lease.propertyId));
      const unit = unitMap.get(String(lease.unitId));
      return ["active", "pending", "pending_signature"].includes(lease.status) && classify(property, unit) !== "commercial_taxable_review";
    });

    const rl31Prep = activeResidentialLeases.map((lease: any) => {
      const property = propertyMap.get(String(lease.propertyId));
      const unit = unitMap.get(String(lease.unitId));
      const tenant = lease.tenantId as any;
      const readiness = rl31Readiness({
        dwellingNumber: unit?.unitNumber || "",
        civicAddress: [property?.address?.street, property?.address?.city, property?.address?.state, property?.address?.zipCode].filter(Boolean).join(", "),
        tenantName: [tenant?.firstName, tenant?.lastName].filter(Boolean).join(" "),
        occupancyStart: dateOnly(lease.startDate),
        occupancyEnd: dateOnly(lease.endDate),
      });
      return {
        propertyName: property?.name || "Property",
        dwellingNumber: unit?.unitNumber || "",
        civicAddress: [property?.address?.street, property?.address?.city, property?.address?.state, property?.address?.zipCode].filter(Boolean).join(", "),
        tenantName: [tenant?.firstName, tenant?.lastName].filter(Boolean).join(" "),
        occupancyStart: dateOnly(lease.startDate),
        occupancyEnd: dateOnly(lease.endDate),
        status: readiness.status,
        missing: readiness.missing,
      };
    });

    const gstQstClassification = properties.map((property: any) => {
      const propertyUnits = (property.units || []).map((unit: any) => ({
        unitNumber: unit.unitNumber,
        unitType: unit.unitType,
        classification: classify(property, unit),
      }));
      const hasResidential = propertyUnits.some((unit: any) => unit.classification === "residential_exempt_review");
      const hasCommercial = propertyUnits.some((unit: any) => unit.classification === "commercial_taxable_review");
      return {
        propertyId: String(property._id),
        propertyName: property.name,
        propertyType: property.type,
        classification: profileMap.get(String(property._id))?.taxClass || (hasResidential && hasCommercial ? "mixed_use_review" : hasCommercial ? "commercial_taxable_review" : hasResidential ? "residential_exempt_review" : "needs_review"),
        confirmedAt: profileMap.get(String(property._id))?.taxClassConfirmedAt || null,
        units: propertyUnits,
      };
    });

    const renewalWorksheet = activeResidentialLeases
      .filter((lease: any) => new Date(lease.endDate) <= new Date(now.getTime() + 180 * 86_400_000))
      .map((lease: any) => {
        const property = propertyMap.get(String(lease.propertyId));
        const unit = unitMap.get(String(lease.unitId));
        const propertyExpenses = expenses.filter((expense: any) => String(expense.propertyId) === String(lease.propertyId));
        const taxesInsurance = propertyExpenses
          .filter((expense: any) => /tax|municipal|school|insurance/i.test(`${expense.category} ${expense.description}`))
          .reduce((sum: number, expense: any) => sum + (expense.amountMinor ? minor(expense.amountMinor) : amount(expense.amount)), 0);
        const majorWork = capitalProjects
          .filter((project: any) => String(project.propertyId) === String(lease.propertyId))
          .reduce((sum: number, project: any) => sum + minor(project.approvedBudgetMinor), 0);
        return {
          propertyName: property?.name || "Property",
          unitNumber: unit?.unitNumber || "",
          currentRent: amount(lease.terms?.rentAmount),
          leaseEnd: dateOnly(lease.endDate),
          taxesInsurance,
          majorWork,
          note: "Worksheet organizes inputs for Quebec renewal discussions; it is not TAL legal advice.",
        };
      });

    const municipalSchoolTaxes = expenses
      .filter((expense: any) => /municipal|school|tax/i.test(`${expense.category} ${expense.description}`))
      .map((expense: any) => ({
        propertyName: propertyMap.get(String(expense.propertyId))?.name || "Property",
        description: expense.description,
        category: expense.category,
        amount: expense.amountMinor ? minor(expense.amountMinor) : amount(expense.amount),
        date: dateOnly(expense.date),
        dueDate: dateOnly(expense.dueDate),
      }));

    const insuranceTracker = expenses
      .filter((expense: any) => /insurance|assurance/i.test(`${expense.category} ${expense.description} ${expense.vendorName}`))
      .map((expense: any) => ({
        propertyName: propertyMap.get(String(expense.propertyId))?.name || "Property",
        vendorName: expense.vendorName || "",
        amount: expense.amountMinor ? minor(expense.amountMinor) : amount(expense.amount),
        date: dateOnly(expense.date),
        note: "Add policy renewal date, deductible, and coverage details in attachments/notes for stronger tracking.",
      }));

    const capitalWorkRegister = capitalProjects.map((project: any) => ({
      propertyName: propertyMap.get(String(project.propertyId))?.name || "Property",
      name: project.name,
      status: project.status,
      budget: minor(project.approvedBudgetMinor),
      plannedStart: dateOnly(project.plannedStartDate),
      plannedCompletion: dateOnly(project.plannedCompletionDate),
      rentIncreaseReview: ["approved", "in_progress", "completed"].includes(project.status) ? "review_for_renewal_inputs" : "planning_only",
    }));

    return createSuccessResponse({
      scope: "Quebec, Canada only",
      disclaimer: "Preparation aid only. Not tax advice, TAL legal advice, or a certified appraisal.",
      rl31Prep,
      gstQstClassification,
      renewalWorksheet,
      municipalSchoolTaxes,
      insuranceTracker,
      propertyProfiles: properties.map((property: any) => {
        const profile = profileMap.get(String(property._id));
        return {
          propertyId: String(property._id),
          propertyName: property.name,
          taxClass: profile?.taxClass || inferQuebecTaxClass(property.type, (property.units || []).map((unit: any) => unit.unitType)),
          insurancePolicyNumber: profile?.insurancePolicyNumber || "",
          insuranceProvider: profile?.insuranceProvider || "",
          insuranceRenewalDate: dateOnly(profile?.insuranceRenewalDate),
          insuranceDeductible: profile?.insuranceDeductible ?? "",
          insuranceCoverageType: profile?.insuranceCoverageType || "",
          municipalTaxDueDate: dateOnly(profile?.municipalTaxDueDate),
          schoolTaxDueDate: dateOnly(profile?.schoolTaxDueDate),
          renewalNoticeLeadDays: profile?.renewalNoticeLeadDays ?? 90,
          renewalNoticeStatus: profile?.renewalNoticeStatus || "not_started",
          renewalNoticeSentAt: dateOnly(profile?.renewalNoticeSentAt),
          renewalNoticeResponseDeadline: dateOnly(profile?.renewalNoticeResponseDeadline),
          renewalNoticeDeliveryMethod: profile?.renewalNoticeDeliveryMethod || "",
          gstQstRegistrationStatus: profile?.gstQstRegistrationStatus || "needs_review",
          gstQstTreatmentNotes: profile?.gstQstTreatmentNotes || "",
          attachmentIds: (profile?.attachmentIds || []).map(String),
          notes: profile?.notes || "",
        };
      }),
      rl31Efiling: {
        status: "not_authorized_software",
        note: "Bendo prepares review/export data only. Direct Revenu Quebec XML filing requires authorized software certification and production credentials.",
      },
      mixedUseReview: gstQstClassification.filter((item) => item.classification === "mixed_use_review"),
      capitalWorkRegister,
      frenchCopyStatus: {
        status: "needs_translation_pass",
        note: "New Quebec financial pages are English-first in this pass and should be added to the French locale files before production release.",
      },
    }, "Quebec landlord toolkit prepared");
  } catch (error) {
    return handleApiError(error);
  }
});

export const PUT = withPermissionAndDB(
  ["financial_management", "financial_reports"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser, request: Request) => {
  try {
    const body = await request.json();
    const propertyId = String(body.propertyId || "");
    const [authorized] = await resolvePropertyScope(user, [propertyId]);
    if (!authorized || !Types.ObjectId.isValid(propertyId)) throw Object.assign(new Error("Property access denied"), { statusCode: 403 });
    if (!QUEBEC_TAX_CLASSES.includes(body.taxClass)) throw Object.assign(new Error("Invalid Quebec tax class"), { statusCode: 400 });

    const parseDate = (value: unknown) => value ? new Date(String(value)) : undefined;
    const profile = await QuebecFinancialProfile.findOneAndUpdate(
      { organizationKey: SINGLE_COMPANY_KEY, propertyId: authorized },
      {
        $set: {
          taxClass: body.taxClass,
          taxClassConfirmedAt: new Date(),
          taxClassConfirmedBy: new Types.ObjectId(user.id),
          insurancePolicyNumber: String(body.insurancePolicyNumber || "").trim(),
          insuranceProvider: String(body.insuranceProvider || "").trim(),
          insuranceRenewalDate: parseDate(body.insuranceRenewalDate),
          insuranceDeductible: body.insuranceDeductible === "" || body.insuranceDeductible === undefined ? undefined : Number(body.insuranceDeductible),
          insuranceCoverageType: String(body.insuranceCoverageType || "").trim(),
          municipalTaxDueDate: parseDate(body.municipalTaxDueDate),
          schoolTaxDueDate: parseDate(body.schoolTaxDueDate),
          renewalNoticeLeadDays: Math.max(0, Math.min(365, Math.round(Number(body.renewalNoticeLeadDays ?? 90)))),
          renewalNoticeStatus: ["not_started", "drafted", "sent", "responded", "archived"].includes(body.renewalNoticeStatus) ? body.renewalNoticeStatus : "not_started",
          renewalNoticeSentAt: parseDate(body.renewalNoticeSentAt),
          renewalNoticeResponseDeadline: parseDate(body.renewalNoticeResponseDeadline),
          renewalNoticeDeliveryMethod: String(body.renewalNoticeDeliveryMethod || "").trim(),
          gstQstRegistrationStatus: ["not_registered", "registered", "needs_review"].includes(body.gstQstRegistrationStatus) ? body.gstQstRegistrationStatus : "needs_review",
          gstQstTreatmentNotes: String(body.gstQstTreatmentNotes || "").trim(),
          attachmentIds: Array.isArray(body.attachmentIds)
            ? body.attachmentIds.filter(Types.ObjectId.isValid).map((id: string) => new Types.ObjectId(id))
            : [],
          notes: String(body.notes || "").trim(),
        },
        $setOnInsert: { organizationKey: SINGLE_COMPANY_KEY, propertyId: authorized },
      },
      { upsert: true, new: true },
    ).lean();
    return createSuccessResponse(profile, "Quebec property profile saved");
  } catch (error) {
    return handleApiError(error);
  }
});
