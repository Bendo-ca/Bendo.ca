"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, FileText, MessageSquare, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function LeasingDashboardPage() {
  const { t } = useLocalizationContext();
  const [access, setAccess] = useState<any>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => { fetch("/api/leasing/me").then(async (response) => { const result = await response.json(); if (!response.ok) setDenied(true); else setAccess(result.data); }).catch(() => setDenied(true)); }, []);
  if (denied) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6"><h1 className="text-xl font-semibold">{t("pages.dash.leasing.leasingPortalAccessUnavailable")}</h1><p className="mt-2 text-sm text-muted-foreground">{t("pages.dash.leasing.yourLeasingProfileIsInactive")}</p></div>;
  return <div className="space-y-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold uppercase tracking-[.14em] text-primary">{t("pages.dash.leasing.leasingWorkspace")}</p><h1 className="mt-2 text-3xl font-bold tracking-tight">{t("pages.dash.leasing.leasingDashboard")}</h1><p className="mt-2 text-muted-foreground">{t("pages.dash.leasing.manageOnlyTheListingsAnd")}</p></div><Button asChild><Link href="/dashboard/leasing/viewings">{t("pages.dash.leasing.createViewing")}</Link></Button></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><PortalCard icon={FileText} title={t("pages.dash.leasing.assignedListings")} value={access ? String(access.assignmentCount) : "…"} body="Active assignment scopes" href="/dashboard/leasing/listings" /><PortalCard icon={MessageSquare} title={t("nav.inquiries")} value="—" body="Available as inquiries arrive" href="/dashboard/leasing/applicants" /><PortalCard icon={CalendarDays} title={t("pages.dash.leasing.viewings")} value="—" body="No invented calendar metrics" href="/dashboard/leasing/viewings" /><PortalCard icon={Users} title={t("admin.roles.permissions.application_processing.category")} value="—" body="Role-safe applicant pipeline" href="/dashboard/leasing/applicants" /></div><Card><CardHeader><CardTitle>{t("pages.dash.leasing.accessAndApprovalBoundaries")}</CardTitle><CardDescription>{t("pages.dash.leasing.applicantScreeningEvidenceBankingPayments")}</CardDescription></CardHeader><CardContent className="flex flex-wrap gap-2">{access?.capabilities?.map((capability: string) => <span key={capability} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{capability.replaceAll("_", " ")}</span>)}</CardContent></Card></div>;
}
function PortalCard({ icon: Icon, title, value, body, href }: any) { return <Link href={href}><Card className="h-full transition-colors hover:border-primary"><CardHeader className="pb-2"><Icon className="mb-2 size-5 text-primary" /><CardDescription>{title}</CardDescription><CardTitle className="text-2xl">{value}</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">{body}</CardContent></Card></Link>; }
