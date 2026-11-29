import type { Metadata } from "next";
import { CareersPage } from "@/components/marketing/CareersPage";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";
import { cn } from "@/lib/utils";
import { landingFontVariables } from "@/components/landing/fonts-extra";
import { MarketingFooter, MarketingHeader } from "@/components/landing/site-chrome";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> { const page = (await getPublicSiteConfig()).companyPages.careers; return { title: page.seo.title, description: page.seo.description }; }
export default async function Careers() { return <div className={cn(...landingFontVariables, "min-h-screen bg-mk-canvas text-[#101828] dark:text-[#e8ecf3]")} style={{ fontFamily: "var(--font-inter)" }}><MarketingHeader /><CareersPage /><MarketingFooter /></div>; }
