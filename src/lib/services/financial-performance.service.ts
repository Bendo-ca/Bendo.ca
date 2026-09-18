import { Types } from "mongoose";
import {
  Expense,
  FinancialBudget,
  FinancialEntry,
  FinancialSettings,
  Invoice,
  MortgagePayment,
  Payment,
  Property,
  UnitFinancialPeriod,
  CashAccount,
  BankTransaction,
} from "@/models";
import {
  ExpenseCategory,
  ExpenseStatus,
  InvoiceStatus,
  InvoiceType,
  PaymentStatus,
} from "@/types";
import { budgetVariance, calculateFinancialLayers } from "@/lib/finance/calculations";
import { serializeMoney, toMinorUnits } from "@/lib/finance/money";
import type { FinancialCalculationContext } from "@/lib/finance/types";
import { grossPotentialRent, type RentPeriod } from "@/lib/finance/rent-history";
import {
  getSecurityDepositInvoiceIds,
  revenueReceiptAmount,
} from "@/lib/finance/revenue-receipts";

const LIVE_INVOICE_STATUSES = [
  InvoiceStatus.SCHEDULED,
  InvoiceStatus.ISSUED,
  InvoiceStatus.PAID,
  InvoiceStatus.PARTIAL,
  InvoiceStatus.OVERDUE,
];

const PAID_EXPENSE_STATUSES = [ExpenseStatus.PAID];

function dateRange(field: string, startDate: Date, endDate: Date) {
  return { [field]: { $gte: startDate, $lte: endDate } };
}

function legacyExpenseClassification(expense: {
  financialClassification?: string;
  category: ExpenseCategory;
}) {
  if (
    expense.financialClassification &&
    expense.financialClassification !== "uncategorized"
  ) {
    return expense.financialClassification;
  }
  return expense.category === ExpenseCategory.CAPITAL_IMPROVEMENT
    ? "capital_expenditure"
    : "operating_expense";
}

export class FinancialPerformanceService {
  async overview(context: FinancialCalculationContext) {
    const propertyObjectIds = context.propertyIds.map((id) => new Types.ObjectId(id));
    const propertyMatch = { $in: propertyObjectIds };
    const cashBasis = context.basis === "cash";
    const valueKindMatch = { $in: context.valueKinds };

    const [properties, invoices, payments, expenses, mortgagePayments, entries, budget, rentHistory, settings, cashAccounts] =
      await Promise.all([
        Property.find({ _id: propertyMatch, deletedAt: null })
          .select("name units address ownerId managerId")
          .lean(),
        Invoice.find({
          propertyId: propertyMatch,
          status: { $in: LIVE_INVOICE_STATUSES },
          deletedAt: null,
          ...dateRange(cashBasis ? "dueDate" : "issueDate", context.startDate, context.endDate),
        }).lean(),
        Payment.find({
          propertyId: propertyMatch,
          status: { $in: [PaymentStatus.PAID, PaymentStatus.PARTIAL] },
          deletedAt: null,
          ...dateRange("paidDate", context.startDate, context.endDate),
        }).lean(),
        Expense.find({
          propertyId: propertyMatch,
          deletedAt: null,
          ...(cashBasis
            ? {
                status: { $in: PAID_EXPENSE_STATUSES },
                $or: [
                  dateRange("paymentDate", context.startDate, context.endDate),
                  {
                    paymentDate: { $exists: false },
                    ...dateRange("date", context.startDate, context.endDate),
                  },
                ],
              }
            : {
                $or: [
                  dateRange("invoiceDate", context.startDate, context.endDate),
                  {
                    invoiceDate: { $exists: false },
                    ...dateRange("date", context.startDate, context.endDate),
                  },
                ],
              }),
        }).lean(),
        MortgagePayment.find({
          propertyId: propertyMatch,
          status: { $ne: "void" },
          valueKind: valueKindMatch,
          ...dateRange(cashBasis ? "paymentDate" : "scheduledDate", context.startDate, context.endDate),
        }).lean(),
        FinancialEntry.find({
          propertyId: propertyMatch,
          organizationKey: context.organizationKey,
          status: "posted",
          valueKind: valueKindMatch,
          deletedAt: { $exists: false },
          ...dateRange(cashBasis ? "paymentDate" : "transactionDate", context.startDate, context.endDate),
        }).lean(),
        FinancialBudget.findOne({
          organizationKey: context.organizationKey,
          propertyId:
            propertyObjectIds.length === 1 ? propertyObjectIds[0] : { $exists: false },
          year: context.startDate.getUTCFullYear(),
          status: "approved",
        })
          .sort({ version: -1 })
          .lean(),
        UnitFinancialPeriod.find({
          organizationKey: context.organizationKey,
          propertyId: propertyMatch,
          effectiveFrom: { $lte: context.endDate },
          $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: context.startDate } }],
        }).lean(),
        FinancialSettings.findOne({ organizationKey: context.organizationKey }).lean(),
        CashAccount.find({
          organizationKey: context.organizationKey,
          active: true,
          currency: context.currency,
          openingBalanceDate: { $lte: context.endDate },
          ...(context.includePortfolioAccounts
            ? { $or: [{ propertyId: propertyMatch }, { propertyId: { $exists: false } }] }
            : { propertyId: propertyMatch }),
        }).lean(),
      ]);

    const referencedInvoiceIds = payments.flatMap((payment) => [
      ...(payment.invoiceId ? [payment.invoiceId] : []),
      ...(payment.allocations || []).map((allocation) => allocation.invoiceId),
    ]);
    const referencedInvoices = referencedInvoiceIds.length
      ? await Invoice.find({ _id: { $in: referencedInvoiceIds } }).lean()
      : [];
    const depositInvoiceIds = await getSecurityDepositInvoiceIds();
    const depositIdStrings = depositInvoiceIds.map(String);
    const invoiceById = new Map(
      [...invoices, ...referencedInvoices].map((invoice) => [String(invoice._id), invoice]),
    );
    let rentCollectedMinor = 0n;
    let otherCollectedMinor = 0n;
    for (const payment of payments) {
      const received = toMinorUnits(
        revenueReceiptAmount({
          status: payment.status,
          type: payment.type,
          amount: payment.amount,
          amountPaid: payment.amountPaid,
          invoiceId: payment.invoiceId ? String(payment.invoiceId) : undefined,
          allocations: payment.allocations?.map((allocation) => ({
            invoiceId: String(allocation.invoiceId),
            amount: allocation.amount,
          })),
          securityDepositInvoiceIds: depositIdStrings,
        }),
      );
      const invoice = payment.invoiceId
        ? invoiceById.get(String(payment.invoiceId))
        : undefined;
      if (invoice?.category === InvoiceType.RENT || payment.type === "rent") {
        rentCollectedMinor += received;
      } else {
        otherCollectedMinor += received;
      }
    }

    const rentInvoices = invoices.filter((invoice) => invoice.category === InvoiceType.RENT);
    const otherInvoices = invoices.filter(
      (invoice) =>
        invoice.category !== InvoiceType.RENT &&
        invoice.category !== InvoiceType.SECURITY_DEPOSIT,
    );
    let scheduledRentMinor = cashBasis
      ? rentCollectedMinor
      : rentInvoices.reduce((sum, invoice) => sum + toMinorUnits(invoice.totalAmount), 0n);
    let otherIncomeMinor = cashBasis
      ? otherCollectedMinor
      : otherInvoices.reduce((sum, invoice) => sum + toMinorUnits(invoice.totalAmount), 0n);

    let operatingExpensesMinor = 0n;
    let capitalExpendituresMinor = 0n;
    let uncategorizedExpenseCount = 0;
    for (const expense of expenses) {
      const amount = BigInt(expense.amountMinor ?? Math.round(expense.amount * 100));
      const classification = legacyExpenseClassification(expense);
      if (!expense.financialClassification || expense.financialClassification === "uncategorized") {
        uncategorizedExpenseCount++;
      }
      if (classification === "capital_expenditure") capitalExpendituresMinor += amount;
      if (classification === "operating_expense") operatingExpensesMinor += amount;
    }

    let mortgagePrincipalMinor = mortgagePayments.reduce(
      (sum, payment) => sum + BigInt(payment.principalMinor + payment.additionalPrincipalMinor),
      0n,
    );
    let mortgageInterestMinor = mortgagePayments.reduce(
      (sum, payment) => sum + BigInt(payment.interestMinor),
      0n,
    );
    let otherFinancingMinor = mortgagePayments.reduce(
      (sum, payment) => sum + BigInt(payment.feesMinor),
      0n,
    );
    let taxesMinor = 0n;
    let ownerContributionsMinor = 0n;
    let ownerDistributionsMinor = 0n;
    let concessionsMinor = 0n;
    let badDebtMinor = 0n;

    for (const entry of entries) {
      const amount = BigInt(cashBasis ? entry.amountPaidMinor : entry.totalMinor);
      switch (entry.classification) {
        case "rental_revenue": scheduledRentMinor += amount; break;
        case "other_property_revenue": otherIncomeMinor += amount; break;
        case "operating_expense": operatingExpensesMinor += amount; break;
        case "capital_expenditure": capitalExpendituresMinor += amount; break;
        case "mortgage_principal": mortgagePrincipalMinor += amount; break;
        case "mortgage_interest": mortgageInterestMinor += amount; break;
        case "other_financing_cost": otherFinancingMinor += amount; break;
        case "tax": taxesMinor += amount; break;
        case "owner_contribution": ownerContributionsMinor += amount; break;
        case "owner_distribution": ownerDistributionsMinor += amount; break;
        case "concession_credit": concessionsMinor += amount; break;
        case "bad_debt": badDebtMinor += amount; break;
      }
    }

    const rentableUnits = properties.flatMap((property) => property.units ?? []);
    const availableUnits = rentableUnits.filter((unit) => unit.status !== "unavailable");
    const occupiedUnits = availableUnits.filter((unit) => unit.status === "occupied");
    const historyUnitIds = new Set(rentHistory.map((period) => String(period.unitId)));
    const fallbackPeriods: RentPeriod[] = properties.flatMap((property) =>
      (property.units || [])
        .filter((unit) => !historyUnitIds.has(String(unit._id)))
        .map((unit) => ({
          unitId: String(unit._id),
          effectiveFrom: context.startDate,
          effectiveTo: context.endDate,
          monthlyRentMinor: Number(toMinorUnits(unit.rentAmount || 0)),
          rentable: unit.status !== "unavailable",
        })),
    );
    const grossPotentialRentMinor = grossPotentialRent(
      [...rentHistory.map((period) => ({
        unitId: String(period.unitId),
        effectiveFrom: period.effectiveFrom,
        effectiveTo: period.effectiveTo,
        monthlyRentMinor: period.monthlyRentMinor,
        rentable: period.rentable,
      })), ...fallbackPeriods],
      context.startDate,
      context.endDate,
    );
    const vacancyLossMinor =
      grossPotentialRentMinor > scheduledRentMinor
        ? grossPotentialRentMinor - scheduledRentMinor
        : 0n;

    if (settings?.taxTrackingEnabled && settings.taxMode === "estimated" && taxesMinor === 0n) {
      const estimatedTaxable = scheduledRentMinor + otherIncomeMinor - concessionsMinor - badDebtMinor - operatingExpensesMinor - mortgageInterestMinor;
      taxesMinor = estimatedTaxable > 0n
        ? estimatedTaxable * BigInt(settings.estimatedTaxRateBasisPoints || 0) / 10_000n
        : 0n;
    }

    const result = calculateFinancialLayers({
      grossPotentialRentMinor,
      scheduledRentMinor,
      rentCollectedMinor,
      otherIncomeMinor,
      vacancyLossMinor,
      concessionsMinor,
      badDebtMinor,
      operatingExpensesMinor,
      mortgagePrincipalMinor,
      mortgageInterestMinor,
      otherFinancingMinor,
      capitalExpendituresMinor,
      taxesMinor,
      ownerContributionsMinor,
      ownerDistributionsMinor,
      averageRentableUnits: availableUnits.length,
      occupiedRentableUnits: occupiedUnits.length,
    });

    const warnings = [];
    if (uncategorizedExpenseCount) {
      warnings.push({
        code: "uncategorized_expenses",
        count: uncategorizedExpenseCount,
        message: "Some legacy expenses use a system-inferred classification and require review.",
      });
    }
    if (fallbackPeriods.length) {
      warnings.push({
        code: "unit_rent_history_unavailable",
        count: fallbackPeriods.length,
        message: "Some units have no rent history for this period; their current rent was used.",
      });
    }
    const missingMortgageSplits = mortgagePayments.filter(
      (payment) => payment.totalMinor > 0 && payment.principalMinor + payment.interestMinor === 0,
    ).length;
    if (missingMortgageSplits) {
      warnings.push({
        code: "missing_mortgage_split",
        count: missingMortgageSplits,
        message: "Mortgage payments are missing principal and interest allocations.",
      });
    }

    const monthMap = new Map<string, {
      month: string;
      revenueMinor: bigint;
      operatingExpensesMinor: bigint;
      noiMinor: bigint;
      debtServiceMinor: bigint;
      capitalExpendituresMinor: bigint;
      cashFlowBeforeTaxMinor: bigint;
    }>();
    const monthKey = (date: Date) => date.toISOString().slice(0, 7);
    const ensureMonth = (date: Date) => {
      const key = monthKey(date);
      if (!monthMap.has(key)) {
        monthMap.set(key, {
          month: key,
          revenueMinor: 0n,
          operatingExpensesMinor: 0n,
          noiMinor: 0n,
          debtServiceMinor: 0n,
          capitalExpendituresMinor: 0n,
          cashFlowBeforeTaxMinor: 0n,
        });
      }
      return monthMap.get(key)!;
    };
    for (const invoice of invoices) {
      if (cashBasis || invoice.category === InvoiceType.SECURITY_DEPOSIT) continue;
      ensureMonth(invoice.issueDate).revenueMinor += toMinorUnits(invoice.totalAmount);
    }
    for (const payment of payments) {
      if (!cashBasis || !payment.paidDate) continue;
      const received = revenueReceiptAmount({
        status: payment.status,
        type: payment.type,
        amount: payment.amount,
        amountPaid: payment.amountPaid,
        invoiceId: payment.invoiceId ? String(payment.invoiceId) : undefined,
        allocations: payment.allocations?.map((allocation) => ({ invoiceId: String(allocation.invoiceId), amount: allocation.amount })),
        securityDepositInvoiceIds: depositIdStrings,
      });
      ensureMonth(payment.paidDate).revenueMinor += toMinorUnits(received);
    }
    for (const expense of expenses) {
      const date = cashBasis ? expense.paymentDate || expense.date : expense.invoiceDate || expense.date;
      const bucket = ensureMonth(date);
      const amount = BigInt(expense.amountMinor ?? Math.round(expense.amount * 100));
      if (legacyExpenseClassification(expense) === "capital_expenditure") bucket.capitalExpendituresMinor += amount;
      else bucket.operatingExpensesMinor += amount;
    }
    for (const payment of mortgagePayments) {
      const date = cashBasis ? payment.paymentDate : payment.scheduledDate;
      if (date) ensureMonth(date).debtServiceMinor += BigInt(payment.totalMinor);
    }
    for (const entry of entries) {
      const date = cashBasis ? entry.paymentDate : entry.transactionDate;
      if (!date) continue;
      const bucket = ensureMonth(date);
      const amount = BigInt(cashBasis ? entry.amountPaidMinor : entry.totalMinor);
      if (["rental_revenue", "other_property_revenue"].includes(entry.classification)) bucket.revenueMinor += amount;
      if (entry.classification === "operating_expense") bucket.operatingExpensesMinor += amount;
      if (entry.classification === "capital_expenditure") bucket.capitalExpendituresMinor += amount;
      if (["mortgage_principal", "mortgage_interest", "other_financing_cost"].includes(entry.classification)) bucket.debtServiceMinor += amount;
    }
    for (const bucket of monthMap.values()) {
      bucket.noiMinor = bucket.revenueMinor - bucket.operatingExpensesMinor;
      bucket.cashFlowBeforeTaxMinor = bucket.noiMinor - bucket.debtServiceMinor - bucket.capitalExpendituresMinor;
    }

    const propertyComparison = properties.map((property) => {
      const id = String(property._id);
      const propertyInvoices = invoices.filter((item) => String(item.propertyId) === id);
      const propertyPayments = payments.filter((item) => String(item.propertyId) === id);
      const propertyExpenses = expenses.filter((item) => String(item.propertyId) === id);
      const propertyMortgagePayments = mortgagePayments.filter((item) => String(item.propertyId) === id);
      const propertyEntries = entries.filter((item) => String(item.propertyId) === id);
      const units = (property.units || []).filter((unit) => unit.status !== "unavailable");
      let propertyRent = propertyInvoices
        .filter((item) => item.category === InvoiceType.RENT)
        .reduce((sum, item) => sum + toMinorUnits(item.totalAmount), 0n);
      let propertyOther = propertyInvoices
        .filter((item) => item.category !== InvoiceType.RENT && item.category !== InvoiceType.SECURITY_DEPOSIT)
        .reduce((sum, item) => sum + toMinorUnits(item.totalAmount), 0n);
      if (cashBasis) {
        propertyRent = 0n;
        propertyOther = 0n;
        for (const payment of propertyPayments) {
          const amount = toMinorUnits(revenueReceiptAmount({
            status: payment.status,
            type: payment.type,
            amount: payment.amount,
            amountPaid: payment.amountPaid,
            invoiceId: payment.invoiceId ? String(payment.invoiceId) : undefined,
            allocations: payment.allocations?.map((allocation) => ({ invoiceId: String(allocation.invoiceId), amount: allocation.amount })),
            securityDepositInvoiceIds: depositIdStrings,
          }));
          const sourceInvoice = payment.invoiceId ? invoiceById.get(String(payment.invoiceId)) : undefined;
          if (sourceInvoice?.category === InvoiceType.RENT || payment.type === "rent") propertyRent += amount;
          else propertyOther += amount;
        }
      }
      let propertyOperating = propertyExpenses
        .filter((item) => legacyExpenseClassification(item) === "operating_expense")
        .reduce((sum, item) => sum + BigInt(item.amountMinor ?? Math.round(item.amount * 100)), 0n);
      let propertyCapex = propertyExpenses
        .filter((item) => legacyExpenseClassification(item) === "capital_expenditure")
        .reduce((sum, item) => sum + BigInt(item.amountMinor ?? Math.round(item.amount * 100)), 0n);
      let propertyPrincipal = propertyMortgagePayments.reduce((sum, item) => sum + BigInt(item.principalMinor + item.additionalPrincipalMinor), 0n);
      let propertyInterest = propertyMortgagePayments.reduce((sum, item) => sum + BigInt(item.interestMinor), 0n);
      let propertyFinancing = propertyMortgagePayments.reduce((sum, item) => sum + BigInt(item.feesMinor), 0n);
      for (const entry of propertyEntries) {
        const amount = BigInt(cashBasis ? entry.amountPaidMinor : entry.totalMinor);
        if (entry.classification === "rental_revenue") propertyRent += amount;
        if (entry.classification === "other_property_revenue") propertyOther += amount;
        if (entry.classification === "operating_expense") propertyOperating += amount;
        if (entry.classification === "capital_expenditure") propertyCapex += amount;
        if (entry.classification === "mortgage_principal") propertyPrincipal += amount;
        if (entry.classification === "mortgage_interest") propertyInterest += amount;
        if (entry.classification === "other_financing_cost") propertyFinancing += amount;
      }
      const propertyResult = calculateFinancialLayers({
        scheduledRentMinor: propertyRent,
        otherIncomeMinor: propertyOther,
        operatingExpensesMinor: propertyOperating,
        mortgagePrincipalMinor: propertyPrincipal,
        mortgageInterestMinor: propertyInterest,
        otherFinancingMinor: propertyFinancing,
        capitalExpendituresMinor: propertyCapex,
        averageRentableUnits: units.length,
        occupiedRentableUnits: units.filter((unit) => unit.status === "occupied").length,
      });
      return {
        id,
        name: property.name,
        unitCount: units.length,
        occupancy: propertyResult.metrics.physicalOccupancy,
        effectiveGrossIncomeMinor: propertyResult.effectiveGrossIncomeMinor,
        operatingExpensesMinor: propertyResult.operatingExpensesMinor,
        noiMinor: propertyResult.noiMinor,
        noiMargin: propertyResult.metrics.noiMargin,
        debtServiceMinor: propertyResult.debtServiceMinor,
        dscr: propertyResult.metrics.dscr,
        capitalExpendituresMinor: propertyCapex,
        cashFlowBeforeTaxMinor: propertyResult.cashFlowBeforeTaxMinor,
        cashFlowPerUnitMinor: propertyResult.metrics.cashFlowPerUnitMinor,
      };
    });

    const budgetComparison = budget
      ? (() => {
          const startMonth = context.startDate.getUTCFullYear() === budget.year
            ? context.startDate.getUTCMonth()
            : 0;
          const endMonth = context.endDate.getUTCFullYear() === budget.year
            ? context.endDate.getUTCMonth()
            : 11;
          const sumBudget = (classifications: string[]) =>
            budget.lines
              .filter((line) => classifications.includes(line.classification))
              .reduce(
                (sum, line) =>
                  sum + line.monthlyMinor
                    .slice(startMonth, endMonth + 1)
                    .reduce((lineSum, amount) => lineSum + BigInt(amount), 0n),
                0n,
              );
          return [
            {
              label: "effective_gross_income",
              actualMinor: result.effectiveGrossIncomeMinor,
              budgetMinor: sumBudget(["rental_revenue", "other_property_revenue"]),
              ...budgetVariance(
                result.effectiveGrossIncomeMinor,
                sumBudget(["rental_revenue", "other_property_revenue"]),
                "revenue",
              ),
            },
            {
              label: "operating_expenses",
              actualMinor: result.operatingExpensesMinor,
              budgetMinor: sumBudget(["operating_expense"]),
              ...budgetVariance(
                result.operatingExpensesMinor,
                sumBudget(["operating_expense"]),
                "expense",
              ),
            },
            {
              label: "capital_expenditures",
              actualMinor: result.capitalExpendituresMinor,
              budgetMinor: sumBudget(["capital_expenditure"]),
              ...budgetVariance(
                result.capitalExpendituresMinor,
                sumBudget(["capital_expenditure"]),
                "neutral",
              ),
            },
          ];
        })()
      : [];

    const cashAccountIds = cashAccounts.map((account) => account._id);
    const bankMovements = cashAccountIds.length
      ? await BankTransaction.find({
          organizationKey: context.organizationKey,
          cashAccountId: { $in: cashAccountIds },
          status: "posted",
          transactionDate: { $lte: context.endDate },
        }).lean()
      : [];
    const accountById = new Map(cashAccounts.map((account) => [String(account._id), account]));
    const eligibleMovements = bankMovements.filter((transaction) => {
      const account = accountById.get(String(transaction.cashAccountId));
      return account && transaction.transactionDate >= account.openingBalanceDate;
    });
    const periodMovements = eligibleMovements.filter((transaction) => transaction.transactionDate >= context.startDate);
    const endingBalanceMinor = cashAccounts.reduce((sum, account) => {
      const canUseProviderBalance =
        account.providerCurrentBalanceMinor !== undefined &&
        account.providerBalanceDate &&
        account.providerBalanceDate <= context.endDate;
      if (canUseProviderBalance) return sum + BigInt(account.providerCurrentBalanceMinor!);
      const movements = eligibleMovements
        .filter((transaction) => String(transaction.cashAccountId) === String(account._id))
        .reduce((total, transaction) => total + BigInt(transaction.amountMinor), 0n);
      return sum + BigInt(account.openingBalanceMinor) + movements;
    }, 0n);
    const periodMovementMinor = periodMovements.reduce((sum, transaction) => sum + BigInt(transaction.amountMinor), 0n);
    const cashPosition = cashAccounts.length
      ? {
          openingBalanceMinor: endingBalanceMinor - periodMovementMinor,
          movementMinor: periodMovementMinor,
          endingBalanceMinor,
          reconciled: eligibleMovements.every((transaction) => transaction.reconciliationStatus !== "unmatched"),
          accountCount: cashAccounts.length,
        }
      : null;

    return serializeMoney({
      context: {
        startDate: context.startDate.toISOString(),
        endDate: context.endDate.toISOString(),
        basis: context.basis,
        valueKinds: context.valueKinds,
        currency: context.currency,
        timezone: context.timezone,
      },
      properties: properties.map((property) => ({
        id: String(property._id),
        name: property.name,
        units: property.units?.length ?? 0,
      })),
      totals: result,
      trend: [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)),
      propertyComparison,
      budgetComparison,
      taxTrackingEnabled: settings?.taxTrackingEnabled || entries.some((entry) => entry.classification === "tax"),
      taxValueKind: settings?.taxMode === "estimated" && !entries.some((entry) => entry.classification === "tax") ? "estimated" : "actual",
      cashPosition,
      budget: budget
        ? { id: String(budget._id), name: budget.name, version: budget.version }
        : null,
      warnings,
      calculatedAt: new Date().toISOString(),
      sourceCounts: {
        invoices: invoices.length,
        payments: payments.length,
        expenses: expenses.length,
        mortgagePayments: mortgagePayments.length,
        supplementalEntries: entries.length,
      },
    });
  }
}

export const financialPerformanceService = new FinancialPerformanceService();
