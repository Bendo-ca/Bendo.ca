import { NextRequest } from "next/server";
import { CapitalProject, Expense, Lease, Property, QuebecFinancialProfile } from "@/models";
import { createCsv } from "@/lib/finance/csv";
import { handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { inferQuebecTaxClass, rl31Readiness, sanitizeSpreadsheetText } from "@/lib/finance/quebec-toolkit";

export const dynamic = "force-dynamic";

const dateOnly = (value: unknown) => value ? new Date(String(value)).toISOString().slice(0, 10) : "";
const amount = (value: unknown) => Number(value || 0);
const minor = (value: unknown) => Number(value || 0) / 100;

export const GET = withPermissionAndDB(["financial_export", "financial_reports"], { roles: ["admin", "manager"] })(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const section = request.nextUrl.searchParams.get("section") || "rl31";
      const propertyIds = await resolvePropertyScope(user);
      const [properties, leases, expenses, capitalProjects, profiles] = await Promise.all([
        Property.find({ _id: { $in: propertyIds }, deletedAt: null }).select("name address type units").lean(),
        Lease.find({ propertyId: { $in: propertyIds } }).select("propertyId unitId tenantId startDate endDate status terms.rentAmount").populate("tenantId", "firstName lastName email").lean(),
        Expense.find({ propertyId: { $in: propertyIds }, deletedAt: null }).select("propertyId category description amount amountMinor").lean(),
        CapitalProject.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds } }).lean(),
        QuebecFinancialProfile.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds } }).lean(),
      ]);
      const propertyMap = new Map(properties.map((property: any) => [String(property._id), property]));
      const profileMap = new Map(profiles.map((profile: any) => [String(profile.propertyId), profile]));
      const units = properties.flatMap((property: any) => (property.units || []).map((unit: any) => ({ ...unit, propertyId: property._id })));
      const unitMap = new Map(units.map((unit: any) => [String(unit._id), unit]));

      const profileRows = properties.map((property: any) => {
        const profile = profileMap.get(String(property._id));
        return [
          property.name,
          profile?.taxClass || inferQuebecTaxClass(property.type, (property.units || []).map((unit: any) => unit.unitType)),
          profile?.insuranceProvider || "",
          profile?.insurancePolicyNumber || "",
          dateOnly(profile?.insuranceRenewalDate),
          dateOnly(profile?.municipalTaxDueDate),
          dateOnly(profile?.schoolTaxDueDate),
        ];
      });
      const rl31Rows = leases.filter((lease: any) => ["active", "pending", "pending_signature"].includes(lease.status)).map((lease: any) => {
        const property = propertyMap.get(String(lease.propertyId));
        const unit = unitMap.get(String(lease.unitId));
        const tenant = lease.tenantId as any;
        const civicAddress = [property?.address?.street, property?.address?.city, property?.address?.state, property?.address?.zipCode].filter(Boolean).join(", ");
        const tenantName = [tenant?.firstName, tenant?.lastName].filter(Boolean).join(" ");
        const readiness = rl31Readiness({ dwellingNumber: unit?.unitNumber, civicAddress, tenantName, occupancyStart: dateOnly(lease.startDate), occupancyEnd: dateOnly(lease.endDate) });
        return [property?.name || "Property", unit?.unitNumber || "", civicAddress, tenantName, dateOnly(lease.startDate), dateOnly(lease.endDate), readiness.status, readiness.missing.join("; ")];
      });
      const renewalRows = leases.filter((lease: any) => ["active", "pending", "pending_signature"].includes(lease.status)).map((lease: any) => {
        const property = propertyMap.get(String(lease.propertyId));
        const unit = unitMap.get(String(lease.unitId));
        const propertyExpenses = expenses.filter((expense: any) => String(expense.propertyId) === String(lease.propertyId));
        const taxesInsurance = propertyExpenses.filter((expense: any) => /tax|municipal|school|insurance/i.test(`${expense.category} ${expense.description}`)).reduce((sum: number, expense: any) => sum + (expense.amountMinor ? minor(expense.amountMinor) : amount(expense.amount)), 0);
        const majorWork = capitalProjects.filter((project: any) => String(project.propertyId) === String(lease.propertyId)).reduce((sum: number, project: any) => sum + minor(project.approvedBudgetMinor), 0);
        return [property?.name || "Property", unit?.unitNumber || "", amount(lease.terms?.rentAmount), dateOnly(lease.endDate), taxesInsurance, majorWork, "Preparation aid only; not TAL legal advice"];
      });

      const headers = section === "profiles"
        ? ["Property", "GST/QST class", "Insurer", "Policy", "Insurance renewal", "Municipal tax due", "School tax due"]
        : section === "renewals"
          ? ["Property", "Unit", "Current rent", "Lease end", "Taxes and insurance", "Major work", "Note"]
          : ["Property", "Dwelling", "Civic address", "Tenant", "Occupancy start", "Occupancy end", "Status", "Missing"];
      const rows = section === "profiles" ? profileRows : section === "renewals" ? renewalRows : rl31Rows;
      const csv = createCsv(headers, rows.map((row) => row.map(sanitizeSpreadsheetText)));
      return new Response(`\uFEFF${csv}`, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="bendo-quebec-${section}.csv"`,
          "cache-control": "private, no-store",
        },
      });
    } catch (error) {
      return handleApiError(error);
    }
  },
);
