import { NextRequest } from "next/server";
import { BankTransaction, Expense, FinancialEntry, FinancialBudget, MortgagePayment, Payment, Property, UnitFinancialPeriod } from "@/models";
import { createSuccessResponse, handleApiError, type AuthenticatedAccessUser, withPermissionAndDB } from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";

export const GET = withPermissionAndDB(["financial_dashboard_view", "financial_management"])(
  async (user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const requested = request.nextUrl.searchParams.get("propertyId");
      const propertyIds = await resolvePropertyScope(user, requested ? [requested] : undefined);
      const scope = { $in: propertyIds };
      const [uncategorized, missingProperty, missingPaymentDates, mortgageSplits, orphanPayments, capexWithoutProject, projected, propertiesWithoutBudgets, unmatchedBank, rentHistoryUnits, scopedProperties] = await Promise.all([
        Expense.countDocuments({ propertyId: scope, $or: [{ financialClassification: "uncategorized" }, { financialClassification: { $exists: false } }] }),
        user.isAdmin
          ? Expense.countDocuments({ propertyId: { $exists: false }, deletedAt: null })
          : Promise.resolve(0),
        Expense.countDocuments({ propertyId: scope, status: "paid", paymentDate: { $exists: false } }),
        MortgagePayment.countDocuments({ propertyId: scope, totalMinor: { $gt: 0 }, principalMinor: 0, interestMinor: 0, status: { $ne: "void" } }),
        Payment.countDocuments({ propertyId: scope, invoiceId: { $exists: false }, allocations: { $size: 0 }, status: { $in: ["paid", "partial"] } }),
        Expense.countDocuments({ propertyId: scope, financialClassification: "capital_expenditure", capitalProjectId: { $exists: false } }),
        FinancialEntry.countDocuments({ organizationKey: SINGLE_COMPANY_KEY, propertyId: scope, valueKind: { $in: ["projected", "estimated"] }, transactionDate: { $lt: new Date() }, status: "posted" }),
        (async () => {
          const budgeted = await FinancialBudget.distinct("propertyId", { organizationKey: SINGLE_COMPANY_KEY, propertyId: scope, year: new Date().getFullYear(), status: "approved" });
          return Math.max(0, propertyIds.length - budgeted.length);
        })(),
        BankTransaction.countDocuments({ organizationKey: SINGLE_COMPANY_KEY, propertyId: scope, status: "posted", reconciliationStatus: "unmatched" }),
        UnitFinancialPeriod.distinct("unitId", { organizationKey: SINGLE_COMPANY_KEY, propertyId: scope }),
        Property.find({ _id: scope, deletedAt: null }).select("units._id").lean(),
      ]);
      const unitCount = scopedProperties.reduce((sum, property) => sum + (property.units?.length || 0), 0);
      const checks = [
        ["uncategorized_transactions", uncategorized, "Transactions need category review"],
        ["missing_property", missingProperty, "Expenses are missing a property assignment"],
        ["missing_payment_dates", missingPaymentDates, "Paid expenses are missing payment dates"],
        ["missing_mortgage_split", mortgageSplits, "Mortgage payments need principal and interest allocations"],
        ["unlinked_rent_payments", orphanPayments, "Payments are not linked to a charge"],
        ["capex_without_project", capexWithoutProject, "Capital expenditures are not linked to a project"],
        ["stale_projections", projected, "Past projected values have not been replaced by actual values"],
        ["properties_without_budget", propertiesWithoutBudgets, "Properties do not have an approved current-year budget"],
        ["unmatched_bank_transactions", unmatchedBank, "Bank transactions are waiting for reconciliation"],
        ["missing_unit_rent_history", Math.max(0, unitCount - rentHistoryUnits.length), "Units need a dated rent history for reliable historical potential rent"],
      ].map(([code, count, message]) => ({ code, count, message, status: Number(count) > 0 ? "review" : "clear" }));
      return createSuccessResponse({ checks, reviewCount: checks.reduce((sum, check) => sum + Number(check.count), 0), calculatedAt: new Date().toISOString() }, "Financial data quality checked");
    } catch (error) {
      return handleApiError(error);
    }
  },
);
