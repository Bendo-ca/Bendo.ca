"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface Category { _id: string; name: string; classification: string }
interface Property { _id: string; name: string }

export default function FinancialTransactionForm() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [saving, setSaving] = useState(false);
  const category = useMemo(() => categories.find((item) => item._id === categoryId), [categories, categoryId]);

  useEffect(() => {
    Promise.all([
      fetch("/api/financial-performance/categories").then((response) => response.json()),
      fetch("/api/financial-performance/properties").then((response) => response.json()),
    ]).then(([categoryBody, propertyBody]) => {
      setCategories(categoryBody.data || []);
      setProperties(propertyBody?.data || []);
    }).catch(() => toast.error(t("pages.comp.financial.FinancialTransactionForm.unableToLoadTransactionOptions")));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category) return;
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      propertyId,
      categoryId,
      classification: category.classification,
      transactionType: form.get("transactionType"),
      description: form.get("description"),
      vendorName: form.get("vendorName") || undefined,
      referenceNumber: form.get("referenceNumber") || undefined,
      transactionDate: form.get("transactionDate"),
      dueDate: form.get("dueDate") || undefined,
      paymentDate: form.get("paymentDate") || undefined,
      servicePeriodStart: form.get("servicePeriodStart") || undefined,
      servicePeriodEnd: form.get("servicePeriodEnd") || undefined,
      amountBeforeTax: form.get("amountBeforeTax"),
      tax: form.get("tax") || "0",
      total: form.get("total"),
      amountPaid: form.get("amountPaid") || "0",
      currency: "CAD",
      basis: form.get("basis"),
      valueKind: form.get("valueKind"),
      source: "manual",
      paymentMethod: form.get("paymentMethod") || undefined,
      leaseId: form.get("leaseId") || undefined,
      tenantId: form.get("tenantId") || undefined,
      mortgageId: form.get("mortgageId") || undefined,
      capitalProjectId: form.get("capitalProjectId") || undefined,
      notes: form.get("notes") || undefined,
    };
    try {
      const response = await fetch("/api/financial-performance/transactions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to create transaction");
      toast.success(t("pages.comp.financial.FinancialTransactionForm.financialTransactionSavedAsA"));
      router.push("/dashboard/accounting/financial-performance");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create transaction");
    } finally {
      setSaving(false);
    }
  }

  return <div className="mx-auto max-w-4xl p-4 sm:p-6 lg:p-8"><Card><CardHeader><CardTitle>{t("pages.comp.financial.FinancialTransactionForm.addFinancialTransaction")}</CardTitle><CardDescription>{t("pages.comp.financial.FinancialTransactionForm.useThisFormForSupplemental")}</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="grid gap-5 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="transaction-property">{t("admin.userDetail.properties.property")}</Label><Select value={propertyId} onValueChange={setPropertyId} required><SelectTrigger id="transaction-property"><SelectValue placeholder={t("tickets.form.selectProperty")} /></SelectTrigger><SelectContent>{properties.map((property) => <SelectItem key={property._id} value={property._id}>{property.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="transaction-category">{t("pages.comp.financial.FinancialTransactionForm.financialCategory")}</Label><Select value={categoryId} onValueChange={setCategoryId} required><SelectTrigger id="transaction-category"><SelectValue placeholder={t("tickets.form.selectCategory")} /></SelectTrigger><SelectContent>{categories.map((item) => <SelectItem key={item._id} value={item._id}>{item.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="transaction-type">{t("pages.comp.financial.FinancialTransactionForm.transactionType")}</Label><Input id="transaction-type" name="transactionType" placeholder={t("pages.comp.financial.FinancialTransactionForm.invoicePaymentAdjustment")} required /></div><div className="space-y-2"><Label htmlFor="transaction-description">{t("admin.roles.dialog.description")}</Label><Input id="transaction-description" name="description" required /></div><div className="space-y-2"><Label htmlFor="transaction-vendor">{t("pages.comp.financial.FinancialTransactionForm.vendorOrPayer")}</Label><Input id="transaction-vendor" name="vendorName" /></div><div className="space-y-2"><Label htmlFor="transaction-reference">{t("pages.comp.financial.FinancialTransactionForm.referenceNumber")}</Label><Input id="transaction-reference" name="referenceNumber" /></div><div className="space-y-2"><Label htmlFor="transaction-date">{t("pages.comp.financial.FinancialTransactionForm.transactionDate")}</Label><Input id="transaction-date" name="transactionDate" type="date" required /></div><div className="space-y-2"><Label htmlFor="transaction-due">{t("payments.payRent.stats.dueDate")}</Label><Input id="transaction-due" name="dueDate" type="date" /></div><div className="space-y-2"><Label htmlFor="transaction-payment-date">{t("pages.comp.financial.FinancialTransactionForm.paymentDate")}</Label><Input id="transaction-payment-date" name="paymentDate" type="date" /></div><div className="space-y-2"><Label htmlFor="transaction-method">{t("pages.comp.financial.FinancialTransactionForm.paymentMethod")}</Label><Input id="transaction-method" name="paymentMethod" /></div><div className="space-y-2"><Label htmlFor="transaction-service-start">{t("pages.comp.financial.FinancialTransactionForm.servicePeriodStart")}</Label><Input id="transaction-service-start" name="servicePeriodStart" type="date" /></div><div className="space-y-2"><Label htmlFor="transaction-service-end">{t("pages.comp.financial.FinancialTransactionForm.servicePeriodEnd")}</Label><Input id="transaction-service-end" name="servicePeriodEnd" type="date" /></div><div className="space-y-2"><Label htmlFor="transaction-net">{t("pages.comp.financial.FinancialTransactionForm.amountBeforeTax")}</Label><Input id="transaction-net" name="amountBeforeTax" type="number" min="0" step="0.01" required /></div><div className="space-y-2"><Label htmlFor="transaction-tax">{t("leases.invoices.details.summary.tax")}</Label><Input id="transaction-tax" name="tax" type="number" min="0" step="0.01" defaultValue="0" /></div><div className="space-y-2"><Label htmlFor="transaction-total">{t("dashboard.charts.propertyDistribution.total")}</Label><Input id="transaction-total" name="total" type="number" min="0" step="0.01" required /></div><div className="space-y-2"><Label htmlFor="transaction-paid">{t("pages.comp.invoices.InvoiceDocument.amountPaid")}</Label><Input id="transaction-paid" name="amountPaid" type="number" min="0" step="0.01" defaultValue="0" /></div><div className="space-y-2"><Label htmlFor="transaction-basis">{t("financial.reportingBasis")}</Label><select id="transaction-basis" name="basis" className="h-10 w-full rounded-md border-2 border-gray-200 bg-white px-3 text-sm" defaultValue="accrual"><option value="accrual">{t("financial.accrual")}</option><option value="cash">{t("financial.cash")}</option></select></div><div className="space-y-2"><Label htmlFor="transaction-value-kind">{t("financial.informationType")}</Label><select id="transaction-value-kind" name="valueKind" className="h-10 w-full rounded-md border-2 border-gray-200 bg-white px-3 text-sm" defaultValue="actual"><option value="actual">{t("financial.actual")}</option><option value="projected">{t("financial.projected")}</option><option value="estimated">{t("pages.comp.financial.FinancialTransactionForm.estimated")}</option><option value="imported">{t("pages.comp.financial.FinancialTransactionForm.imported")}</option></select></div>{category?.classification === "rental_revenue" && <><div className="space-y-2"><Label htmlFor="transaction-lease">{t("dashboard.tenant.leaseId")}</Label><Input id="transaction-lease" name="leaseId" required /></div><div className="space-y-2"><Label htmlFor="transaction-tenant">{t("tenants.details.personalInfo.tenantId")}</Label><Input id="transaction-tenant" name="tenantId" required /></div></>}{["mortgage_principal", "mortgage_interest", "other_financing_cost"].includes(category?.classification || "") && <div className="space-y-2 sm:col-span-2"><Label htmlFor="transaction-mortgage">{t("pages.comp.financial.FinancialTransactionForm.mortgageId")}</Label><Input id="transaction-mortgage" name="mortgageId" required /></div>}{category?.classification === "capital_expenditure" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="transaction-project">{t("pages.comp.financial.FinancialTransactionForm.capitalProjectId")}</Label><Input id="transaction-project" name="capitalProjectId" required /></div>}<div className="space-y-2 sm:col-span-2"><Label htmlFor="transaction-notes">{t("calendar.details.notes")}</Label><textarea id="transaction-notes" name="notes" rows={4} className="w-full rounded-md border-2 border-gray-200 bg-white px-3 py-2 text-sm" /></div><div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => router.back()}>{t("common.cancel")}</Button><Button type="submit" disabled={saving || !propertyId || !categoryId}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("pages.comp.financial.FinancialTransactionForm.saveDraft")}</Button></div></form></CardContent></Card></div>;
}
