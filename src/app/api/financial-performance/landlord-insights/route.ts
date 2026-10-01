import { Invoice, Lease, Mortgage, Payment, Property, Expense, CapitalProject } from "@/models";
import {
  createSuccessResponse,
  handleApiError,
  type AuthenticatedAccessUser,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { resolvePropertyScope, SINGLE_COMPANY_KEY } from "@/lib/finance/access";

export const dynamic = "force-dynamic";

const money = (value: unknown) => Number(value || 0);
const minor = (value: unknown) => Number(value || 0) / 100;
const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000);
const startOfYear = () => new Date(new Date().getFullYear(), 0, 1);

export const GET = withPermissionAndDB(
  ["financial_dashboard_view", "financial_reports", "financial_management"],
  { roles: ["admin", "manager"] },
)(async (user: AuthenticatedAccessUser) => {
  try {
    const propertyIds = await resolvePropertyScope(user);
    const now = new Date();
    const ytd = startOfYear();
    const [properties, leases, payments, invoices, expenses, mortgages, capitalProjects] = await Promise.all([
      Property.find({ _id: { $in: propertyIds }, deletedAt: null }).select("name units address").lean(),
      Lease.find({ propertyId: { $in: propertyIds } }).select("propertyId unitId startDate endDate status terms.rentAmount").lean(),
      Payment.find({ propertyId: { $in: propertyIds }, paidDate: { $gte: ytd }, deletedAt: null }).select("propertyId amount amountPaid status paidDate dueDate type").lean(),
      Invoice.find({ propertyId: { $in: propertyIds }, deletedAt: null }).select("propertyId totalAmount amountPaid balanceRemaining dueDate status category").lean(),
      Expense.find({ propertyId: { $in: propertyIds }, date: { $gte: ytd }, deletedAt: null }).select("propertyId amount amountMinor category financialClassification date maintenanceRequestId vendorName").lean(),
      Mortgage.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds }, status: { $in: ["active", "draft"] } }).lean(),
      CapitalProject.find({ organizationKey: SINGLE_COMPANY_KEY, propertyId: { $in: propertyIds }, status: { $nin: ["cancelled", "completed"] } }).lean(),
    ]);

    const propertyName = new Map(properties.map((p: any) => [String(p._id), p.name]));
    const activeLeases = leases.filter((lease: any) => ["active", "pending", "pending_signature"].includes(lease.status));
    const paidIncome = payments
      .filter((payment: any) => ["paid", "partial"].includes(payment.status))
      .reduce((sum: number, payment: any) => sum + money(payment.amountPaid || payment.amount), 0);
    const operatingExpenses = expenses
      .filter((expense: any) => expense.financialClassification !== "capital_expenditure")
      .reduce((sum: number, expense: any) => sum + (expense.amountMinor ? minor(expense.amountMinor) : money(expense.amount)), 0);
    const noi = paidIncome - operatingExpenses;
    const units = properties.flatMap((property: any) => (property.units || []).map((unit: any) => ({ ...unit, propertyId: property._id, propertyName: property.name })));
    const occupiedUnitIds = new Set(activeLeases.map((lease: any) => String(lease.unitId)));
    const unpaidInvoices = invoices.filter((invoice: any) => money(invoice.balanceRemaining ?? invoice.totalAmount - invoice.amountPaid) > 0);
    const mortgageDebt = mortgages.reduce((sum: number, mortgage: any) => sum + minor(mortgage.currentPrincipalMinor), 0);
    const annualDebtService = mortgages.reduce((sum: number, mortgage: any) => sum + minor(mortgage.regularPaymentMinor) * 12, 0);

    const rentRollHealth = {
      totalUnits: units.length,
      occupiedUnits: occupiedUnitIds.size,
      vacantUnits: Math.max(0, units.length - occupiedUnitIds.size),
      expiring90Days: activeLeases.filter((lease: any) => new Date(lease.endDate) <= daysFromNow(90)).length,
      belowMarketUnits: activeLeases.filter((lease: any) => {
        const unit = units.find((item: any) => String(item._id) === String(lease.unitId));
        return unit && money(lease.terms?.rentAmount) < money(unit.rentAmount) * 0.95;
      }).length,
    };

    const expenseByCategory = Object.values(
      expenses.reduce((acc: Record<string, any>, expense: any) => {
        const key = expense.category || expense.financialClassification || "uncategorized";
        acc[key] ??= { category: key, amount: 0 };
        acc[key].amount += expense.amountMinor ? minor(expense.amountMinor) : money(expense.amount);
        return acc;
      }, {}),
    ).sort((a: any, b: any) => b.amount - a.amount);

    const scorecards = properties.map((property: any) => {
      const propertyUnits = units.filter((unit: any) => String(unit.propertyId) === String(property._id));
      const propertyLeases = activeLeases.filter((lease: any) => String(lease.propertyId) === String(property._id));
      const propertyIncome = payments.filter((payment: any) => String(payment.propertyId) === String(property._id)).reduce((sum: number, payment: any) => sum + money(payment.amountPaid || payment.amount), 0);
      const propertyExpenses = expenses.filter((expense: any) => String(expense.propertyId) === String(property._id)).reduce((sum: number, expense: any) => sum + (expense.amountMinor ? minor(expense.amountMinor) : money(expense.amount)), 0);
      const occupancy = propertyUnits.length ? propertyLeases.length / propertyUnits.length : 0;
      const propertyNoi = propertyIncome - propertyExpenses;
      const score = Math.round(Math.max(0, Math.min(100, occupancy * 45 + (propertyNoi > 0 ? 35 : 10) + 20)));
      return { propertyId: String(property._id), propertyName: property.name, occupancy, noi: propertyNoi, score };
    }).sort((a, b) => b.score - a.score);

    return createSuccessResponse({
      ownerDashboard: {
        paidIncome,
        operatingExpenses,
        noi,
        cashFlowBeforeDebt: noi,
        occupancy: units.length ? occupiedUnitIds.size / units.length : null,
        mortgageDebt,
        annualDebtService,
        dscr: annualDebtService > 0 ? noi / annualDebtService : null,
      },
      rentRollHealth,
      budgetActual: {
        actualIncome: paidIncome,
        actualExpenses: operatingExpenses,
        actualNoi: noi,
        note: "Budget comparison uses actual YTD records until formal budget targets are recorded.",
      },
      cashFlowCalendar: [
        ...unpaidInvoices.slice(0, 8).map((invoice: any) => ({
          date: invoice.dueDate,
          type: "Receivable",
          propertyName: propertyName.get(String(invoice.propertyId)) || "Property",
          amount: money(invoice.balanceRemaining ?? invoice.totalAmount - invoice.amountPaid),
        })),
        ...mortgages.slice(0, 8).map((mortgage: any) => ({
          date: mortgage.termMaturityDate,
          type: "Debt maturity",
          propertyName: propertyName.get(String(mortgage.propertyId)) || "Property",
          amount: minor(mortgage.currentPrincipalMinor),
        })),
      ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 12),
      expenseBenchmarks: expenseByCategory.map((item: any) => ({
        ...item,
        perUnit: units.length ? item.amount / units.length : null,
      })),
      mortgageDebt: mortgages.map((mortgage: any) => ({
        propertyName: propertyName.get(String(mortgage.propertyId)) || "Property",
        lenderName: mortgage.lenderName,
        balance: minor(mortgage.currentPrincipalMinor),
        payment: minor(mortgage.regularPaymentMinor),
        maturityDate: mortgage.termMaturityDate,
        rate: mortgage.annualRateBasisPoints / 100,
      })),
      taxPrep: {
        income: paidIncome,
        operatingExpenses,
        mortgageInterestNote: "Mortgage interest detail is available when mortgage payment allocations are recorded. GST/QST and income-tax treatment must be confirmed with a Quebec-qualified accountant.",
        capex: capitalProjects.reduce((sum: number, project: any) => sum + minor(project.approvedBudgetMinor), 0),
      },
      maintenanceAnalytics: expenseByCategory.filter((item: any) => String(item.category).toLowerCase().includes("maintenance") || String(item.category).toLowerCase().includes("repair")),
      renewalImpact: activeLeases
        .filter((lease: any) => new Date(lease.endDate) <= daysFromNow(180))
        .slice(0, 10)
        .map((lease: any) => {
          const unit = units.find((item: any) => String(item._id) === String(lease.unitId));
          const currentRent = money(lease.terms?.rentAmount);
          const marketRent = money(unit?.rentAmount || currentRent);
          return { propertyName: propertyName.get(String(lease.propertyId)) || "Property", unit: unit?.unitNumber || "", currentRent, marketRent, monthlyUpside: marketRent - currentRent, leaseEnd: lease.endDate };
        }),
      delinquency: {
        count: unpaidInvoices.length,
        amount: unpaidInvoices.reduce((sum: number, invoice: any) => sum + money(invoice.balanceRemaining ?? invoice.totalAmount - invoice.amountPaid), 0),
        aging: unpaidInvoices.slice(0, 12).map((invoice: any) => ({
          propertyName: propertyName.get(String(invoice.propertyId)) || "Property",
          dueDate: invoice.dueDate,
          amount: money(invoice.balanceRemaining ?? invoice.totalAmount - invoice.amountPaid),
          daysPastDue: Math.max(0, Math.floor((now.getTime() - new Date(invoice.dueDate).getTime()) / 86_400_000)),
        })),
      },
      capitalPlanning: capitalProjects.map((project: any) => ({
        propertyName: propertyName.get(String(project.propertyId)) || "Property",
        name: project.name,
        status: project.status,
        budget: minor(project.approvedBudgetMinor),
        plannedDate: project.plannedCompletionDate || project.plannedStartDate,
      })),
      scorecards,
    }, "Landlord financial insights calculated");
  } catch (error) {
    return handleApiError(error);
  }
});
