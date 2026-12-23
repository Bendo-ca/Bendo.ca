"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Category = { _id: string; name: string; classification: string };
type Line = { categoryId: Category | string; monthlyMinor: number[] };
type Budget = { _id: string; name: string; year: number; status: string; propertyId?: { _id: string; name: string }; lines: Line[] };
type PropertyOption = { _id: string; name: string };

export default function BudgetEditor() {
  const { t } = useLocalizationContext();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [newProperty, setNewProperty] = useState("");
  const selected = budgets.find((budget) => budget._id === selectedId);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [budgetResponse, categoryResponse, propertyResponse] = await Promise.all([fetch("/api/financial-performance/budgets", { cache: "no-store" }), fetch("/api/financial-performance/categories", { cache: "no-store" }), fetch("/api/financial-performance/properties", { cache: "no-store" })]);
      const [budgetBody, categoryBody, propertyBody] = await Promise.all([budgetResponse.json(), categoryResponse.json(), propertyResponse.json()]);
      if (!budgetResponse.ok || !categoryResponse.ok || !propertyResponse.ok) throw new Error(budgetBody.error || categoryBody.error || propertyBody.error || "Unable to load budgets");
      setBudgets(budgetBody.data || []);
      setCategories((categoryBody.data || []).filter((category: Category) => !["excluded", "uncategorized", "security_deposit_liability"].includes(category.classification)));
      setProperties(propertyBody.data || []);
      const first = budgetBody.data?.[0];
      setSelectedId(first?._id || "");
      setLines(first?.lines?.map((line: Line) => ({ ...line, monthlyMinor: [...line.monthlyMinor] })) || []);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to load budgets"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(load, 0); return () => window.clearTimeout(timer); }, [load]);

  function selectBudget(id: string) {
    const budget = budgets.find((item) => item._id === id);
    setSelectedId(id);
    setLines(budget?.lines.map((line) => ({ ...line, monthlyMinor: [...line.monthlyMinor] })) || []);
  }

  const annualTotal = useMemo(() => lines.reduce((sum, line) => sum + line.monthlyMinor.reduce((row, value) => row + value, 0), 0) / 100, [lines]);
  const categoryId = (line: Line) => typeof line.categoryId === "string" ? line.categoryId : line.categoryId._id;
  const categoryName = (line: Line) => typeof line.categoryId === "string" ? categories.find((item) => item._id === line.categoryId)?.name : line.categoryId.name;

  function updateMonth(row: number, month: number, amount: string) {
    setLines((current) => current.map((line, index) => index === row ? { ...line, monthlyMinor: line.monthlyMinor.map((value, monthIndex) => monthIndex === month ? Math.round(Math.max(0, Number(amount) || 0) * 100) : value) } : line));
  }

  async function save() {
    if (!selected || selected.status !== "draft") return;
    setSaving(true);
    try {
      const response = await fetch(`/api/financial-performance/budgets/${selected._id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: selected.name, lines: lines.map((line) => ({ categoryId: categoryId(line), monthly: line.monthlyMinor.map((amount) => amount / 100) })) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save budget");
      toast.success(t("pages.comp.financial.BudgetEditor.budgetSaved")); await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to save budget"); }
    finally { setSaving(false); }
  }

  async function approve() {
    if (!selected) return;
    const response = await fetch(`/api/financial-performance/budgets/${selected._id}/approve`, { method: "POST" });
    const body = await response.json();
    if (!response.ok) return toast.error(body.error || "Unable to approve budget");
    toast.success(t("pages.comp.financial.BudgetEditor.budgetApproved")); await load();
  }

  async function createBudget() {
    if (!newName || !newProperty) return;
    setSaving(true);
    try {
      const response = await fetch("/api/financial-performance/budgets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ propertyId: newProperty, name: newName, year: new Date().getFullYear(), currency: "CAD", lines: [] }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to create budget");
      setNewName(""); setSelectedId(body.data._id); toast.success(t("pages.comp.financial.BudgetEditor.budgetCreated")); await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to create budget"); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="flex min-h-64 items-center justify-center"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t("pages.comp.financial.BudgetEditor.loadingBudgets")}</div>;
  return <div className="space-y-6 p-4 sm:p-6 lg:p-8">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="text-2xl font-semibold">{t("nav.accounting.budgets")}</h1><p className="text-sm text-muted-foreground">{t("pages.comp.financial.BudgetEditor.enterMonthlyTargetsAndCompare")}</p></div><Select value={selectedId} onValueChange={selectBudget}><SelectTrigger className="w-full sm:w-72"><SelectValue placeholder={t("pages.comp.financial.BudgetEditor.selectABudget")} /></SelectTrigger><SelectContent>{budgets.map((budget) => <SelectItem key={budget._id} value={budget._id}>{budget.name} · {budget.year} · {budget.status}</SelectItem>)}</SelectContent></Select></div>
    <Card><CardContent className="flex flex-col gap-3 pt-6 sm:flex-row"><Input placeholder={t("pages.comp.financial.BudgetEditor.newBudgetName")} value={newName} onChange={(event) => setNewName(event.target.value)} /><Select value={newProperty} onValueChange={setNewProperty}><SelectTrigger><SelectValue placeholder={t("admin.userDetail.properties.property")} /></SelectTrigger><SelectContent>{properties.map((property) => <SelectItem key={property._id} value={property._id}>{property.name}</SelectItem>)}</SelectContent></Select><Button disabled={!newName || !newProperty || saving} onClick={createBudget}><Plus className="mr-2 h-4 w-4" />{t("pages.comp.financial.BudgetEditor.createBudget")}</Button></CardContent></Card>
    {!selected ? <Card><CardContent className="py-16 text-center text-muted-foreground">{t("pages.comp.financial.BudgetEditor.createABudgetFromThe")}</CardContent></Card> : <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>{selected.name} <span className="text-sm font-normal text-muted-foreground">{selected.propertyId?.name || t("pages.comp.financial.BudgetEditor.portfolio")}</span></CardTitle><div className="flex gap-2"><Button variant="outline" disabled={selected.status !== "draft"} onClick={() => { const unused = categories.find((category) => !lines.some((line) => categoryId(line) === category._id)); if (unused) setLines((current) => [...current, { categoryId: unused._id, monthlyMinor: Array(12).fill(0) }]); }}><Plus className="mr-2 h-4 w-4" />{t("pages.comp.financial.BudgetEditor.addLine")}</Button><Button variant="outline" disabled={selected.status !== "draft"} onClick={approve}><ShieldCheck className="mr-2 h-4 w-4" />{t("tenants.applications.actions.approve")}</Button><Button disabled={selected.status !== "draft" || saving} onClick={save}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{t("common.save")}</Button></div></div></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-sm"><thead><tr className="border-b text-left"><th className="sticky left-0 bg-background p-2">{t("expenses.table.category")}</th>{months.map((month) => <th key={month} className="p-2 text-right">{month}</th>)}<th className="p-2 text-right">{t("pages.comp.financial.BudgetEditor.annual")}</th><th><span className="sr-only">{t("admin.roles.userAssignment.table.actions")}</span></th></tr></thead><tbody>{lines.map((line, row) => <tr key={`${categoryId(line)}-${row}`} className="border-b"><td className="sticky left-0 min-w-52 bg-background p-2">{categoryName(line)}</td>{line.monthlyMinor.map((amount, month) => <td key={month} className="p-1"><Input className="h-8 w-24 text-right tabular-nums" type="number" min="0" step="0.01" value={amount / 100} disabled={selected.status !== "draft"} onChange={(event) => updateMonth(row, month, event.target.value)} aria-label={`${categoryName(line)} ${months[month]}`} /></td>)}<td className="p-2 text-right font-medium tabular-nums">${(line.monthlyMinor.reduce((sum, value) => sum + value, 0) / 100).toLocaleString()}</td><td><Button variant="ghost" size="icon" disabled={selected.status !== "draft"} onClick={() => setLines((current) => current.filter((_, index) => index !== row))} aria-label={t("pages.comp.financial.BudgetEditor.remove", { categoryName: categoryName(line) })}><Trash2 className="h-4 w-4" /></Button></td></tr>)}</tbody><tfoot><tr><th className="p-2 text-left">{t("pages.comp.financial.BudgetEditor.annualTotal")}</th><td colSpan={12} /><th className="p-2 text-right tabular-nums">${annualTotal.toLocaleString()}</th><td /></tr></tfoot></table></div></CardContent></Card>}
  </div>;
}
