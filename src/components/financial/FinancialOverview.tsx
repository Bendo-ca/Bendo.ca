"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calculator,
  Download,
  Landmark,
  Loader2,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

type Money = string;
interface Totals {
  effectiveGrossIncomeMinor: Money;
  operatingExpensesMinor: Money;
  noiMinor: Money;
  debtServiceMinor: Money;
  mortgageInterestMinor: Money;
  mortgagePrincipalMinor: Money;
  otherFinancingMinor: Money;
  capitalExpendituresMinor: Money;
  cashFlowBeforeTaxMinor: Money;
  taxesMinor: Money;
  cashFlowAfterTaxMinor: Money;
  ownerContributionsMinor: Money;
  ownerDistributionsMinor: Money;
  netChangeInCashMinor: Money;
  scheduledRentMinor: Money;
  rentCollectedMinor: Money;
  otherIncomeMinor: Money;
  vacancyLossMinor: Money;
  concessionsMinor: Money;
  creditsMinor: Money;
  badDebtMinor: Money;
  metrics: {
    noiMargin: number | null;
    dscr: number | null;
    operatingExpenseRatio: number | null;
    collectionRate: number | null;
    physicalOccupancy: number | null;
    economicOccupancy: number | null;
    cashFlowPerUnitMinor: Money | null;
    noiPerUnitMinor: Money | null;
  };
}

interface OverviewData {
  context: { startDate: string; endDate: string; basis: string; currency: string; valueKinds: string[] };
  properties: Array<{ id: string; name: string; units: number }>;
  totals: Totals | null;
  trend?: Array<Record<string, string>>;
  propertyComparison?: Array<{
    id: string;
    name: string;
    unitCount: number;
    occupancy: number | null;
    effectiveGrossIncomeMinor: Money;
    operatingExpensesMinor: Money;
    noiMinor: Money;
    noiMargin: number | null;
    debtServiceMinor: Money;
    dscr: number | null;
    capitalExpendituresMinor: Money;
    cashFlowBeforeTaxMinor: Money;
    cashFlowPerUnitMinor: Money | null;
  }>;
  budgetComparison?: Array<{
    label: string;
    actualMinor: Money;
    budgetMinor: Money;
    amountMinor: Money;
    percentage: number | null;
    favourable: boolean | null;
  }>;
  taxTrackingEnabled?: boolean;
  taxValueKind?: "actual" | "estimated";
  cashPosition?: { openingBalanceMinor: Money; movementMinor: Money; endingBalanceMinor: Money; reconciled: boolean; accountCount: number } | null;
  warnings: Array<{ code: string; count: number; message: string }>;
  calculatedAt?: string;
}

function rangeFor(preset: string) {
  const now = new Date();
  let start = new Date(now.getFullYear(), now.getMonth(), 1);
  let end = now;
  if (preset === "previous-month") {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else if (preset === "quarter") {
    start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
  } else if (preset === "previous-quarter") {
    const quarterStart = Math.floor(now.getMonth() / 3) * 3;
    start = new Date(now.getFullYear(), quarterStart - 3, 1);
    end = new Date(now.getFullYear(), quarterStart, 0, 23, 59, 59, 999);
  } else if (preset === "year-to-date") {
    start = new Date(now.getFullYear(), 0, 1);
  } else if (preset === "previous-year") {
    start = new Date(now.getFullYear() - 1, 0, 1);
    end = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
  } else if (preset === "trailing-12") {
    start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  }
  return { start: start.toISOString(), end: end.toISOString() };
}

export default function FinancialOverview() {
  const { t, formatCurrency, formatPercentage } = useLocalizationContext();
  const [propertyId, setPropertyId] = useState("portfolio");
  const [period, setPeriod] = useState("year-to-date");
  const [basis, setBasis] = useState("accrual");
  const [view, setView] = useState("actual");
  const [data, setData] = useState<OverviewData | null>(null);
  const [propertyOptions, setPropertyOptions] = useState<OverviewData["properties"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const range = rangeFor(period);
    const params = new URLSearchParams({ startDate: range.start, endDate: range.end, basis, view });
    if (propertyId !== "portfolio") params.set("propertyId", propertyId);
    return params;
  }, [basis, period, propertyId, view]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/financial-performance/overview?${query}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.error || "Unable to load financial performance");
      setData(body.data);
      if (propertyId === "portfolio") setPropertyOptions(body.data.properties || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load financial performance");
    } finally {
      setLoading(false);
    }
  }, [propertyId, query]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const money = (value?: Money | null) => formatCurrency(Number(value || 0));
  const percent = (value?: number | null) =>
    value == null ? t("financial.notApplicable") : formatPercentage(value);
  const totals = data?.totals;
  const cards = totals
    ? [
        ["financial.effectiveGrossIncome", totals.effectiveGrossIncomeMinor, TrendingUp, "positive"],
        ["financial.operatingExpenses", totals.operatingExpensesMinor, TrendingDown, "negative"],
        ["financial.noi", totals.noiMinor, Calculator, "positive"],
        ["financial.noiMargin", null, TrendingUp, "positive"],
        ["financial.debtService", totals.debtServiceMinor, Landmark, "negative"],
        ["financial.capex", totals.capitalExpendituresMinor, Building2, "neutral"],
        ["financial.cashFlowBeforeTax", totals.cashFlowBeforeTaxMinor, WalletCards, "positive"],
        ...(data?.taxTrackingEnabled
          ? [["financial.cashFlowAfterTax", totals.cashFlowAfterTaxMinor, Receipt, "positive"] as const]
          : []),
      ] as const
    : [];
  const chartData = (data?.trend || []).map((item) => ({
    month: item.month,
    revenue: Number(item.revenueMinor),
    expenses: Number(item.operatingExpensesMinor),
    noi: Number(item.noiMinor),
    debtService: Number(item.debtServiceMinor),
    capex: Number(item.capitalExpendituresMinor),
    cashFlow: Number(item.cashFlowBeforeTaxMinor),
  }));

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("financial.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("financial.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><a href={`/api/financial-performance/export?${query}`}><Download className="mr-2 h-4 w-4" />{t("financial.export")}</a></Button>
          <Button variant="outline" asChild><Link href="/dashboard/accounting/financial-performance/transactions/new"><Plus className="mr-2 h-4 w-4" />{t("financial.addTransaction")}</Link></Button>
          <Button variant="outline" asChild><Link href="/dashboard/accounting/financial-performance/mortgages"><Landmark className="mr-2 h-4 w-4" />{t("financial.addMortgage")}</Link></Button>
          <Button variant="outline" asChild><Link href="/dashboard/accounting/financial-performance/settings">{t("admin.tabs.settings")}</Link></Button>
          <Button asChild><Link href="/dashboard/accounting/financial-performance/capital-expenditures"><Building2 className="mr-2 h-4 w-4" />{t("financial.addCapex")}</Link></Button>
        </div>
      </div>

      <Card className="py-4"><CardContent className="grid gap-3 px-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs font-medium text-muted-foreground"><span>{t("financial.property")}</span><Select value={propertyId} onValueChange={setPropertyId}><SelectTrigger aria-label={t("financial.property")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="portfolio">{t("financial.completePortfolio")}</SelectItem>{propertyOptions.map((property) => <SelectItem key={property.id} value={property.id}>{property.name}</SelectItem>)}</SelectContent></Select></label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground"><span>{t("financial.period")}</span><Select value={period} onValueChange={setPeriod}><SelectTrigger aria-label={t("financial.period")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="current-month">{t("financial.period.currentMonth")}</SelectItem><SelectItem value="previous-month">{t("financial.period.previousMonth")}</SelectItem><SelectItem value="quarter">{t("financial.period.currentQuarter")}</SelectItem><SelectItem value="previous-quarter">{t("financial.period.previousQuarter")}</SelectItem><SelectItem value="year-to-date">{t("financial.period.yearToDate")}</SelectItem><SelectItem value="previous-year">{t("financial.period.previousYear")}</SelectItem><SelectItem value="trailing-12">{t("financial.period.trailing12")}</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground"><span>{t("financial.reportingBasis")}</span><Select value={basis} onValueChange={setBasis}><SelectTrigger aria-label={t("financial.reportingBasis")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="accrual">{t("financial.accrualBasis")}</SelectItem><SelectItem value="cash">{t("financial.cashBasis")}</SelectItem></SelectContent></Select></label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground"><span>{t("financial.informationType")}</span><Select value={view} onValueChange={setView}><SelectTrigger aria-label={t("financial.informationType")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="actual">{t("financial.actual")}</SelectItem><SelectItem value="projected">{t("financial.projected")}</SelectItem><SelectItem value="combined">{t("financial.combined")}</SelectItem></SelectContent></Select></label>
      </CardContent></Card>

      {loading ? <div className="flex min-h-72 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t("financial.loading")}</div> : error ? <Card className="border-red-200 bg-red-50/60"><CardContent className="flex items-center gap-3 text-red-700"><AlertTriangle className="h-5 w-5" /><span>{error}</span><Button size="sm" variant="outline" onClick={load}>{t("financial.retry")}</Button></CardContent></Card> : !totals ? <Card><CardContent className="py-12 text-center"><WalletCards className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">{t("financial.empty")}</p><p className="mt-1 text-sm text-muted-foreground">{t("financial.emptyHelp")}</p></CardContent></Card> : <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, Icon, tone]) => <Card key={label} className="gap-3 py-5"><CardContent className="px-5"><div className="flex items-start justify-between"><div><p className="text-sm text-muted-foreground" title={t(`${label}.help`)}>{t(label)}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{label === "financial.noiMargin" ? percent(totals.metrics.noiMargin) : money(value)}</p></div><span className={`rounded-lg p-2 ${tone === "positive" ? "bg-emerald-50 text-emerald-700" : tone === "negative" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}><Icon className="h-4 w-4" /></span></div><div className="mt-3 flex items-center justify-between text-xs text-muted-foreground"><span>{t(`financial.${view}`)}</span><Badge variant="outline">{t(`financial.${basis}`)}</Badge></div></CardContent></Card>)}</div>

        {data.cashPosition && <Card><CardHeader><CardTitle>{t("pages.comp.financial.FinancialOverview.propertyCashPosition")}</CardTitle><CardDescription>{t("pages.comp.financial.FinancialOverview.bankLedgerBalanceFromConfigured")}</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-3"><div><p className="text-sm text-muted-foreground">{t("pages.comp.financial.FinancialOverview.openingBalance")}</p><p className="text-xl font-semibold tabular-nums">{money(data.cashPosition.openingBalanceMinor)}</p></div><div><p className="text-sm text-muted-foreground">{t("pages.comp.financial.FinancialOverview.netBankMovement")}</p><p className="text-xl font-semibold tabular-nums">{money(data.cashPosition.movementMinor)}</p></div><div><div className="flex items-center gap-2"><p className="text-sm text-muted-foreground">{t("pages.comp.financial.FinancialOverview.endingBalance")}</p><Badge variant="outline">{data.cashPosition.reconciled ? t("pages.comp.financial.FinancialOverview.reconciled") : t("pages.comp.financial.FinancialOverview.needsReview")}</Badge></div><p className="text-xl font-semibold tabular-nums">{money(data.cashPosition.endingBalanceMinor)}</p></div></CardContent></Card>}

        <div className="grid gap-6 xl:grid-cols-[1.05fr_1.95fr]">
          <Card><CardHeader><CardTitle>{t("financial.waterfall")}</CardTitle><CardDescription>{t("financial.waterfallDescription")}</CardDescription></CardHeader><CardContent className="space-y-2">{[
            [t("financial.effectiveGrossIncome"), totals.effectiveGrossIncomeMinor, ""],
            [t("financial.operatingExpenses"), totals.operatingExpensesMinor, "−"],
            [t("financial.noi"), totals.noiMinor, "="],
            [t("financial.mortgageInterest"), totals.mortgageInterestMinor, "−"],
            [t("financial.mortgagePrincipal"), totals.mortgagePrincipalMinor, "−"],
            [t("financial.otherFinancing"), totals.otherFinancingMinor, "−"],
            [t("financial.capex"), totals.capitalExpendituresMinor, "−"],
            [t("financial.cashFlowBeforeTax"), totals.cashFlowBeforeTaxMinor, "="],
            [t("financial.tax"), totals.taxesMinor, "−"],
            [t("financial.cashFlowAfterTax"), totals.cashFlowAfterTaxMinor, "="],
          ].map(([label, value, symbol], index) => <div key={String(label)} className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${index === 2 || index === 7 || index === 9 ? "bg-blue-50 font-semibold text-blue-950" : "bg-muted/40"}`}><span><span className="mr-2 inline-block w-3 text-muted-foreground">{symbol}</span>{label}</span><span className="tabular-nums">{money(String(value))}</span></div>)}</CardContent></Card>
          <Card><CardHeader><CardTitle>{t("financial.trend")}</CardTitle><CardDescription>{t("financial.trendDescription")}</CardDescription></CardHeader><CardContent>{chartData.length ? <div className="h-80" role="img" aria-label={t("financial.trendAccessible")}><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" /><YAxis tickFormatter={(value) => Intl.NumberFormat(undefined, { notation: "compact" }).format(value)} /><Tooltip formatter={(value) => formatCurrency(Number(value))} /><Legend /><Line type="monotone" dataKey="revenue" name={t("financial.revenue")} stroke="#2563eb" strokeWidth={2} /><Line type="monotone" dataKey="expenses" name={t("financial.operatingExpenses")} stroke="#e11d48" strokeWidth={2} /><Line type="monotone" dataKey="noi" name={t("financial.noi")} stroke="#059669" strokeWidth={2} /><Line type="monotone" dataKey="cashFlow" name={t("financial.cashFlowBeforeTax")} stroke="#7c3aed" strokeWidth={2} /></LineChart></ResponsiveContainer></div> : <p className="py-20 text-center text-sm text-muted-foreground">{t("financial.noTrend")}</p>}</CardContent></Card>
        </div>

        <Card><CardHeader><CardTitle>{t("financial.statement")}</CardTitle><CardDescription>{t("financial.statementDescription")}</CardDescription></CardHeader><CardContent className="space-y-2"><details open className="rounded-lg border"><summary className="cursor-pointer px-4 py-3 font-medium">{t("financial.revenue")}</summary><div className="border-t px-4 py-2 text-sm">{[["financial.scheduledRent", totals.scheduledRentMinor], ["financial.otherIncome", totals.otherIncomeMinor], ["financial.vacancyLoss", totals.vacancyLossMinor], ["financial.concessions", totals.concessionsMinor], ["financial.badDebt", totals.badDebtMinor], ["financial.effectiveGrossIncome", totals.effectiveGrossIncomeMinor]].map(([label, value]) => <div key={String(label)} className="flex justify-between py-1.5"><span>{t(String(label))}</span><span className="tabular-nums">{money(String(value))}</span></div>)}</div></details><details open className="rounded-lg border"><summary className="cursor-pointer px-4 py-3 font-medium">{t("financial.operatingExpenses")}</summary><div className="flex justify-between border-t px-4 py-3 text-sm"><span>{t("financial.totalOperatingExpenses")}</span><span className="tabular-nums">{money(totals.operatingExpensesMinor)}</span></div></details><div className="flex justify-between rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white"><span>{t("financial.noi")}</span><span>{money(totals.noiMinor)}</span></div></CardContent></Card>

        {(data.propertyComparison?.length || 0) > 1 && <Card><CardHeader><CardTitle>{t("financial.propertyComparison")}</CardTitle><CardDescription>{t("financial.propertyComparisonDescription")}</CardDescription></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm"><thead className="border-b text-xs uppercase text-muted-foreground"><tr>{["Property", "Units", "Occupancy", "Effective income", "Operating expenses", "NOI", "NOI margin", "Debt service", "DSCR", "Capital expenditures", "Cash flow"].map((heading) => <th key={heading} className="px-3 py-3 font-medium">{heading}</th>)}</tr></thead><tbody>{data.propertyComparison!.map((property) => <tr key={property.id} className="border-b last:border-0 hover:bg-muted/40"><td className="px-3 py-3 font-medium"><button className="text-blue-600 hover:underline" onClick={() => setPropertyId(property.id)}>{property.name}</button></td><td className="px-3 py-3">{property.unitCount}</td><td className="px-3 py-3">{percent(property.occupancy)}</td><td className="px-3 py-3">{money(property.effectiveGrossIncomeMinor)}</td><td className="px-3 py-3">{money(property.operatingExpensesMinor)}</td><td className="px-3 py-3">{money(property.noiMinor)}</td><td className="px-3 py-3">{percent(property.noiMargin)}</td><td className="px-3 py-3">{money(property.debtServiceMinor)}</td><td className="px-3 py-3">{property.dscr == null ? t("financial.notApplicable") : property.dscr.toFixed(2)}</td><td className="px-3 py-3">{money(property.capitalExpendituresMinor)}</td><td className="px-3 py-3">{money(property.cashFlowBeforeTaxMinor)}</td></tr>)}</tbody></table></CardContent></Card>}

        {!!data.budgetComparison?.length && <Card><CardHeader><CardTitle>{t("financial.budgetActual")}</CardTitle><CardDescription>{t("financial.budgetActualDescription")}</CardDescription></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-3">{t("financial.category")}</th><th className="px-3 py-3">{t("financial.actual")}</th><th className="px-3 py-3">{t("financial.budget")}</th><th className="px-3 py-3">{t("financial.variance")}</th><th className="px-3 py-3">{t("financial.status")}</th></tr></thead><tbody>{data.budgetComparison.map((line) => <tr key={line.label} className="border-b last:border-0"><td className="px-3 py-3 font-medium">{line.label.replace(/_/g, " ")}</td><td className="px-3 py-3">{money(line.actualMinor)}</td><td className="px-3 py-3">{money(line.budgetMinor)}</td><td className="px-3 py-3">{money(line.amountMinor)}{line.percentage == null ? "" : ` (${line.percentage.toFixed(1)}%)`}</td><td className="px-3 py-3"><Badge variant="outline">{line.favourable == null ? t("financial.neutral") : line.favourable ? t("financial.favourable") : t("financial.unfavourable")}</Badge></td></tr>)}</tbody></table></CardContent></Card>}

        {!!data.warnings.length && <Card className="border-amber-200 bg-amber-50/40"><CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-700" />{t("financial.dataQuality")}</CardTitle><CardDescription>{t("financial.dataQualityDescription")}</CardDescription></CardHeader><CardContent className="space-y-2">{data.warnings.map((warning) => <div key={warning.code} className="flex items-start justify-between gap-4 rounded-lg bg-background px-3 py-2 text-sm"><span>{warning.message}</span><Badge variant="outline">{warning.count}</Badge></div>)}</CardContent></Card>}
        <p className="mx-auto max-w-4xl text-center text-xs leading-5 text-muted-foreground">{t("financial.disclaimer")}</p>
      </>}
    </div>
  );
}
