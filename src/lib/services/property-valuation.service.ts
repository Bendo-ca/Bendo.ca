import { Types } from "mongoose";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { CapitalProject, FinancialEntry, Lease, Property, PropertyValuationRun } from "@/models";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";
import { requirePropertyAccess, SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import {
  buildScenarioAssumptions,
  calculateValuation,
  PROPERTY_VALUATION_CALCULATION_VERSION,
  VALUATION_HORIZONS,
  VALUATION_MONTHS,
  VALUATION_YEARS,
  type ValuationAssumptions,
  type ValuationInput,
} from "@/lib/finance/property-valuation";

const currency = "CAD";

function dollars(minor: number | undefined) {
  return Number(minor || 0) / 100;
}

function pct(value: unknown, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return number / 100;
}

function money(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function endOfToday() {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
}

function startTrailing12(endDate: Date) {
  const start = new Date(endDate);
  start.setFullYear(start.getFullYear() - 1);
  start.setDate(start.getDate() + 1);
  start.setHours(0, 0, 0, 0);
  return start;
}

function csvSafeText(value: unknown) {
  const text = String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function defaultAssumptions(capexByYear: number[]): ValuationAssumptions {
  return {
    rentGrowthRate: 0.02,
    otherIncomeGrowthRate: 0.02,
    vacancyCreditLossRate: 0.05,
    expenseGrowthRate: 0.03,
    discountRate: 0.09,
    exitCapRate: 0.06,
    sellingCostRate: 0.03,
    fixedSellingCosts: 0,
    capitalExpenditures: Array.from({ length: VALUATION_YEARS }, (_, index) => capexByYear[index] ?? 0),
    leasingCosts: Array.from({ length: VALUATION_MONTHS }, () => 0),
  };
}

export async function getPropertyValuationSnapshot(user: AuthenticatedAccessUser, propertyId: string) {
  const resolvedPropertyId = await requirePropertyAccess(user, propertyId);
  const periodEnd = endOfToday();
  const periodStart = startTrailing12(periodEnd);
  const [property, leases, entries, capitalProjects] = await Promise.all([
    Property.findById(resolvedPropertyId).select("name address units").lean(),
    Lease.find({ propertyId: resolvedPropertyId, status: { $in: ["active", "pending", "pending_signature"] } })
      .select("unitId startDate endDate status terms.rentAmount")
      .lean(),
    FinancialEntry.find({
      organizationKey: SINGLE_COMPANY_KEY,
      propertyId: resolvedPropertyId,
      transactionDate: { $gte: periodStart, $lte: periodEnd },
      status: { $in: ["approved", "posted"] },
      deletedAt: null,
    }).lean(),
    CapitalProject.find({
      organizationKey: SINGLE_COMPANY_KEY,
      propertyId: resolvedPropertyId,
      status: { $nin: ["cancelled", "completed"] },
    }).lean(),
  ]);
  if (!property) throw Object.assign(new Error("Property not found"), { statusCode: 404 });

  const unitRent = new Map((property.units || []).map((unit: any) => [String(unit._id), Number(unit.rentAmount || 0)]));
  const leaseRentMonthly = leases.reduce((sum, lease: any) => {
    const rent = Number(lease.terms?.rentAmount);
    return sum + (Number.isFinite(rent) ? rent : unitRent.get(String(lease.unitId)) || 0);
  }, 0);
  const scheduledRentAnnual = leaseRentMonthly * 12;
  const physicalVacancyRate = property.units?.length
    ? Math.max(0, 1 - leases.length / property.units.length)
    : 0;

  const incomeEntries = entries.filter((entry: any) =>
    ["rental_revenue", "other_property_revenue", "concession_credit", "bad_debt"].includes(entry.classification),
  );
  const operatingExpenseEntries = entries.filter((entry: any) => entry.classification === "operating_expense");
  const rentalRevenue = incomeEntries
    .filter((entry: any) => entry.classification === "rental_revenue")
    .reduce((sum: number, entry: any) => sum + dollars(entry.baseTotalMinor ?? entry.totalMinor), 0);
  const otherIncome = incomeEntries
    .filter((entry: any) => entry.classification === "other_property_revenue")
    .reduce((sum: number, entry: any) => sum + dollars(entry.baseTotalMinor ?? entry.totalMinor), 0);
  const contraIncome = incomeEntries
    .filter((entry: any) => ["concession_credit", "bad_debt"].includes(entry.classification))
    .reduce((sum: number, entry: any) => sum + dollars(entry.baseTotalMinor ?? entry.totalMinor), 0);
  const operatingExpenses = operatingExpenseEntries.reduce(
    (sum: number, entry: any) => sum + dollars(entry.baseTotalMinor ?? entry.totalMinor),
    0,
  );

  const hasTrailingIncome = incomeEntries.length > 0;
  const hasOperatingExpenses = operatingExpenseEntries.length > 0;
  const capexByYear = Array.from({ length: VALUATION_YEARS }, () => 0);
  for (const project of capitalProjects as any[]) {
    const date = project.plannedCompletionDate || project.plannedStartDate || project.createdAt;
    const year = date ? Math.max(1, Math.ceil((new Date(date).getTime() - periodEnd.getTime()) / (365 * 24 * 60 * 60 * 1000))) : 1;
    if (year >= 1 && year <= VALUATION_YEARS) capexByYear[year - 1] += dollars(project.approvedBudgetMinor);
  }

  const currentAnnualRent = scheduledRentAnnual || rentalRevenue;
  const currentOtherIncome = otherIncome;
  const currentVacancyCreditLoss = Math.max(contraIncome, currentAnnualRent * physicalVacancyRate);
  const currentOperatingExpenses = operatingExpenses;
  const leasesByUnit = new Map<string, any[]>();
  for (const lease of leases as any[]) {
    const key = String(lease.unitId);
    leasesByUnit.set(key, [...(leasesByUnit.get(key) || []), lease]);
  }
  const unitForecasts = (property.units || []).map((unit: any) => {
    const unitLeases = (leasesByUnit.get(String(unit._id)) || []).sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
    );
    const marketRent = Number(unit.rentAmount || 0);
    return {
      unitId: String(unit._id),
      unitLabel: unit.unitNumber || String(unit._id),
      renewalProbability: 0.7,
      downtimeMonths: 1,
      renewalMonthlyRent: marketRent,
      replacementMonthlyRent: marketRent,
      turnoverCost: Math.max(0, marketRent * 0.5),
      leaseAmounts: unitLeases.map((lease) => ({
        startDate: new Date(lease.startDate).toISOString().slice(0, 10),
        endDate: new Date(lease.endDate).toISOString().slice(0, 10),
        monthlyRent: Number(lease.terms?.rentAmount || marketRent),
      })),
    };
  });
  const warnings = [
    !hasTrailingIncome ? "No trailing-12 income records were found; contractual rent is used as the starting rent basis." : "",
    !hasOperatingExpenses ? "No trailing-12 operating expenses were found. Confirm expenses before relying on the valuation." : "",
    physicalVacancyRate > 0 ? "Vacancy is estimated from occupied units and should be reviewed." : "",
    "Future renewal probability, downtime, replacement rent, and turnover costs are illustrative defaults until confirmed.",
  ].filter(Boolean);

  return {
    property,
    periodStart,
    periodEnd,
    warnings,
    missing: {
      trailingIncome: !hasTrailingIncome,
      operatingExpenses: !hasOperatingExpenses,
      leaseExpenseReimbursementRules: true,
    },
    review: {
      annualIncome: currentAnnualRent + currentOtherIncome,
      operatingExpenses: currentOperatingExpenses,
      noi: currentAnnualRent - currentVacancyCreditLoss + currentOtherIncome - currentOperatingExpenses,
      sourcePeriod: `${periodStart.toISOString().slice(0, 10)} to ${periodEnd.toISOString().slice(0, 10)}`,
      notes: [
        "Contractual rent, recorded receipts, and forecasts are kept separate.",
        "Mortgage payments, depreciation, owner income taxes, GST/QST remittances, and capital expenditures are excluded from NOI.",
        "Expense reimbursements are not assumed without recorded eligible lease terms.",
      ],
    },
    input: {
      propertyId: String(property._id),
      propertyName: property.name,
      currency,
      valuationDate: new Date().toISOString(),
      currentAnnualRent,
      currentOtherIncome,
      currentOperatingExpenses,
      currentVacancyCreditLoss,
      unitForecasts,
      assumptions: buildScenarioAssumptions(defaultAssumptions(capexByYear)),
    } satisfies ValuationInput,
  };
}

export async function previewPropertyValuation(user: AuthenticatedAccessUser, propertyId: string) {
  const snapshot = await getPropertyValuationSnapshot(user, propertyId);
  return { ...snapshot, results: calculateValuation(snapshot.input) };
}

export async function savePropertyValuationRun(user: AuthenticatedAccessUser, propertyId: string, body: any) {
  const snapshot = await getPropertyValuationSnapshot(user, propertyId);
  const baseAssumptions = defaultAssumptions(snapshot.input.assumptions.base.capitalExpenditures);
  const input: ValuationInput = {
    ...snapshot.input,
    unitForecasts: Array.isArray(body.unitForecasts)
      ? (snapshot.input.unitForecasts || []).map((unit) => {
          const override = body.unitForecasts.find((item: any) => String(item.unitId) === String(unit.unitId));
          return override
            ? {
                ...unit,
                renewalProbability: pct(override.renewalProbabilityPercent, unit.renewalProbability),
                downtimeMonths: Math.max(0, Math.round(Number(override.downtimeMonths ?? unit.downtimeMonths))),
                renewalMonthlyRent: money(override.renewalMonthlyRent, unit.renewalMonthlyRent),
                replacementMonthlyRent: money(override.replacementMonthlyRent, unit.replacementMonthlyRent),
                turnoverCost: money(override.turnoverCost, unit.turnoverCost),
              }
            : unit;
        })
      : snapshot.input.unitForecasts,
    currentAnnualRent: money(body.currentAnnualRent, snapshot.input.currentAnnualRent),
    currentOtherIncome: money(body.currentOtherIncome, snapshot.input.currentOtherIncome),
    currentOperatingExpenses: money(body.currentOperatingExpenses, snapshot.input.currentOperatingExpenses),
    currentVacancyCreditLoss: money(body.currentVacancyCreditLoss, snapshot.input.currentVacancyCreditLoss),
    assumptions: buildScenarioAssumptions({
      ...baseAssumptions,
      rentGrowthRate: pct(body.rentGrowthRatePercent, baseAssumptions.rentGrowthRate),
      otherIncomeGrowthRate: pct(body.otherIncomeGrowthRatePercent, baseAssumptions.otherIncomeGrowthRate),
      vacancyCreditLossRate: pct(body.vacancyCreditLossRatePercent, baseAssumptions.vacancyCreditLossRate),
      expenseGrowthRate: pct(body.expenseGrowthRatePercent, baseAssumptions.expenseGrowthRate),
      discountRate: pct(body.discountRatePercent, baseAssumptions.discountRate),
      exitCapRate: pct(body.exitCapRatePercent, baseAssumptions.exitCapRate),
      sellingCostRate: pct(body.sellingCostRatePercent, baseAssumptions.sellingCostRate),
      fixedSellingCosts: money(body.fixedSellingCosts, 0),
      capitalExpenditures: Array.from({ length: VALUATION_YEARS }, (_, index) =>
        money(body.capitalExpenditures?.[index], baseAssumptions.capitalExpenditures[index] ?? 0),
      ),
      leasingCosts: Array.from({ length: VALUATION_MONTHS }, (_, index) =>
        money(body.leasingCosts?.[index], baseAssumptions.leasingCosts?.[index] ?? 0),
      ),
    }),
  };
  const results = calculateValuation(input);
  const run = await PropertyValuationRun.create({
    organizationKey: SINGLE_COMPANY_KEY,
    propertyId: new Types.ObjectId(propertyId),
    createdBy: new Types.ObjectId(user.id),
    valuationDate: new Date(input.valuationDate),
    currency: input.currency,
    calculationVersion: PROPERTY_VALUATION_CALCULATION_VERSION,
    snapshot: { ...snapshot, input },
    results,
  });
  return run.toObject();
}

export async function getAuthorizedValuationRun(user: AuthenticatedAccessUser, runId: string) {
  if (!Types.ObjectId.isValid(runId)) throw Object.assign(new Error("Invalid valuation run"), { statusCode: 400 });
  const run = await PropertyValuationRun.findById(runId).lean();
  if (!run) throw Object.assign(new Error("Valuation run not found"), { statusCode: 404 });
  await requirePropertyAccess(user, String(run.propertyId));
  return run;
}

export async function exportValuationExcel(run: any) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bendo.ca";
  workbook.calcProperties.fullCalcOnLoad = true;
  const snapshot = run.snapshot;
  const input = snapshot.input as ValuationInput;
  const base = input.assumptions.base;
  const summary = workbook.addWorksheet("Summary", { views: [{ state: "frozen", ySplit: 1 }] });
  summary.columns = [{ width: 34 }, { width: 22 }, { width: 22 }, { width: 22 }, { width: 22 }];
  summary.addRow(["Property", csvSafeText(input.propertyName)]);
  summary.addRow(["Valuation date", new Date(input.valuationDate)]);
  summary.addRow(["Current NOI", { formula: "B5-B6+B7-B8", result: snapshot.review.noi }]);
  summary.addRow([]);
  summary.addRow(["Annual rent", input.currentAnnualRent]);
  summary.addRow(["Vacancy and credit loss", input.currentVacancyCreditLoss]);
  summary.addRow(["Other income", input.currentOtherIncome]);
  summary.addRow(["Operating expenses", input.currentOperatingExpenses]);
  summary.addRow([]);
  summary.addRow(["Editable base assumptions"]);
  [
    ["Rent growth", base.rentGrowthRate],
    ["Other income growth", base.otherIncomeGrowthRate],
    ["Vacancy / credit loss", base.vacancyCreditLossRate],
    ["Expense growth", base.expenseGrowthRate],
    ["Discount rate", base.discountRate],
    ["Exit cap rate", base.exitCapRate],
    ["Selling costs", base.sellingCostRate],
    ["Fixed selling costs", base.fixedSellingCosts],
  ].forEach((row) => summary.addRow(row));
  for (const row of summary.getRows(5, 4) || []) row.getCell(2).numFmt = "$#,##0";
  for (const row of summary.getRows(11, 7) || []) row.getCell(2).numFmt = "0.00%";

  const projection = workbook.addWorksheet("Annual projections", { views: [{ state: "frozen", ySplit: 1 }] });
  projection.addRow(["Year", "Potential rent", "Other income", "Vacancy loss", "Effective income", "Operating expenses", "NOI", "Capex", "Cash flow"]);
  for (let year = 1; year <= VALUATION_YEARS; year += 1) {
    const rowNumber = year + 1;
    projection.addRow([
      year,
      { formula: `Summary!$B$5*(1+Summary!$B$11)^A${rowNumber}` },
      { formula: `Summary!$B$7*(1+Summary!$B$12)^A${rowNumber}` },
      { formula: `B${rowNumber}*Summary!$B$13` },
      { formula: `B${rowNumber}+C${rowNumber}-D${rowNumber}` },
      { formula: `Summary!$B$8*(1+Summary!$B$14)^A${rowNumber}` },
      { formula: `E${rowNumber}-F${rowNumber}` },
      base.capitalExpenditures[year - 1] ?? 0,
      { formula: `G${rowNumber}-H${rowNumber}` },
    ]);
  }
  projection.columns.forEach((column) => (column.width = 18));
  projection.getColumn(1).width = 10;
  for (let row = 2; row <= VALUATION_YEARS + 1; row += 1) {
    for (let column = 2; column <= 9; column += 1) projection.getCell(row, column).numFmt = "$#,##0";
  }

  const leaseForecasts = workbook.addWorksheet("Lease Forecasts", { views: [{ state: "frozen", ySplit: 1 }] });
  leaseForecasts.addRow([
    "Month",
    "Period start",
    "Scheduled rent",
    "Concessions",
    "Modeled vacancy",
    "Credit loss",
    "Effective income",
    "NOI",
    "Cash flow",
  ]);
  for (const month of run.results.scenarios.base.monthlyProjections || []) {
    leaseForecasts.addRow([
      month.month,
      month.periodStart,
      month.scheduledRent,
      month.concessions,
      month.modeledVacancyLoss,
      month.creditLoss,
      month.effectiveGrossIncome,
      month.noi,
      month.cashFlow,
    ]);
  }
  leaseForecasts.columns.forEach((column) => (column.width = 18));
  for (let row = 2; row <= leaseForecasts.rowCount; row += 1) {
    for (let column = 3; column <= 9; column += 1) leaseForecasts.getCell(row, column).numFmt = "$#,##0";
  }

  const horizons = workbook.addWorksheet("Horizon results", { views: [{ state: "frozen", ySplit: 1 }] });
  horizons.addRow(["Horizon", "Gross terminal value", "Net sale proceeds", "Operating PV", "Estimated value today"]);
  for (const horizon of VALUATION_HORIZONS) {
    const row = horizons.rowCount + 1;
    horizons.addRow([
      horizon,
      { formula: `'Annual projections'!G${horizon + 2}/Summary!$B$16` },
      { formula: `B${row}-(B${row}*Summary!$B$17)-Summary!$B$18` },
      { formula: `SUMPRODUCT('Annual projections'!I2:I${horizon + 1},1/(1+Summary!$B$15)^'Annual projections'!A2:A${horizon + 1})` },
      { formula: `D${row}+C${row}/(1+Summary!$B$15)^A${row}` },
    ]);
  }
  horizons.columns.forEach((column) => (column.width = 22));
  for (let row = 2; row <= horizons.rowCount; row += 1) {
    for (let column = 2; column <= 5; column += 1) horizons.getCell(row, column).numFmt = "$#,##0";
  }

  const sensitivity = workbook.addWorksheet("Scenarios Sensitivity");
  sensitivity.addRow(["Scenario", "3-year", "5-year", "7-year", "10-year"]);
  for (const scenario of ["conservative", "base", "optimistic"] as const) {
    sensitivity.addRow([
      scenario,
      ...run.results.scenarios[scenario].horizons.map((horizon: any) => horizon.estimatedValueToday ?? "Not capitalizable"),
    ]);
  }
  sensitivity.addRow([]);
  sensitivity.addRow(["Base discount/cap sensitivity", "Exit cap -0.50%", "Base exit cap", "Exit cap +0.50%"]);
  for (const discountDelta of [-0.01, 0, 0.01]) {
    sensitivity.addRow([
      `${discountDelta < 0 ? "Discount -1.00%" : discountDelta > 0 ? "Discount +1.00%" : "Base discount"}`,
      ...[-0.005, 0, 0.005].map((capDelta) =>
        run.results.sensitivity.find(
          (item: any) =>
            Math.abs(item.discountRate - Math.max(-0.99, input.assumptions.base.discountRate + discountDelta)) < 0.000001 &&
            Math.abs(item.exitCapRate - Math.max(0.0001, input.assumptions.base.exitCapRate + capDelta)) < 0.000001,
        )?.value ?? "Not capitalizable",
      ),
    ]);
  }
  sensitivity.columns.forEach((column) => (column.width = 22));
  for (let row = 2; row <= sensitivity.rowCount; row += 1) {
    for (let column = 2; column <= 5; column += 1) sensitivity.getCell(row, column).numFmt = "$#,##0";
  }

  const notes = workbook.addWorksheet("Source notes");
  notes.addRows([
    ["Calculation version", run.calculationVersion],
    ["Convention", run.results.convention],
    ["Data source period", snapshot.review.sourcePeriod],
    ["Warning", snapshot.warnings.join(" | ")],
    ["Reimbursements", "Expense reimbursements are excluded unless eligible lease categories, allocation methods, caps, and dates are recorded in Bendo."],
    ["Disclaimer", "Estimated Quebec investment value based on your assumptions. Not a certified appraisal, TAL/legal advice, tax advice, or guaranteed sale price."],
  ]);
  return workbook.xlsx.writeBuffer();
}

export async function exportValuationPdf(run: any) {
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ margin: 48, size: "LETTER" });
  doc.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
  const snapshot = run.snapshot;
  const input = snapshot.input as ValuationInput;
  const results = run.results.scenarios.base;
  doc.fillColor("#0f766e").fontSize(22).text("Bendo Property Valuation");
  doc.fillColor("#111827").fontSize(12).moveDown().text(csvSafeText(input.propertyName));
  doc.text(`Report date: ${new Date(run.createdAt).toISOString().slice(0, 10)}`);
  doc.moveDown().text("Estimated Quebec investment value based on your assumptions. This is not a certified appraisal, TAL/legal advice, tax advice, or guaranteed sale price.");
  doc.moveDown().fontSize(14).text("Current NOI");
  doc.fontSize(11).text(`Source period: ${snapshot.review.sourcePeriod}`);
  doc.text(`Current annual NOI: ${Math.round(snapshot.review.noi).toLocaleString()} ${input.currency}`);
  if (snapshot.warnings.length) doc.fillColor("#b45309").text(`Warnings: ${snapshot.warnings.join(" ")}`).fillColor("#111827");
  doc.moveDown().fontSize(10).text("Expense reimbursements are excluded unless eligible lease categories, allocation methods, caps, and dates are recorded. Unsupported reimbursement structures are flagged rather than approximated.");
  doc.moveDown().fontSize(14).text("Four-horizon results");
  for (const horizon of results.horizons) {
    doc.fontSize(11).text(
      `${horizon.horizon} years: value today ${horizon.estimatedValueToday == null ? "not capitalizable" : Math.round(horizon.estimatedValueToday).toLocaleString()} | gross sale ${horizon.grossTerminalValue == null ? "n/a" : Math.round(horizon.grossTerminalValue).toLocaleString()} | net sale ${horizon.netSaleProceeds == null ? "n/a" : Math.round(horizon.netSaleProceeds).toLocaleString()}`,
    );
  }
  doc.addPage().fontSize(14).text("Annual breakdown");
  doc.fontSize(9);
  for (const projection of results.projections) {
    doc.text(
      `Y${projection.year}: income ${Math.round(projection.effectiveGrossIncome).toLocaleString()} | expenses ${Math.round(projection.operatingExpenses).toLocaleString()} | NOI ${Math.round(projection.noi).toLocaleString()} | capex ${Math.round(projection.capitalExpenditures).toLocaleString()} | CF ${Math.round(projection.cashFlow).toLocaleString()}`,
    );
  }
  doc.moveDown().fontSize(12).text("Calculation explanation");
  doc.fontSize(10).text(run.results.convention);
  doc.text("Property value is before financing; mortgage payments and balances are not subtracted. CAD, GST/QST and Quebec tax handling should be confirmed with a Quebec-qualified accountant.");
  doc.end();
  return done;
}
