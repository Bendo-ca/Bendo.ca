"use client";

import { useEffect, useState } from "react";
import { Building2, FileText, Landmark, Loader2, ReceiptText, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";

type Toolkit = Record<string, any>;

export default function QuebecLandlordToolkitPage() {
  const { formatCurrency, t } = useLocalizationContext();
  const [data, setData] = useState<Toolkit | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");

  async function saveProfile(profile: any) {
    setSaving(profile.propertyId);
    try {
      const response = await fetch("/api/financial-performance/quebec-toolkit", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(profile),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save profile");
      toast.success("Quebec profile saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save profile");
    } finally {
      setSaving("");
    }
  }

  const updateProfile = (propertyId: string, key: string, value: unknown) =>
    setData((current) => current ? {
      ...current,
      propertyProfiles: current.propertyProfiles.map((profile: any) => profile.propertyId === propertyId ? { ...profile, [key]: value } : profile),
    } : current);

  useEffect(() => {
    fetch("/api/financial-performance/quebec-toolkit", { cache: "no-store" })
      .then((response) => response.json().then((body) => ({ response, body })))
      .then(({ response, body }) => {
        if (!response.ok) throw new Error(body.error || "Unable to load Quebec toolkit");
        setData(body.data);
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Unable to load Quebec toolkit"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex min-h-80 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading Quebec toolkit...</div>;
  if (!data) return null;

  const empty = <p className="text-sm text-muted-foreground">No records found for this section yet.</p>;

  return <div className="space-y-6 p-4 sm:p-6 lg:p-8">
    <div><h1 className="text-2xl font-semibold">{t("financial.quebecToolkit.title", { defaultValue: "Quebec Landlord Toolkit" })}</h1><p className="mt-1 text-sm text-muted-foreground">{t("financial.quebecToolkit.subtitle", { defaultValue: "RL-31 prep, GST/QST review, renewal worksheets, tax/insurance tracking, mixed-use review, and capital work register." })}</p></div>
    <Alert><ShieldCheck className="h-4 w-4" /><AlertTitle>{data.scope}</AlertTitle><AlertDescription>{data.disclaimer} {data.rl31Efiling.note}</AlertDescription></Alert>
    <div className="flex flex-wrap gap-2 text-sm"><a className="text-blue-700 underline" href="https://www.revenuquebec.ca/en/citizens/your-situation/landlord/rl-31-slip-obligations/" target="_blank" rel="noreferrer">RL-31 obligations</a><a className="text-blue-700 underline" href="https://www.revenuquebec.ca/en/online-services/forms-and-publications/current-details/rl-31-g-v/" target="_blank" rel="noreferrer">RL-31 filing guide</a></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><a href="/api/financial-performance/quebec-toolkit/export?section=rl31">Export RL-31 prep</a></Button><Button variant="outline" asChild><a href="/api/financial-performance/quebec-toolkit/export?section=renewals">Export renewal worksheet</a></Button><Button variant="outline" asChild><a href="/api/financial-performance/quebec-toolkit/export?section=profiles">Export profiles</a></Button></div>
    <Tabs defaultValue="rl31">
      <div className="overflow-x-auto pb-1"><TabsList><TabsTrigger value="rl31">RL-31</TabsTrigger><TabsTrigger value="profiles">{t("financial.quebecToolkit.profiles", { defaultValue: "Profiles" })}</TabsTrigger><TabsTrigger value="gst">GST/QST</TabsTrigger><TabsTrigger value="renewal">{t("financial.quebecToolkit.renewals", { defaultValue: "Renewals" })}</TabsTrigger><TabsTrigger value="taxes">{t("financial.quebecToolkit.taxes", { defaultValue: "Taxes" })}</TabsTrigger><TabsTrigger value="insurance">{t("financial.quebecToolkit.insurance", { defaultValue: "Insurance" })}</TabsTrigger><TabsTrigger value="mixed">Mixed-use</TabsTrigger><TabsTrigger value="capital">Capital work</TabsTrigger><TabsTrigger value="french">French</TabsTrigger></TabsList></div>
      <TabsContent value="rl31"><Card><CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />RL-31 Prep</CardTitle><CardDescription>Collects dwelling, address, tenant, and occupancy information for review.</CardDescription></CardHeader><CardContent className="overflow-x-auto">{data.rl31Prep.length ? <table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b text-left"><th className="py-2">Dwelling</th><th>Address</th><th>Tenant</th><th>Occupancy</th><th>Status</th></tr></thead><tbody>{data.rl31Prep.map((item: any, index: number) => <tr key={index} className="border-b"><td className="py-2">{item.dwellingNumber}</td><td>{item.civicAddress}</td><td>{item.tenantName}</td><td>{item.occupancyStart} to {item.occupancyEnd}</td><td><Badge variant={item.status === "ready_for_review" ? "default" : "destructive"}>{item.status.replace(/_/g, " ")}</Badge></td></tr>)}</tbody></table> : empty}</CardContent></Card></TabsContent>
      <TabsContent value="gst"><Card><CardHeader><CardTitle className="flex items-center gap-2"><ReceiptText className="h-5 w-5" />GST/QST Classification</CardTitle><CardDescription>Residential exempt, commercial taxable, mixed-use, or needs review.</CardDescription></CardHeader><CardContent>{data.gstQstClassification.map((item: any) => <div key={item.propertyName} className="border-b py-3 text-sm"><div className="flex justify-between"><span className="font-medium">{item.propertyName}</span><Badge variant="outline">{item.classification.replace(/_/g, " ")}</Badge></div><p className="mt-1 text-muted-foreground">{item.units.map((unit: any) => `${unit.unitNumber}: ${unit.classification.replace(/_/g, " ")}`).join(" | ")}</p></div>)}</CardContent></Card></TabsContent>
      <TabsContent value="profiles"><Card><CardHeader><CardTitle>Editable Quebec Property Profiles</CardTitle><CardDescription>Confirm GST/QST class, insurance details, tax due dates, renewal notice workflow, and supporting document references.</CardDescription></CardHeader><CardContent className="grid gap-4">{data.propertyProfiles.map((profile: any) => <div key={profile.propertyId} className="rounded-lg border p-4"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-medium">{profile.propertyName}</h3><Button size="sm" disabled={saving === profile.propertyId} onClick={() => saveProfile(profile)}>{saving === profile.propertyId ? "Saving..." : "Save"}</Button></div><div className="grid gap-3 md:grid-cols-3"><div className="space-y-1"><Label>GST/QST class</Label><Select value={profile.taxClass} onValueChange={(value) => updateProfile(profile.propertyId, "taxClass", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="residential_exempt_review">Residential exempt review</SelectItem><SelectItem value="commercial_taxable_review">Commercial taxable review</SelectItem><SelectItem value="mixed_use_review">Mixed-use review</SelectItem><SelectItem value="needs_review">Needs review</SelectItem></SelectContent></Select></div><div className="space-y-1"><Label>GST/QST registration</Label><Select value={profile.gstQstRegistrationStatus} onValueChange={(value) => updateProfile(profile.propertyId, "gstQstRegistrationStatus", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="needs_review">Needs review</SelectItem><SelectItem value="not_registered">Not registered</SelectItem><SelectItem value="registered">Registered</SelectItem></SelectContent></Select></div><div className="space-y-1"><Label>GST/QST notes</Label><Input value={profile.gstQstTreatmentNotes} onChange={(event) => updateProfile(profile.propertyId, "gstQstTreatmentNotes", event.target.value)} /></div><div className="space-y-1"><Label>Insurer</Label><Input value={profile.insuranceProvider} onChange={(event) => updateProfile(profile.propertyId, "insuranceProvider", event.target.value)} /></div><div className="space-y-1"><Label>Policy number</Label><Input value={profile.insurancePolicyNumber} onChange={(event) => updateProfile(profile.propertyId, "insurancePolicyNumber", event.target.value)} /></div><div className="space-y-1"><Label>Insurance renewal</Label><Input type="date" value={profile.insuranceRenewalDate} onChange={(event) => updateProfile(profile.propertyId, "insuranceRenewalDate", event.target.value)} /></div><div className="space-y-1"><Label>Deductible</Label><Input type="number" min="0" value={profile.insuranceDeductible} onChange={(event) => updateProfile(profile.propertyId, "insuranceDeductible", event.target.value)} /></div><div className="space-y-1"><Label>Coverage type</Label><Input value={profile.insuranceCoverageType} onChange={(event) => updateProfile(profile.propertyId, "insuranceCoverageType", event.target.value)} /></div><div className="space-y-1"><Label>Municipal tax due</Label><Input type="date" value={profile.municipalTaxDueDate} onChange={(event) => updateProfile(profile.propertyId, "municipalTaxDueDate", event.target.value)} /></div><div className="space-y-1"><Label>School tax due</Label><Input type="date" value={profile.schoolTaxDueDate} onChange={(event) => updateProfile(profile.propertyId, "schoolTaxDueDate", event.target.value)} /></div><div className="space-y-1"><Label>Renewal lead days</Label><Input type="number" min="0" max="365" value={profile.renewalNoticeLeadDays} onChange={(event) => updateProfile(profile.propertyId, "renewalNoticeLeadDays", Number(event.target.value))} /></div><div className="space-y-1"><Label>Notice status</Label><Select value={profile.renewalNoticeStatus} onValueChange={(value) => updateProfile(profile.propertyId, "renewalNoticeStatus", value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="not_started">Not started</SelectItem><SelectItem value="drafted">Drafted</SelectItem><SelectItem value="sent">Sent</SelectItem><SelectItem value="responded">Responded</SelectItem><SelectItem value="archived">Archived</SelectItem></SelectContent></Select></div><div className="space-y-1"><Label>Notice sent</Label><Input type="date" value={profile.renewalNoticeSentAt} onChange={(event) => updateProfile(profile.propertyId, "renewalNoticeSentAt", event.target.value)} /></div><div className="space-y-1"><Label>Response deadline</Label><Input type="date" value={profile.renewalNoticeResponseDeadline} onChange={(event) => updateProfile(profile.propertyId, "renewalNoticeResponseDeadline", event.target.value)} /></div><div className="space-y-1"><Label>Delivery method</Label><Input value={profile.renewalNoticeDeliveryMethod} onChange={(event) => updateProfile(profile.propertyId, "renewalNoticeDeliveryMethod", event.target.value)} /></div><div className="space-y-1 md:col-span-2"><Label>Attachment document IDs</Label><Input value={(profile.attachmentIds || []).join(",")} onChange={(event) => updateProfile(profile.propertyId, "attachmentIds", event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} /></div></div></div>)}</CardContent></Card></TabsContent>
      <TabsContent value="renewal"><Card><CardHeader><CardTitle>Quebec Renewal Worksheet</CardTitle><CardDescription>Organizes rent, tax/insurance, and major work inputs. Not TAL legal advice.</CardDescription></CardHeader><CardContent>{data.renewalWorksheet.length ? data.renewalWorksheet.map((item: any, index: number) => <div key={index} className="border-b py-3 text-sm"><div className="flex justify-between"><span className="font-medium">{item.propertyName} {item.unitNumber}</span><span>{formatCurrency(item.currentRent)}/mo</span></div><p className="text-muted-foreground">Lease end {item.leaseEnd} - taxes/insurance {formatCurrency(item.taxesInsurance)} - major work {formatCurrency(item.majorWork)}</p></div>) : empty}</CardContent></Card></TabsContent>
      <TabsContent value="taxes"><Card><CardHeader><CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5" />Municipal & School Taxes</CardTitle></CardHeader><CardContent>{data.municipalSchoolTaxes.length ? data.municipalSchoolTaxes.map((item: any, index: number) => <div key={index} className="flex justify-between border-b py-2 text-sm"><span>{item.propertyName}<br /><span className="text-muted-foreground">{item.description}</span></span><span>{formatCurrency(item.amount)}</span></div>) : empty}</CardContent></Card></TabsContent>
      <TabsContent value="insurance"><Card><CardHeader><CardTitle>Insurance Renewal Tracker</CardTitle></CardHeader><CardContent>{data.insuranceTracker.length ? data.insuranceTracker.map((item: any, index: number) => <div key={index} className="border-b py-2 text-sm"><div className="flex justify-between"><span>{item.propertyName}</span><span>{formatCurrency(item.amount)}</span></div><p className="text-muted-foreground">{item.vendorName} - {item.note}</p></div>) : empty}</CardContent></Card></TabsContent>
      <TabsContent value="mixed"><Card><CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Mixed-use Review</CardTitle></CardHeader><CardContent>{data.mixedUseReview.length ? data.mixedUseReview.map((item: any) => <div key={item.propertyName} className="border-b py-2 text-sm"><span className="font-medium">{item.propertyName}</span><p className="text-muted-foreground">Split residential/commercial income, expenses, GST/QST, recoveries, and valuation assumptions before relying on reports.</p></div>) : empty}</CardContent></Card></TabsContent>
      <TabsContent value="capital"><Card><CardHeader><CardTitle>Capital Work Register</CardTitle></CardHeader><CardContent>{data.capitalWorkRegister.length ? data.capitalWorkRegister.map((item: any, index: number) => <div key={index} className="border-b py-2 text-sm"><div className="flex justify-between"><span className="font-medium">{item.name}</span><span>{formatCurrency(item.budget)}</span></div><p className="text-muted-foreground">{item.propertyName} - {item.status} - {item.rentIncreaseReview.replace(/_/g, " ")}</p></div>) : empty}</CardContent></Card></TabsContent>
      <TabsContent value="french"><Card><CardHeader><CardTitle>French UI Copy</CardTitle></CardHeader><CardContent><Badge variant="outline">{data.frenchCopyStatus.status.replace(/_/g, " ")}</Badge><p className="mt-3 text-sm text-muted-foreground">{data.frenchCopyStatus.note}</p></CardContent></Card></TabsContent>
    </Tabs>
  </div>;
}
