"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Download, FileSpreadsheet, FileText, Loader2, Save, Send, X } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

type PropertyOption = { _id: string; name: string };
type Horizon = { horizon: number; estimatedValueToday: number | null; grossTerminalValue: number | null; netSaleProceeds: number | null; terminalNoiCapitalizable: boolean };
type Projection = { year: number; noi: number; cashFlow: number; effectiveGrossIncome: number; operatingExpenses: number };
type UnitForecast = { unitId: string; unitLabel: string; renewalProbability: number; downtimeMonths: number; renewalMonthlyRent: number; replacementMonthlyRent: number; turnoverCost: number; leaseAmounts: Array<{ startDate: string; endDate: string; monthlyRent: number }> };
type Preview = {
  warnings: string[];
  missing: Record<string, boolean>;
  review: { annualIncome: number; operatingExpenses: number; noi: number; sourcePeriod: string; notes: string[] };
  input: {
    propertyId: string;
    currentAnnualRent: number;
    currentOtherIncome: number;
    currentOperatingExpenses: number;
    currentVacancyCreditLoss: number;
    unitForecasts?: UnitForecast[];
    assumptions: { base: { rentGrowthRate: number; otherIncomeGrowthRate: number; vacancyCreditLossRate: number; expenseGrowthRate: number; discountRate: number; exitCapRate: number; sellingCostRate: number; fixedSellingCosts: number; capitalExpenditures: number[] } };
  };
  results: { scenarios: Record<"conservative" | "base" | "optimistic", { currentNoi: number; projections: Projection[]; horizons: Horizon[] }>; sensitivity: Array<{ discountRate: number; exitCapRate: number; value: number | null }> };
};
type ChatMessage = { role: "user" | "assistant"; content: string; cards?: Array<{ title: string; value: string; detail?: string }> };
type Proposal = { changes: Record<string, number>; proposalDigest: string; rows: Array<{ label: string; before: string; after: string }> };

const percent = (value: number) => (value * 100).toFixed(2);
const number = (value: number) => Number(value.toFixed(2));

export default function PropertyValuationPage() {
  const { t } = useLocalizationContext();
  const { formatCurrency } = useLocalizationContext();
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runId, setRunId] = useState("");
  const [form, setForm] = useState<Record<string, number>>({});
  const [unitForecasts, setUnitForecasts] = useState<UnitForecast[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [trainingAllowed, setTrainingAllowed] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);

  useEffect(() => {
    setConversationId(`conv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
  }, [propertyId]);

  useEffect(() => {
    fetch("/api/financial-performance/properties", { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => setProperties(body.data || []))
      .catch(() => toast.error(t("pages.comp.financial.PropertyValuationPage.unableToLoadProperties")));
  }, []);

  const loadPreview = useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    setRunId("");
    try {
      const response = await fetch(`/api/financial-performance/property-valuation?propertyId=${id}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to calculate valuation");
      const next = body.data as Preview;
      setPreview(next);
      setUnitForecasts(next.input.unitForecasts || []);
      setForm({
        currentAnnualRent: number(next.input.currentAnnualRent),
        currentOtherIncome: number(next.input.currentOtherIncome),
        currentOperatingExpenses: number(next.input.currentOperatingExpenses),
        currentVacancyCreditLoss: number(next.input.currentVacancyCreditLoss),
        rentGrowthRatePercent: Number(percent(next.input.assumptions.base.rentGrowthRate)),
        otherIncomeGrowthRatePercent: Number(percent(next.input.assumptions.base.otherIncomeGrowthRate)),
        vacancyCreditLossRatePercent: Number(percent(next.input.assumptions.base.vacancyCreditLossRate)),
        expenseGrowthRatePercent: Number(percent(next.input.assumptions.base.expenseGrowthRate)),
        discountRatePercent: Number(percent(next.input.assumptions.base.discountRate)),
        exitCapRatePercent: Number(percent(next.input.assumptions.base.exitCapRate)),
        sellingCostRatePercent: Number(percent(next.input.assumptions.base.sellingCostRate)),
        fixedSellingCosts: next.input.assumptions.base.fixedSellingCosts,
        ...Object.fromEntries(next.input.assumptions.base.capitalExpenditures.map((value, index) => [`capex${index}`, value])),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to calculate valuation");
    } finally {
      setLoading(false);
    }
  }, []);

  const baseScenario = preview?.results.scenarios.base;
  const chartData = useMemo(
    () => baseScenario?.projections.slice(0, 10).map((row) => ({ year: `Y${row.year}`, noi: Math.round(row.noi), cashFlow: Math.round(row.cashFlow) })) || [],
    [baseScenario],
  );

  async function saveRun() {
    if (!propertyId) return;
    setSaving(true);
    try {
      const capitalExpenditures = Array.from({ length: 11 }, (_, index) => form[`capex${index}`] || 0);
      const response = await fetch("/api/financial-performance/property-valuation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          propertyId,
          ...form,
          capitalExpenditures,
          unitForecasts: unitForecasts.map((unit) => ({
            unitId: unit.unitId,
            renewalProbabilityPercent: unit.renewalProbability * 100,
            downtimeMonths: unit.downtimeMonths,
            renewalMonthlyRent: unit.renewalMonthlyRent,
            replacementMonthlyRent: unit.replacementMonthlyRent,
            turnoverCost: unit.turnoverCost,
          })),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save valuation");
      setRunId(body.data._id);
      setPreview({ ...(body.data.snapshot as Preview), results: body.data.results });
      setUnitForecasts((body.data.snapshot as Preview).input.unitForecasts || []);
      toast.success(t("pages.comp.financial.PropertyValuationPage.valuationRunSaved"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save valuation");
    } finally {
      setSaving(false);
    }
  }

  const field = (key: string, label: string, suffix = "") => (
    <div className="space-y-2">
      <Label htmlFor={key}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input id={key} type="number" step="0.01" min={key.includes("Rate") ? undefined : 0} value={form[key] ?? 0} onChange={(event) => setForm((current) => ({ ...current, [key]: Number(event.target.value) }))} />
        {suffix && <span className="w-8 text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
  const updateUnit = (unitId: string, key: keyof UnitForecast, value: number) =>
    setUnitForecasts((current) =>
      current.map((unit) => (unit.unitId === unitId ? { ...unit, [key]: value } : unit)),
    );

  async function askAssistant(question = assistantQuestion) {
    const trimmed = question.trim();
    if (!propertyId || !trimmed) return;
    const nextChat = [...chat, { role: "user" as const, content: trimmed }];
    setChat(nextChat);
    setAssistantQuestion("");
    setAssistantLoading(true);
    try {
      const response = await fetch("/api/financial-performance/property-valuation/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          propertyId,
          question: trimmed,
          history: chat.slice(-6).map(({ role, content }) => ({ role, content })),
          conversationId,
          turnIndex: nextChat.filter((message) => message.role === "user").length - 1,
          trainingAllowed,
          locale: "en",
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Assistant is unavailable");
      const data = body.data || {};
      const cards = Array.isArray(data.toolResults)
        ? data.toolResults
            .filter((tool: any) => tool?.name === "run_scenario" || tool?.name === "propose_model_changes")
            .slice(0, 1)
            .flatMap((tool: any) => {
              const baseline = tool.result?.baseline?.horizons?.find((item: any) => item.horizon === 5);
              const scenario = tool.result?.scenario?.horizons?.find((item: any) => item.horizon === 5);
              if (!baseline || !scenario) return [];
              const delta = Number(scenario.estimatedValueToday || 0) - Number(baseline.estimatedValueToday || 0);
              return [
                { title: t("pages.comp.financial.PropertyValuationPage.baseline5YearValue"), value: baseline.estimatedValueToday == null ? "n/a" : formatCurrency(baseline.estimatedValueToday), detail: "Recorded data plus current assumptions" },
                { title: t("pages.comp.financial.PropertyValuationPage.scenario5YearValue"), value: scenario.estimatedValueToday == null ? "n/a" : formatCurrency(scenario.estimatedValueToday), detail: `Change: ${formatCurrency(delta)}` },
              ];
            })
        : [];
      const proposalTool = Array.isArray(data.toolResults)
        ? data.toolResults.find((tool: any) => tool?.result?.changes)
        : null;
      if (proposalTool?.result?.changes) {
        const changes = proposalTool.result.changes as Record<string, number>;
        const rows = Object.entries(changes).map(([key, value]) => {
          const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
          const current =
            key === "operatingExpensesChangePercent"
              ? form.currentOperatingExpenses
              : key === "currentAnnualRentChangePercent"
                ? form.currentAnnualRent
                : key.endsWith("Rate")
                  ? form[`${key}Percent`] ?? form[key]
                  : form[key];
          const next =
            key === "operatingExpensesChangePercent"
              ? form.currentOperatingExpenses * (1 + value)
              : key === "currentAnnualRentChangePercent"
                ? form.currentAnnualRent * (1 + value)
                : key.endsWith("Rate")
                  ? value * 100
                  : value;
          return {
            label,
            before: key.endsWith("Rate") ? `${Number(current || 0).toFixed(2)}%` : formatCurrency(Number(current || 0)),
            after: key.endsWith("Rate") ? `${Number(next || 0).toFixed(2)}%` : formatCurrency(Number(next || 0)),
          };
        });
        setProposal({ changes, proposalDigest: String(proposalTool.result.proposalDigest || ""), rows });
      }
      setChat((current) => [...current, { role: "assistant", content: String(data.answer || ""), cards }]);
    } catch (error) {
      setChat((current) => [
        ...current,
        { role: "assistant", content: error instanceof Error ? error.message : "Assistant is unavailable." },
      ]);
    } finally {
      setAssistantLoading(false);
    }
  }

  async function applyProposal() {
    if (!proposal) return;
    try {
      const response = await fetch("/api/financial-performance/property-valuation/assistant/proposal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          propertyId,
          changes: proposal.changes,
          proposalDigest: proposal.proposalDigest,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to apply proposal");
      const patch = body.data?.patch || {};
      setForm((current) => ({ ...current, ...patch }));
      toast.success(t("pages.comp.financial.PropertyValuationPage.assistantProposalAppliedToThe"));
      setProposal(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to apply proposal");
      }
  }

  return <div className="space-y-6 p-4 sm:p-6 lg:p-8">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold">{t("nav.accounting.propertyValuation")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("pages.comp.financial.PropertyValuationPage.quebecCanadaDcfInvestmentValue")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!propertyId} onClick={() => setAssistantOpen(true)}><Bot className="mr-2 h-4 w-4" />{t("pages.comp.financial.PropertyValuationPage.askAboutThisModel")}</Button>
        <Button onClick={saveRun} disabled={!preview || saving}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{t("pages.comp.financial.PropertyValuationPage.saveRun")}</Button>
        <Button variant="outline" disabled={!runId} asChild><a href={runId ? `/api/financial-performance/property-valuation/runs/${runId}/export?format=pdf` : "#"}><FileText className="mr-2 h-4 w-4" />PDF</a></Button>
        <Button variant="outline" disabled={!runId} asChild><a href={runId ? `/api/financial-performance/property-valuation/runs/${runId}/export?format=xlsx` : "#"}><FileSpreadsheet className="mr-2 h-4 w-4" />{t("pages.comp.financial.PropertyValuationPage.excel")}</a></Button>
      </div>
    </div>

    <Sheet open={assistantOpen} onOpenChange={setAssistantOpen}>
      <SheetContent side="right" className="flex w-full flex-col p-0 sm:max-w-xl">
        <SheetHeader className="border-b p-4 text-left">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle>{t("pages.comp.financial.PropertyValuationPage.askAboutThisModel")}</SheetTitle>
              <SheetDescription>
                {preview?.input.propertyId ? `${properties.find((item) => item._id === propertyId)?.name || "Selected property"} · Financial model assistant · 3/5/7/10-year forecast` : t("pages.comp.financial.PropertyValuationPage.selectAPropertyFirst")}
              </SheetDescription>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setAssistantOpen(false)} aria-label={t("pages.comp.financial.PropertyValuationPage.closeAssistant")}><X className="h-4 w-4" /></Button>
          </div>
        </SheetHeader>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <Alert>
            <Bot className="h-4 w-4" />
            <AlertTitle>{t("pages.comp.financial.PropertyValuationPage.financialAnswersUseBendoCalculations")}</AlertTitle>
            <AlertDescription>{t("pages.comp.financial.PropertyValuationPage.recordedDataAndEstimatedAssumptions")}</AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-2">
            {["Explain my valuation", "Increase expenses by 10%", "Compare 5 and 10 years", "What is excluded from NOI?"].map((example) => (
            <Button key={example} type="button" variant="outline" size="sm" disabled={assistantLoading || !propertyId} onClick={() => askAssistant(example)}>
                {example}
              </Button>
            ))}
          </div>
          <label className="flex items-start gap-2 rounded-md border p-3 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={trainingAllowed}
              onChange={(event) => setTrainingAllowed(event.target.checked)}
            />
            <span>
              {t("pages.comp.financial.PropertyValuationPage.allowThisConversationToBe")}
            </span>
          </label>
          {chat.length === 0 && <p className="text-sm text-muted-foreground">{t("pages.comp.financial.PropertyValuationPage.askAPlainLanguageQuestion")}</p>}
          {chat.map((message, index) => (
            <div key={index} className={`rounded-lg border p-3 ${message.role === "user" ? "ml-8 bg-muted" : "mr-8 bg-background"}`}>
              <div className="mb-1 text-xs font-medium uppercase text-muted-foreground">{message.role === "user" ? t("pages.comp.messaging.solvio.MessagesClient.you") : t("pages.comp.financial.PropertyValuationPage.bendoAssistant")}</div>
              <p className="whitespace-pre-wrap text-sm">{message.content}</p>
              {!!message.cards?.length && <div className="mt-3 grid gap-2 sm:grid-cols-2">{message.cards.map((card) => <div key={card.title} className="rounded-md border p-3"><div className="text-xs text-muted-foreground">{card.title}</div><div className="text-lg font-semibold">{card.value}</div>{card.detail && <div className="text-xs text-muted-foreground">{card.detail}</div>}</div>)}</div>}
            </div>
          ))}
          {proposal && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="mb-2 text-sm font-medium">{t("pages.comp.financial.PropertyValuationPage.proposedAssumptionChanges")}</div>
              <div className="space-y-1 text-sm">
                {proposal.rows.map((row) => (
                  <div key={row.label} className="flex justify-between gap-3">
                    <span>{row.label}</span>
                    <span className="text-muted-foreground">{row.before} {"->"} {row.after}</span>
                  </div>
                ))}
              </div>
              <Button className="mt-3" size="sm" onClick={applyProposal}>{t("pages.comp.financial.PropertyValuationPage.applyChangesToForm")}</Button>
            </div>
          )}
          {assistantLoading && <div className="flex items-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t("pages.comp.financial.PropertyValuationPage.thinkingWithTheValuationEngine")}</div>}
        </div>
        <div className="border-t p-4">
          <div className="mb-2 flex justify-between">
            <Button variant="ghost" size="sm" onClick={() => setChat([])}>{t("pages.comp.financial.PropertyValuationPage.clearConversation")}</Button>
          </div>
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void askAssistant(); }}>
            <Textarea
              value={assistantQuestion}
              onChange={(event) => setAssistantQuestion(event.target.value)}
              placeholder={t("pages.comp.financial.PropertyValuationPage.askAboutNoiValueHorizons")}
              className="min-h-12"
              maxLength={1200}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  void askAssistant();
                }
              }}
            />
            <Button type="submit" size="icon" disabled={assistantLoading || !assistantQuestion.trim() || !propertyId} aria-label={t("pages.comp.financial.PropertyValuationPage.sendQuestion")}><Send className="h-4 w-4" /></Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>

    <Card>
      <CardHeader><CardTitle>{t("tickets.form.selectProperty")}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.reviewBendoRecordsConfirmAssumptions")}</CardDescription></CardHeader>
      <CardContent><Select value={propertyId} onValueChange={(value) => { setPropertyId(value); void loadPreview(value); }}><SelectTrigger><SelectValue placeholder={t("pages.comp.financial.PropertyValuationPage.chooseALandlordProperty")} /></SelectTrigger><SelectContent>{properties.map((property) => <SelectItem key={property._id} value={property._id}>{property.name}</SelectItem>)}</SelectContent></Select></CardContent>
    </Card>

    {loading && <div className="flex min-h-40 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t("pages.comp.financial.PropertyValuationPage.calculatingValuation")}</div>}

    {preview && !loading && <>
      <Alert><Download className="h-4 w-4" /><AlertTitle>{t("pages.comp.financial.PropertyValuationPage.estimatedInvestmentValueBasedOn")}</AlertTitle><AlertDescription>{t("pages.comp.financial.PropertyValuationPage.annualEndOfYearCash")}</AlertDescription></Alert>
      {preview.warnings.length > 0 && <Alert variant="destructive"><AlertTitle>{t("pages.comp.financial.PropertyValuationPage.missingOrEstimatedData")}</AlertTitle><AlertDescription>{preview.warnings.join(" ")}</AlertDescription></Alert>}
      {preview.missing.leaseExpenseReimbursementRules && <Alert><AlertTitle>{t("pages.comp.financial.PropertyValuationPage.expenseReimbursementsNeedRecordedLease")}</AlertTitle><AlertDescription>{t("pages.comp.financial.PropertyValuationPage.commercialGrossNetReimbursementsAre")}</AlertDescription></Alert>}

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-sm">{t("auth.signup.field.income")}</CardTitle></CardHeader><CardContent className="text-2xl font-semibold">{formatCurrency(preview.review.annualIncome)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">{t("financial.operatingExpenses")}</CardTitle></CardHeader><CardContent className="text-2xl font-semibold">{formatCurrency(preview.review.operatingExpenses)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">{t("pages.comp.financial.PropertyValuationPage.currentNoi")}</CardTitle></CardHeader><CardContent className="text-2xl font-semibold text-emerald-700">{formatCurrency(preview.review.noi)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">{t("pages.comp.financial.PropertyValuationPage.sourcePeriod")}</CardTitle></CardHeader><CardContent className="text-sm">{preview.review.sourcePeriod}</CardContent></Card>
      </div>

      <Tabs defaultValue="results">
        <div className="overflow-x-auto pb-1"><TabsList><TabsTrigger value="results">{t("pages.comp.financial.PropertyValuationPage.results")}</TabsTrigger><TabsTrigger value="rentroll">{t("pages.comp.financial.PropertyValuationPage.rentRoll")}</TabsTrigger><TabsTrigger value="leasing">{t("pages.comp.financial.PropertyValuationPage.marketLeasing")}</TabsTrigger><TabsTrigger value="recoveries">{t("pages.comp.financial.PropertyValuationPage.recoveries")}</TabsTrigger><TabsTrigger value="sensitivity">{t("pages.comp.financial.PropertyValuationPage.sensitivity")}</TabsTrigger><TabsTrigger value="assumptions">{t("pages.comp.financial.PropertyValuationPage.assumptions")}</TabsTrigger><TabsTrigger value="breakdown">{t("pages.comp.financial.PropertyValuationPage.annualBreakdown")}</TabsTrigger></TabsList></div>
        <TabsContent value="results" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-4">{baseScenario?.horizons.map((horizon) => <Card key={horizon.horizon}><CardHeader><CardTitle>{t("pages.comp.financial.PropertyValuationPage.yearHold", { horizon: horizon.horizon })}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.estimatedValueToday")}</CardDescription></CardHeader><CardContent className="space-y-3"><p className="text-2xl font-semibold">{horizon.estimatedValueToday == null ? t("pages.comp.financial.PropertyValuationPage.notCapitalizable") : formatCurrency(horizon.estimatedValueToday)}</p><div className="space-y-1 text-sm text-muted-foreground"><p>{t("pages.comp.financial.PropertyValuationPage.grossSale")}{" "} {horizon.grossTerminalValue == null ? "n/a" : formatCurrency(horizon.grossTerminalValue)}</p><p>{t("pages.comp.financial.PropertyValuationPage.netSale")}{" "} {horizon.netSaleProceeds == null ? "n/a" : formatCurrency(horizon.netSaleProceeds)}</p></div>{!horizon.terminalNoiCapitalizable && <Badge variant="destructive">{t("pages.comp.financial.PropertyValuationPage.nonpositiveTerminalNoi")}</Badge>}</CardContent></Card>)}</div>
          <div className="grid gap-4 lg:grid-cols-3">{(["conservative", "base", "optimistic"] as const).map((scenario) => <Card key={scenario}><CardHeader><CardTitle className="capitalize">{scenario}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.visibleScenarioAssumptionsNotConfidence")}</CardDescription></CardHeader><CardContent>{preview.results.scenarios[scenario].horizons.map((horizon) => <div key={horizon.horizon} className="flex justify-between border-b py-2 text-sm"><span>{t("pages.comp.financial.PropertyValuationPage.years", { horizon: horizon.horizon })}</span><span className="font-medium">{horizon.estimatedValueToday == null ? "n/a" : formatCurrency(horizon.estimatedValueToday)}</span></div>)}</CardContent></Card>)}</div>
          <Card><CardHeader><CardTitle>{t("pages.comp.financial.PropertyValuationPage.noiAndCashFlowProjection")}</CardTitle></CardHeader><CardContent><div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><XAxis dataKey="year" /><YAxis tickFormatter={(value) => Intl.NumberFormat(undefined, { notation: "compact" }).format(Number(value))} /><Tooltip formatter={(value) => formatCurrency(Number(value))} /><Line dataKey="noi" stroke="#059669" strokeWidth={2} /><Line dataKey="cashFlow" stroke="#2563eb" strokeWidth={2} /></LineChart></ResponsiveContainer></div></CardContent></Card>
        </TabsContent>
        <TabsContent value="rentroll"><Card><CardContent className="overflow-x-auto pt-6"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b text-left"><th className="py-2">{t("admin.userDetail.properties.unit")}</th><th>{t("pages.comp.financial.PropertyValuationPage.recordedLeasePeriods")}</th><th>{t("pages.comp.financial.PropertyValuationPage.currentMarketRent")}</th><th>{t("pages.comp.financial.PropertyValuationPage.forecastSource")}</th></tr></thead><tbody>{unitForecasts.map((unit) => <tr key={unit.unitId} className="border-b"><td className="py-2 font-medium">{unit.unitLabel}</td><td>{unit.leaseAmounts.length ? unit.leaseAmounts.map((lease) => `${lease.startDate} to ${lease.endDate}: ${formatCurrency(lease.monthlyRent)}/mo`).join("; ") : t("pages.comp.financial.PropertyValuationPage.noActiveRecordedLease")}</td><td>{formatCurrency(unit.replacementMonthlyRent)}/mo</td><td>{unit.leaseAmounts.length ? t("pages.comp.financial.PropertyValuationPage.recordedLeaseThenMarketLeasing") : t("pages.comp.financial.PropertyValuationPage.marketLeasingAssumptions")}</td></tr>)}</tbody></table></CardContent></Card></TabsContent>
        <TabsContent value="leasing"><Card><CardHeader><CardTitle>{t("pages.comp.financial.PropertyValuationPage.marketLeasingAssumptions")}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.usedAfterRecordedLeasesEnd")}</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">{unitForecasts.map((unit) => <div key={unit.unitId} className="rounded-lg border p-4"><h3 className="mb-3 font-medium">{unit.unitLabel}</h3><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label>{t("pages.comp.financial.PropertyValuationPage.renewalProbability")}</Label><Input type="number" min={0} max={100} step="1" value={Math.round(unit.renewalProbability * 100)} onChange={(event) => updateUnit(unit.unitId, "renewalProbability", Number(event.target.value) / 100)} /></div><div className="space-y-1"><Label>{t("pages.comp.financial.PropertyValuationPage.downtimeMonths")}</Label><Input type="number" min={0} step="1" value={unit.downtimeMonths} onChange={(event) => updateUnit(unit.unitId, "downtimeMonths", Number(event.target.value))} /></div><div className="space-y-1"><Label>{t("pages.comp.financial.PropertyValuationPage.renewalRentMo")}</Label><Input type="number" min={0} step="0.01" value={unit.renewalMonthlyRent} onChange={(event) => updateUnit(unit.unitId, "renewalMonthlyRent", Number(event.target.value))} /></div><div className="space-y-1"><Label>{t("pages.comp.financial.PropertyValuationPage.replacementRentMo")}</Label><Input type="number" min={0} step="0.01" value={unit.replacementMonthlyRent} onChange={(event) => updateUnit(unit.unitId, "replacementMonthlyRent", Number(event.target.value))} /></div><div className="space-y-1 sm:col-span-2"><Label>{t("pages.comp.financial.PropertyValuationPage.turnoverCost")}</Label><Input type="number" min={0} step="0.01" value={unit.turnoverCost} onChange={(event) => updateUnit(unit.unitId, "turnoverCost", Number(event.target.value))} /></div></div></div>)}</CardContent></Card></TabsContent>
        <TabsContent value="recoveries"><Card><CardHeader><CardTitle>{t("pages.comp.financial.PropertyValuationPage.recoveriesAndReimbursements")}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.simpleGrossNetReimbursementModeling")}</CardDescription></CardHeader><CardContent className="space-y-3 text-sm text-muted-foreground"><p>{t("pages.comp.financial.PropertyValuationPage.currentSnapshotUnsupportedOrMissing")}</p><p>{t("pages.comp.financial.PropertyValuationPage.toIncludeReimbursementsRecordEligible")}</p></CardContent></Card></TabsContent>
        <TabsContent value="sensitivity"><Card><CardHeader><CardTitle>{t("pages.comp.financial.PropertyValuationPage.discountRateXExitCap")}</CardTitle><CardDescription>{t("pages.comp.financial.PropertyValuationPage.5YearValueTodayUsing")}</CardDescription></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b text-left"><th className="py-2">{t("pages.comp.financial.PropertyValuationPage.discountRate")}</th><th>{t("pages.comp.financial.PropertyValuationPage.exitCap")}</th><th>{t("pages.comp.financial.PropertyValuationPage.valueToday")}</th></tr></thead><tbody>{preview.results.sensitivity.map((item) => <tr key={`${item.discountRate}-${item.exitCapRate}`} className="border-b"><td className="py-2">{percent(item.discountRate)}%</td><td>{percent(item.exitCapRate)}%</td><td>{item.value == null ? t("pages.comp.financial.PropertyValuationPage.notCapitalizable") : formatCurrency(item.value)}</td></tr>)}</tbody></table></CardContent></Card></TabsContent>
        <TabsContent value="assumptions"><Card><CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">{field("currentAnnualRent", "Current annual rent")}{field("currentOtherIncome", "Other income")}{field("currentOperatingExpenses", "Operating expenses")}{field("currentVacancyCreditLoss", "Vacancy and credit loss")}{field("rentGrowthRatePercent", "Rent growth", "%")}{field("vacancyCreditLossRatePercent", "Vacancy / credit loss", "%")}{field("expenseGrowthRatePercent", "Expense growth", "%")}{field("discountRatePercent", "Discount rate", "%")}{field("exitCapRatePercent", "Exit cap rate", "%")}{field("sellingCostRatePercent", "Selling costs", "%")}{field("fixedSellingCosts", "Fixed selling costs")}{Array.from({ length: 11 }, (_, index) => field(`capex${index}`, `Capex year ${index + 1}`))}</CardContent></Card></TabsContent>
        <TabsContent value="breakdown"><Card><CardContent className="overflow-x-auto pt-6"><table className="w-full min-w-[720px] text-sm"><thead><tr className="border-b text-left"><th className="py-2">{t("pages.comp.financial.PropertyValuationPage.year")}</th><th>{t("transactions.types.income")}</th><th>{t("nav.accounting.expenses")}</th><th>NOI</th><th>{t("pages.comp.financial.PropertyValuationPage.cashFlow")}</th></tr></thead><tbody>{baseScenario?.projections.map((row) => <tr key={row.year} className="border-b"><td className="py-2">{row.year}</td><td>{formatCurrency(row.effectiveGrossIncome)}</td><td>{formatCurrency(row.operatingExpenses)}</td><td>{formatCurrency(row.noi)}</td><td>{formatCurrency(row.cashFlow)}</td></tr>)}</tbody></table></CardContent></Card></TabsContent>
      </Tabs>
    </>}
  </div>;
}
