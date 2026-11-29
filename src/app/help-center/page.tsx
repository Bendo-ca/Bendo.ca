import type { Metadata } from "next";
import { CompanyInfoPage } from "@/components/marketing/CompanyInfoPage";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> { const page = (await getPublicSiteConfig()).companyPages.helpCenter; return { title: page.seo.title, description: page.seo.description }; }
export default async function HelpCenterPage() { return <CompanyInfoPage page={(await getPublicSiteConfig()).companyPages.helpCenter} />; }
