import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CompanyInfoPage } from "@/components/marketing/CompanyInfoPage";
import type { CompanyPageSlug } from "@/lib/public-site/content";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";

const PUBLIC_INFORMATION_ROUTES: Record<string, CompanyPageSlug> = {
  investors: "investors",
  "ai-data": "aiData",
  "esg-impact": "esgImpact",
  "defi-world": "defiWorld",
  insights: "insights",
  "rental-market-reports": "rentalMarketReports",
  "landlord-guides": "landlordGuides",
  "tenant-guides": "tenantGuides",
  "leasing-agent-guides": "leasingAgentGuides",
  "system-status": "systemStatus",
  "privacy-policy": "privacyPolicy",
  "terms-of-service": "termsOfService",
  "payment-terms": "paymentTerms",
  "cookie-policy": "cookiePolicy",
  "security-trust-centre": "securityTrustCentre",
  accessibility: "accessibility",
  "quebec-tal-legal-information": "quebecTalLegalInformation",
};

async function getPage(slug: string) {
  const key = PUBLIC_INFORMATION_ROUTES[slug];
  if (!key) notFound();
  return (await getPublicSiteConfig()).companyPages[key];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const page = await getPage((await params).slug);
  return { title: page.seo.title, description: page.seo.description };
}

export default async function PublicInformationPage({ params }: { params: Promise<{ slug: string }> }) {
  return <CompanyInfoPage page={await getPage((await params).slug)} />;
}
