"use client";

import { ExternalLink, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PUBLIC_SITE_LIMITS, type CompanyContentBlock, type CompanyPageSlug } from "@/lib/public-site/content";
import { EditorPage, EditorSection, ImageField, RepeaterField, TextAreaField, TextField } from "@/components/public-site/editor-shell";
import { usePublicSiteDraft } from "@/components/public-site/use-public-site-config";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
const PAGES: { key: CompanyPageSlug; label: string; href: string }[] = [
  { key: "about", label: "About", href: "/about" },
  { key: "helpCenter", label: "Help centre", href: "/help-center" },
  { key: "careers", label: "Careers", href: "/careers" },
  { key: "investors", label: "Investors", href: "/investors" },
  { key: "aiData", label: "AI & Data", href: "/ai-data" },
  { key: "esgImpact", label: "ESG Impact", href: "/esg-impact" },
  { key: "defiWorld", label: "DeFi World", href: "/defi-world" },
  { key: "insights", label: "Bendo Insights / Blog", href: "/insights" },
  { key: "rentalMarketReports", label: "Rental Market Reports", href: "/rental-market-reports" },
  { key: "landlordGuides", label: "Landlord Guides", href: "/landlord-guides" },
  { key: "tenantGuides", label: "Tenant Guides", href: "/tenant-guides" },
  { key: "leasingAgentGuides", label: "Leasing Agent Guides", href: "/leasing-agent-guides" },
  { key: "systemStatus", label: "System Status", href: "/system-status" },
  { key: "privacyPolicy", label: "Privacy Policy", href: "/privacy-policy" },
  { key: "termsOfService", label: "Terms of Service", href: "/terms-of-service" },
  { key: "paymentTerms", label: "Payment Terms", href: "/payment-terms" },
  { key: "cookiePolicy", label: "Cookie Policy", href: "/cookie-policy" },
  { key: "securityTrustCentre", label: "Security & Trust Centre", href: "/security-trust-centre" },
  { key: "accessibility", label: "Accessibility", href: "/accessibility" },
  { key: "quebecTalLegalInformation", label: "Québec / TAL Legal Information", href: "/quebec-tal-legal-information" },
];

export function CompanyPagesEditor() {
  const { t } = useLocalizationContext();
  const { draft, patchSection, dirty, loading, saving, error, save, discard } = usePublicSiteDraft(["companyPages"]);
  const pages = draft?.companyPages;
  return <EditorPage title={t("pages.comp.publicSite.companyPagesEditor.publicInformationPages")} description={t("pages.comp.publicSite.companyPagesEditor.editEveryCompanyResourcesAnd")} loading={loading || !pages} saving={saving} dirty={dirty} error={error} onSave={() => void save()} onDiscard={discard}>{pages && PAGES.map(({ key, label, href }) => {
    const page = pages[key];
    return <EditorSection key={key} title={label} description={t("pages.comp.publicSite.companyPagesEditor.contentFor", { href })} icon={FileText} actions={<Button variant="outline" size="sm" asChild><a href={href} target="_blank" rel="noreferrer">{t("pages.comp.publicSite.companyPagesEditor.viewPage")}{" "} <ExternalLink className="ml-2 h-4 w-4" /></a></Button>}>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label={t("pages.comp.publicSite.companyPagesEditor.eyebrow")} value={page.eyebrow} onChange={(eyebrow) => patchSection("companyPages", { [key]: { ...page, eyebrow } })} /><TextField label={t("pages.comp.publicSite.companyPagesEditor.heading")} value={page.heading} onChange={(heading) => patchSection("companyPages", { [key]: { ...page, heading } })} /></div>
      <TextAreaField label={t("pages.comp.publicSite.companyPagesEditor.intro")} rows={3} value={page.description} onChange={(description) => patchSection("companyPages", { [key]: { ...page, description } })} />
      <RepeaterField<CompanyContentBlock> label={t("pages.comp.publicSite.companyPagesEditor.contentBlocks")} description={t("pages.comp.publicSite.companyPagesEditor.typeTextImageVideoOr")} items={page.blocks} onChange={(blocks) => patchSection("companyPages", { [key]: { ...page, blocks } })} createItem={() => ({ type: "text", title: "", body: "", src: "", href: "" })} max={PUBLIC_SITE_LIMITS.companyBlocks} singular={t("pages.comp.publicSite.companyPagesEditor.block")} addLabel={t("pages.comp.publicSite.companyPagesEditor.addBlock")} emptyMessage={t("pages.comp.publicSite.companyPagesEditor.noBlocksYet")} itemTitle={(block, index) => block.title || `${block.type} block ${index + 1}`} renderItem={({ item, update }) => <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><TextField label={t("announcements.dialog.create.typeLabel")} value={item.type} onChange={(type) => update({ type: (["text", "image", "video", "link"].includes(type) ? type : "text") as CompanyContentBlock["type"] })} help={t("pages.comp.publicSite.companyPagesEditor.textImageVideoOrLink")} /><TextField label={t("maintenance.filters.options.title")} value={item.title} onChange={(title) => update({ title })} /></div><TextAreaField label={t("tenants.applicationForm.preferredContact.text")} rows={3} value={item.body} onChange={(body) => update({ body })} />{item.type === "image" ? <ImageField label={t("pages.comp.publicSite.companyPagesEditor.imageUrl")} value={item.src} onChange={(src) => update({ src })} /> : <TextField label={item.type === "video" ? "Video URL" : "Media URL"} value={item.src} onChange={(src) => update({ src })} />}{item.type === "link" && <TextField label={t("pages.comp.publicSite.companyPagesEditor.linkAddress")} value={item.href} onChange={(href) => update({ href })} />}</div>} />
    </EditorSection>;
  })}</EditorPage>;
}
