"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Building2, CalendarDays, Landmark, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

type Kind = "mortgages" | "capital" | "budgets";
interface PropertyOption { _id: string; name: string }
interface Resource { _id: string; name: string; status: string; propertyId?: PropertyOption; [key: string]: unknown }

const config = {
  mortgages: { endpoint: "mortgages", title: "financial.mortgages.title", subtitle: "financial.mortgages.subtitle", empty: "financial.comingEmpty.mortgages", Icon: Landmark },
  capital: { endpoint: "capital-projects", title: "financial.capital.title", subtitle: "financial.capital.subtitle", empty: "financial.comingEmpty.capital", Icon: Building2 },
  budgets: { endpoint: "budgets", title: "financial.budgets.title", subtitle: "financial.budgets.subtitle", empty: "financial.comingEmpty.budgets", Icon: CalendarDays },
} as const;

export default function FinancialResourcePage({ kind }: { kind: Kind }) {
  const { t, formatCurrency, formatDate } = useLocalizationContext();
  const settings = config[kind];
  const [records, setRecords] = useState<Resource[]>([]);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [propertyId, setPropertyId] = useState("");
  const [name, setName] = useState("");
  const [secondary, setSecondary] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [resourceResponse, propertyResponse] = await Promise.all([
        fetch(`/api/financial-performance/${settings.endpoint}`, { cache: "no-store" }),
        fetch("/api/financial-performance/properties", { cache: "no-store" }),
      ]);
      const [resourceBody, propertyBody] = await Promise.all([resourceResponse.json(), propertyResponse.json()]);
      if (!resourceResponse.ok) throw new Error(resourceBody.error || "Unable to load records");
      setRecords(resourceBody.data || []);
      setProperties(propertyBody?.data || []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to load records");
    } finally {
      setLoading(false);
    }
  }, [settings.endpoint]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      let payload: Record<string, unknown>;
      if (kind === "mortgages") {
        payload = {
          propertyId, name, lenderName: secondary, originalPrincipal: Number(new FormData(event.currentTarget).get("amount")),
          currentPrincipal: Number(new FormData(event.currentTarget).get("amount")), annualRatePercent: Number(new FormData(event.currentTarget).get("rate")),
          interestType: "fixed", compoundingConvention: "semi_annual_not_in_advance", paymentFrequency: "monthly",
          regularPayment: Number(new FormData(event.currentTarget).get("payment")), amortizationMonths: 300, originalTermMonths: 60,
          startDate: new FormData(event.currentTarget).get("startDate"), firstPaymentDate: new FormData(event.currentTarget).get("firstPaymentDate"),
          termMaturityDate: new FormData(event.currentTarget).get("maturityDate"), currency: "CAD", status: "draft",
        };
      } else if (kind === "capital") {
        payload = { propertyId, name, vendorName: secondary || undefined, approvedBudget: Number(new FormData(event.currentTarget).get("amount") || 0), status: "draft" };
      } else {
        payload = { propertyId: propertyId || undefined, name, year: Number(new FormData(event.currentTarget).get("year")), currency: "CAD", lines: [] };
      }
      const response = await fetch(`/api/financial-performance/${settings.endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save record");
      toast.success(`${name} created`);
      setOpen(false);
      setName("");
      setSecondary("");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save record");
    } finally {
      setSaving(false);
    }
  }

  const amountFor = (record: Resource) => {
    if (kind === "mortgages") return Number(record.currentPrincipalMinor || 0) / 100;
    if (kind === "capital") return Number(record.approvedBudgetMinor || 0) / 100;
    const lines = (record.lines as Array<{ monthlyMinor: number[] }> | undefined) || [];
    return lines.reduce((sum, line) => sum + line.monthlyMinor.reduce((lineSum, value) => lineSum + value, 0), 0) / 100;
  };

  return <div className="space-y-6 p-4 sm:p-6 lg:p-8">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><h1 className="text-2xl font-semibold">{t(settings.title)}</h1><p className="mt-1 text-sm text-muted-foreground">{t(settings.subtitle)}</p></div><Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />{kind === "mortgages" ? t("financial.addMortgage") : kind === "capital" ? t("financial.addCapex") : "Create budget"}</Button></DialogTrigger><DialogContent className="sm:max-w-xl"><form onSubmit={createRecord}><DialogHeader><DialogTitle>{kind === "mortgages" ? t("financial.addMortgage") : kind === "capital" ? t("financial.addCapex") : "Create budget"}</DialogTitle><DialogDescription>{t(settings.subtitle)}</DialogDescription></DialogHeader><div className="grid gap-4 py-5 sm:grid-cols-2"><div className="space-y-2 sm:col-span-2"><Label htmlFor="resource-property">Property</Label><Select value={propertyId} onValueChange={setPropertyId} required><SelectTrigger id="resource-property"><SelectValue placeholder="Select property" /></SelectTrigger><SelectContent>{properties.map((property) => <SelectItem key={property._id} value={property._id}>{property.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="resource-name">Name</Label><Input id="resource-name" value={name} onChange={(event) => setName(event.target.value)} required /></div>{kind !== "budgets" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="resource-secondary">{kind === "mortgages" ? "Lender" : "Vendor or contractor"}</Label><Input id="resource-secondary" value={secondary} onChange={(event) => setSecondary(event.target.value)} required={kind === "mortgages"} /></div>}<div className="space-y-2"><Label htmlFor="resource-amount">{kind === "mortgages" ? "Original principal" : kind === "capital" ? "Approved budget" : "Budget year"}</Label><Input id="resource-amount" name={kind === "budgets" ? "year" : "amount"} type="number" min={kind === "budgets" ? 2000 : 0} step={kind === "budgets" ? 1 : "0.01"} defaultValue={kind === "budgets" ? new Date().getFullYear() : undefined} required /></div>{kind === "mortgages" && <><div className="space-y-2"><Label htmlFor="mortgage-rate">Interest rate (%)</Label><Input id="mortgage-rate" name="rate" type="number" min="0" max="100" step="0.001" required /></div><div className="space-y-2"><Label htmlFor="mortgage-payment">Regular payment</Label><Input id="mortgage-payment" name="payment" type="number" min="0.01" step="0.01" required /></div><div className="space-y-2"><Label htmlFor="mortgage-start">Loan start</Label><Input id="mortgage-start" name="startDate" type="date" required /></div><div className="space-y-2"><Label htmlFor="mortgage-first">First payment</Label><Input id="mortgage-first" name="firstPaymentDate" type="date" required /></div><div className="space-y-2"><Label htmlFor="mortgage-maturity">Term maturity</Label><Input id="mortgage-maturity" name="maturityDate" type="date" required /></div></>}</div>{kind === "capital" && <div className="mb-4 flex gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><p>Routine repairs generally remain operating expenses. Improvements or replacements with a longer-term benefit may need to be capitalized. Confirm the treatment with your accountant.</p></div>}<DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={saving || !propertyId || !name}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button></DialogFooter></form></DialogContent></Dialog></div>
    {loading ? <div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading…</div> : records.length === 0 ? <Card><CardContent className="py-16 text-center"><settings.Icon className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">{t(settings.empty)}</p></CardContent></Card> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{records.map((record) => <Card key={record._id} className="gap-4"><CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle>{record.name}</CardTitle><CardDescription className="mt-1">{record.propertyId?.name || "Portfolio"}</CardDescription></div><Badge variant="outline">{record.status.replace(/_/g, " ")}</Badge></div></CardHeader><CardContent><p className="text-2xl font-semibold tabular-nums">{formatCurrency(amountFor(record))}</p>{kind === "mortgages" && <div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><p className="text-muted-foreground">Interest rate</p><p className="font-medium">{Number(record.annualRateBasisPoints || 0) / 100}%</p></div><div><p className="text-muted-foreground">Maturity</p><p className="font-medium">{record.termMaturityDate ? formatDate(String(record.termMaturityDate)) : "—"}</p></div></div>}{kind === "capital" && <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-blue-600" style={{ width: `${Math.min(100, amountFor(record) ? (Number(record.paidMinor || 0) / 100 / amountFor(record)) * 100 : 0)}%` }} /></div>}</CardContent></Card>)}</div>}
  </div>;
}
