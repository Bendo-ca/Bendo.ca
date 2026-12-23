"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Braces,
  FileCode2,
  GitBranch,
  Globe2,
  ImageIcon,
  LayoutPanelTop,
  ShieldCheck,
  UserCheck,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type SourceFile = { id: string; label: string; file: string };
type SourcePayload = {
  files: SourceFile[];
  selected: { id: string; label: string; file: string; source: string };
};

const flowSteps = [
  ["Public visitor", "Browse homes, company pages, FAQs, and contact"],
  ["Tenant", "Creates account → submits rental application → awaits decision"],
  ["Platform admin", "Reviews applications → approves or declines → audit trail"],
  ["Landlord / manager", "Operates properties, leases, maintenance, and finance"],
  ["Bendo services", "Notifications, billing, files, reporting, and support"],
];

export default function AdminControlCenterPage() {
  const { t } = useLocalizationContext();
  const [payload, setPayload] = useState<SourcePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rentalIntelligence, setRentalIntelligence] = useState(false);
  const [savingFeature, setSavingFeature] = useState(false);

  const loadSource = async (file = "home") => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/site-source?file=${encodeURIComponent(file)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || "Unable to load source");
      setPayload((result.data ?? result) as SourcePayload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load source");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSource();
  }, []);
  useEffect(() => { fetch("/api/admin/features").then((response) => response.json()).then((result) => setRentalIntelligence(result?.data?.rentalIntelligence === true)); }, []);
  const updateFeature = async (enabled: boolean) => { setSavingFeature(true); try { const response = await fetch("/api/admin/features", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rentalIntelligence: enabled }) }); const result = await response.json(); if (!response.ok) throw new Error(result?.error || "Unable to save feature"); setRentalIntelligence(result.data.rentalIntelligence); } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save feature"); } finally { setSavingFeature(false); } };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-background to-emerald-50 p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary"><ShieldCheck className="size-4" /> {" "}{t("pages.dash.admin.controlCenter.platformAdministration")}</div>
            <h1 className="text-3xl font-bold tracking-tight">{t("pages.dash.admin.controlCenter.controlCenter")}</h1>
            <p className="mt-2 max-w-3xl text-muted-foreground">{t("pages.dash.admin.controlCenter.theAdministrativeControlPlaneFor")}</p>
          </div>
          <Button asChild><Link href="/dashboard/admin/oversight">{t("pages.dash.admin.controlCenter.openSystemOversight")}{" "} <ArrowRight className="ml-2 size-4" /></Link></Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <ControlCard icon={LayoutPanelTop} title={t("pages.dash.admin.controlCenter.frontendContent")} description={t("pages.dash.admin.controlCenter.editLandingListingsContactFaq")} href="/dashboard/public-site" action="Manage website" />
        <ControlCard icon={ImageIcon} title={t("pages.dash.admin.controlCenter.mediaAndSections")} description={t("pages.dash.admin.controlCenter.addRemoveAndReorderEditable")} href="/dashboard/public-site/company-pages" action="Edit content blocks" />
        <ControlCard icon={UserCheck} title={t("pages.dash.admin.controlCenter.decisionQueue")} description={t("pages.dash.admin.controlCenter.reviewTenantRentalApplicationsAnd")} href="/dashboard/tenants/applications" action="Review applications" />
        <ControlCard icon={Globe2} title={t("pages.dash.admin.controlCenter.platformControls")} description={t("pages.dash.admin.controlCenter.manageBrandingPaymentsEmailStorage")} href="/dashboard/settings" action="Open settings" />
      </div>

      <Card><CardHeader><CardTitle>{t("pages.dash.admin.controlCenter.featureAvailability")}</CardTitle><CardDescription>{t("pages.dash.admin.controlCenter.platformAdministratorsControlWhichOptional")}</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"><div><p className="font-medium">{t("pages.dash.marketIntelligence.rentalIntelligence")}</p><p className="text-sm text-muted-foreground">{t("pages.dash.admin.controlCenter.neighbourhoodLevelBendoListingSignals")}</p></div><label className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={rentalIntelligence} disabled={savingFeature} onChange={(event) => void updateFeature(event.target.checked)} className="size-4 accent-primary" />{rentalIntelligence ? t("pages.comp.financial.FinancialSettingsPage.enabled") : t("admin.userDetail.accountSettings.disabled")}</label></CardContent></Card>

      <Tabs defaultValue="flows" className="space-y-4">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="flows"><GitBranch className="mr-2 size-4" />{t("pages.dash.admin.controlCenter.businessFlows")}</TabsTrigger>
          <TabsTrigger value="source"><Braces className="mr-2 size-4" />{t("pages.dash.admin.controlCenter.publicSource")}</TabsTrigger>
          <TabsTrigger value="governance"><ShieldCheck className="mr-2 size-4" />{t("pages.dash.admin.controlCenter.governance")}</TabsTrigger>
        </TabsList>

        <TabsContent value="flows">
          <Card>
            <CardHeader><CardTitle>{t("pages.dash.admin.controlCenter.rentalPlatformFlow")}</CardTitle><CardDescription>{t("pages.dash.admin.controlCenter.howTheMajorActorsAnd")}</CardDescription></CardHeader>
            <CardContent>
              <ol className="grid gap-3 lg:grid-cols-5">
                {flowSteps.map(([title, description], index) => (
                  <li key={title} className="relative rounded-xl border bg-card p-4 shadow-sm">
                    <span className="mb-3 grid size-7 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{index + 1}</span>
                    <h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{description}</p>
                    {index < flowSteps.length - 1 && <ArrowRight className="absolute -right-3 top-1/2 hidden size-5 -translate-y-1/2 text-primary lg:block" />}
                  </li>
                ))}
              </ol>
              <div className="mt-6 grid gap-3 md:grid-cols-3">
                <FlowLink title={t("pages.dash.admin.controlCenter.publishingFlow")} body="Admin edits public content → validates preview → publishes configuration → frontend renders the current content." href="/dashboard/public-site" />
                <FlowLink title={t("pages.dash.admin.controlCenter.applicationFlow")} body="Applicant submits → application enters review → admin approves or declines → tenant status and lease workflow update." href="/dashboard/tenants/applications" />
                <FlowLink title={t("pages.dash.admin.controlCenter.controlFlow")} body="Admin changes users, roles, settings, and services → actions are permission-gated and recorded in audit tooling." href="/dashboard/admin/audit" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="source">
          <Card>
            <CardHeader><CardTitle>{t("pages.dash.admin.controlCenter.publicPresentationSource")}</CardTitle><CardDescription>{t("pages.dash.admin.controlCenter.readOnlyInspectionOfThe")}</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {payload?.files.map((file) => <Button key={file.id} type="button" size="sm" variant={payload.selected.id === file.id ? "default" : "outline"} onClick={() => void loadSource(file.id)}>{file.label}</Button>)}
              </div>
              {error ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
              {loading ? <p className="text-sm text-muted-foreground">{t("pages.dash.admin.controlCenter.loadingSource")}</p> : payload ? <div className="overflow-hidden rounded-xl border"><div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-3 text-sm"><FileCode2 className="size-4" /><span className="font-medium">{payload.selected.label}</span><code className="ml-auto text-xs text-muted-foreground">{payload.selected.file}</code></div><pre className="max-h-[580px] overflow-auto bg-slate-950 p-4 text-xs leading-6 text-slate-100"><code>{payload.selected.source}</code></pre></div> : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="governance">
          <Card><CardHeader><CardTitle>{t("pages.dash.admin.controlCenter.adminAuthorityBoundaries")}</CardTitle><CardDescription>{t("pages.dash.admin.controlCenter.platformAdministrationIsIntentionallyNot")}</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-3"><GovernanceItem title={t("pages.dash.admin.controlCenter.separateRouteBoundary")} body="All Control Center screens live under /dashboard/admin and require server-side administrative permissions." /><GovernanceItem title={t("pages.dash.admin.controlCenter.approvalAuthority")} body="Use the decision queue for application outcomes; approvals and declines remain permission-gated operations." /><GovernanceItem title={t("pages.dash.admin.controlCenter.traceability")} body="Use audit logs and oversight to investigate material account, configuration, and system changes." /></CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ControlCard({ icon: Icon, title, description, href, action }: { icon: typeof Globe2; title: string; description: string; href: string; action: string }) {
  return <Card className="flex flex-col"><CardHeader><Icon className="mb-3 size-5 text-primary" /><CardTitle className="text-base">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent className="mt-auto"><Button asChild className="w-full" variant="outline"><Link href={href}>{action}<ArrowRight className="ml-2 size-4" /></Link></Button></CardContent></Card>;
}

function FlowLink({ title, body, href }: { title: string; body: string; href: string }) {
  return <Link href={href} className="rounded-xl border p-4 transition-colors hover:border-primary hover:bg-primary/5"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{body}</p></Link>;
}

function GovernanceItem({ title, body }: { title: string; body: string }) {
  return <div className="rounded-xl border p-4"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{body}</p></div>;
}
