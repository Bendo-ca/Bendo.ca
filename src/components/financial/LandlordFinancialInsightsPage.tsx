"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, FileText, Landmark, Loader2, PiggyBank, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

type Insights = Record<string, any>;

export default function LandlordFinancialInsightsPage() {
  const { formatCurrency, formatDate } = useLocalizationContext();
  const [data, setData] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/financial-performance/landlord-insights", { cache: "no-store" })
      .then((response) => response.json().then((body) => ({ response, body })))
      .then(({ response, body }) => {
        if (!response.ok) throw new Error(body.error || "Unable to load insights");
        setData(body.data);
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Unable to load insights"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex min-h-80 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading landlord insights...</div>;
  if (!data) return null;

  const dashboard = data.ownerDashboard;
  const cards = [
    ["YTD income", dashboard.paidIncome, TrendingUp],
    ["Operating expenses", dashboard.operatingExpenses, AlertTriangle],
    ["NOI", dashboard.noi, PiggyBank],
    ["Mortgage debt", dashboard.mortgageDebt, Landmark],
  ] as const;

  const row = (label: string, value: string | number | null) => <div className="flex justify-between border-b py-2 text-sm"><span className="text-muted-foreground">{label}</span><span className="font-medium">{value ?? "n/a"}</span></div>;

  return <div className="space-y-6 p-4 sm:p-6 lg:p-8">
    <div><h1 className="text-2xl font-semibold">Landlord Financial Insights</h1><p className="mt-1 text-sm text-muted-foreground">A simplified Quebec-first command center for CAD portfolio decisions.</p></div>

    <div className="grid gap-4 md:grid-cols-4">{cards.map(([title, value, Icon]) => <Card key={title}><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Icon className="h-4 w-4 text-emerald-600" />{title}</CardTitle></CardHeader><CardContent className="text-2xl font-semibold">{formatCurrency(Number(value || 0))}</CardContent></Card>)}</div>

    <div className="grid gap-4 lg:grid-cols-3">
      <Card><CardHeader><CardTitle>Rent Roll Health</CardTitle><CardDescription>Occupancy, vacancy, renewals and rent upside.</CardDescription></CardHeader><CardContent>{row("Units", data.rentRollHealth.totalUnits)}{row("Occupied", data.rentRollHealth.occupiedUnits)}{row("Vacant", data.rentRollHealth.vacantUnits)}{row("Expiring 90 days", data.rentRollHealth.expiring90Days)}{row("Below market", data.rentRollHealth.belowMarketUnits)}</CardContent></Card>
      <Card><CardHeader><CardTitle>Budget vs Actual</CardTitle><CardDescription>{data.budgetActual.note}</CardDescription></CardHeader><CardContent>{row("Actual income", formatCurrency(data.budgetActual.actualIncome))}{row("Actual expenses", formatCurrency(data.budgetActual.actualExpenses))}{row("Actual NOI", formatCurrency(data.budgetActual.actualNoi))}</CardContent></Card>
      <Card><CardHeader><CardTitle>Debt Analysis</CardTitle><CardDescription>DSCR and maturity risk.</CardDescription></CardHeader><CardContent>{row("Annual debt service", formatCurrency(dashboard.annualDebtService))}{row("DSCR", dashboard.dscr == null ? "n/a" : dashboard.dscr.toFixed(2))}{row("Occupancy", dashboard.occupancy == null ? "n/a" : `${Math.round(dashboard.occupancy * 100)}%`)}</CardContent></Card>
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-blue-600" />Cash Flow Calendar</CardTitle></CardHeader><CardContent>{data.cashFlowCalendar.length ? data.cashFlowCalendar.map((item: any, index: number) => <div key={index} className="flex items-center justify-between border-b py-2 text-sm"><div><p className="font-medium">{item.type}</p><p className="text-muted-foreground">{item.propertyName} - {item.date ? formatDate(String(item.date)) : "No date"}</p></div><span>{formatCurrency(item.amount)}</span></div>) : <p className="text-sm text-muted-foreground">No upcoming cash events found.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Delinquency & Collections</CardTitle><CardDescription>{data.delinquency.count} open balances totaling {formatCurrency(data.delinquency.amount)}</CardDescription></CardHeader><CardContent>{data.delinquency.aging.map((item: any, index: number) => <div key={index} className="flex justify-between border-b py-2 text-sm"><span>{item.propertyName}<br /><span className="text-muted-foreground">{item.daysPastDue} days past due</span></span><span>{formatCurrency(item.amount)}</span></div>)}</CardContent></Card>
    </div>

    <div className="grid gap-4 lg:grid-cols-3">
      <Card><CardHeader><CardTitle>Expense Benchmarks</CardTitle><CardDescription>Cost by category and per unit.</CardDescription></CardHeader><CardContent>{data.expenseBenchmarks.slice(0, 8).map((item: any) => <div key={item.category} className="flex justify-between border-b py-2 text-sm"><span>{item.category}</span><span>{formatCurrency(item.amount)} {item.perUnit != null && <span className="text-muted-foreground">/ {formatCurrency(item.perUnit)} per unit</span>}</span></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>Quebec Tax Prep Package</CardTitle><CardDescription>Year-to-date summary for a Quebec accountant.</CardDescription></CardHeader><CardContent>{row("Income", formatCurrency(data.taxPrep.income))}{row("Expenses", formatCurrency(data.taxPrep.operatingExpenses))}{row("Capex", formatCurrency(data.taxPrep.capex))}<p className="pt-3 text-xs text-muted-foreground">{data.taxPrep.mortgageInterestNote}</p><p className="pt-2 text-xs text-muted-foreground">GST/QST applicability depends on property type, use, registrations, and supplies. Confirm with a Quebec-qualified accountant.</p></CardContent></Card>
      <Card><CardHeader><CardTitle>Capital Planning</CardTitle></CardHeader><CardContent>{data.capitalPlanning.slice(0, 8).map((item: any, index: number) => <div key={index} className="border-b py-2 text-sm"><div className="flex justify-between"><span className="font-medium">{item.name}</span><Badge variant="outline">{item.status}</Badge></div><p className="text-muted-foreground">{item.propertyName} - {formatCurrency(item.budget)}</p></div>)}</CardContent></Card>
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Lease Renewal Financial Impact</CardTitle></CardHeader><CardContent>{data.renewalImpact.map((item: any, index: number) => <div key={index} className="flex justify-between border-b py-2 text-sm"><span>{item.propertyName} {item.unit}<br /><span className="text-muted-foreground">Ends {formatDate(String(item.leaseEnd))}</span></span><span>{formatCurrency(item.monthlyUpside)}/mo upside</span></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>Property Scorecards</CardTitle></CardHeader><CardContent>{data.scorecards.map((item: any) => <div key={item.propertyId} className="flex justify-between border-b py-2 text-sm"><span>{item.propertyName}<br /><span className="text-muted-foreground">NOI {formatCurrency(item.noi)} - occupancy {Math.round(item.occupancy * 100)}%</span></span><Badge>{item.score}/100</Badge></div>)}</CardContent></Card>
    </div>

    <Card><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-emerald-600" />Maintenance Cost Analytics</CardTitle></CardHeader><CardContent>{data.maintenanceAnalytics.length ? data.maintenanceAnalytics.map((item: any) => <div key={item.category} className="flex justify-between border-b py-2 text-sm"><span>{item.category}</span><span>{formatCurrency(item.amount)}</span></div>) : <p className="text-sm text-muted-foreground">No maintenance-specific expenses found in the current YTD records.</p>}</CardContent></Card>
  </div>;
}
