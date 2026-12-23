"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

const reports = [
  ["property-operating-statement", "Property Operating Statement"],
  ["noi", "Net Operating Income Report"],
  ["cash-flow", "Property Cash Flow Statement"],
  ["income-collection", "Income and Collection Report"],
  ["expenses", "Expense Report"],
  ["mortgage-debt-service", "Mortgage and Debt Service Report"],
  ["capital-expenditures", "Capital Expenditure Report"],
  ["budget-actual", "Budget versus Actual Report"],
  ["portfolio-performance", "Portfolio Performance Report"],
  ["property-comparison", "Property Comparison Report"],
  ["transaction-detail", "Transaction Detail Report"],
] as const;

interface ReportResult {
  title: string;
  disclaimer: string;
  data: {
    context: { startDate: string; endDate: string; basis: string };
    totals: Record<string, string | Record<string, number | null>>;
  };
}

export default function FinancialReportsPage() {
  const { t } = useLocalizationContext();
  const { formatCurrency } = useLocalizationContext();
  const [report, setReport] = useState("property-operating-statement");
  const [basis, setBasis] = useState("accrual");
  const [view, setView] = useState("actual");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReportResult | null>(null);
  const year = new Date().getFullYear();
  const query = new URLSearchParams({
    report,
    basis,
    view,
    startDate: new Date(year, 0, 1).toISOString(),
    endDate: new Date().toISOString(),
  });

  async function generate() {
    setLoading(true);
    try {
      const response = await fetch(`/api/financial-performance/reports?${query}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to generate report");
      setResult(body.data);
    } finally {
      setLoading(false);
    }
  }

  const money = (key: string) => formatCurrency(Number(result?.data.totals?.[key] || 0));
  return <div className="space-y-6 p-4 sm:p-6 lg:p-8"><div><h1 className="text-2xl font-semibold">{t("pages.comp.financial.FinancialReportsPage.financialReports")}</h1><p className="mt-1 text-sm text-muted-foreground">{t("pages.comp.financial.FinancialReportsPage.generatePropertyAndPortfolioManagement")}</p></div><Card className="print:hidden"><CardContent className="grid gap-4 pt-1 sm:grid-cols-3"><label className="space-y-2 text-sm font-medium">{t("pages.comp.financial.FinancialReportsPage.report")}<Select value={report} onValueChange={setReport}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{reports.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></label><label className="space-y-2 text-sm font-medium">{t("financial.reportingBasis")}<Select value={basis} onValueChange={setBasis}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="accrual">{t("financial.accrual")}</SelectItem><SelectItem value="cash">{t("financial.cash")}</SelectItem></SelectContent></Select></label><label className="space-y-2 text-sm font-medium">{t("financial.informationType")}<Select value={view} onValueChange={setView}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="actual">{t("financial.actual")}</SelectItem><SelectItem value="projected">{t("financial.projected")}</SelectItem><SelectItem value="combined">{t("financial.combined")}</SelectItem></SelectContent></Select></label><div className="flex flex-wrap gap-2 sm:col-span-3"><Button onClick={generate} disabled={loading}>{loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("pages.comp.financial.FinancialReportsPage.generateReport")}</Button><Button variant="outline" onClick={() => window.print()} disabled={!result}><Printer className="mr-2 h-4 w-4" />{t("leases.invoices.actions.print")}</Button><Button variant="outline" asChild><a href={`/api/financial-performance/export?${query}`}><FileSpreadsheet className="mr-2 h-4 w-4" />{t("pages.comp.financial.FinancialReportsPage.accountantCsv")}</a></Button></div></CardContent></Card>{result && <Card className="print:shadow-none"><CardHeader><CardTitle>{result.title}</CardTitle><CardDescription>{new Date(result.data.context.startDate).toLocaleDateString()} – {new Date(result.data.context.endDate).toLocaleDateString()} · {result.data.context.basis}</CardDescription></CardHeader><CardContent className="space-y-5"><div className="divide-y rounded-lg border">{[["Effective gross income", "effectiveGrossIncomeMinor"], ["Operating expenses", "operatingExpensesMinor"], ["Net Operating Income", "noiMinor"], ["Mortgage interest", "mortgageInterestMinor"], ["Mortgage principal", "mortgagePrincipalMinor"], ["Capital expenditures", "capitalExpendituresMinor"], ["Cash flow before tax", "cashFlowBeforeTaxMinor"], ["Cash flow after tax", "cashFlowAfterTaxMinor"], ["Owner contributions", "ownerContributionsMinor"], ["Owner distributions", "ownerDistributionsMinor"]].map(([label, key]) => <div key={key} className={`flex justify-between px-4 py-3 text-sm ${key === "noiMinor" || key === "cashFlowBeforeTaxMinor" ? "bg-blue-50 font-semibold" : ""}`}><span>{label}</span><span className="tabular-nums">{money(key)}</span></div>)}</div><p className="text-xs leading-5 text-muted-foreground">{result.disclaimer}</p></CardContent></Card>} {!result && <Card><CardContent className="py-16 text-center text-sm text-muted-foreground"><Download className="mx-auto mb-3 h-10 w-10" />{t("pages.comp.financial.FinancialReportsPage.chooseAReportAndGenerate")}</CardContent></Card>}</div>;
}
