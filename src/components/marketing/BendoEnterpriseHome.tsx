import Image from "next/image";
import Link from "next/link";
import { MarketingHeader } from "@/components/landing/site-chrome";
import { FaqSection } from "@/components/landing/FaqSection";
import { publicSiteIcon, type PublicSiteConfig } from "@/lib/public-site/content";

/** Homepage sections use the existing public-site editor's persisted content. */
export default function BendoEnterpriseHome({ content, contactLabel, signInLabel }: { content: PublicSiteConfig["home"]; contactLabel: string; signInLabel: string }) {
  const { hero, features, howItWorks, faq } = content;
  return <main className="bg-white text-slate-950">
    <MarketingHeader />
    <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:py-28">
      <div className="space-y-6"><h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">{hero.title}</h1><p className="max-w-xl text-lg leading-relaxed text-slate-600">{hero.subtitle}</p><div className="flex flex-wrap gap-3"><Link className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700" href="/contact">{contactLabel}</Link><Link className="rounded-full bg-slate-100 px-6 py-3 font-semibold hover:bg-slate-200" href="/auth/signin">{signInLabel}</Link></div></div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-100">{hero.image && <Image src={hero.image} alt="" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />}</div>
    </section>
    {features.items.length > 0 && <section className="mx-auto max-w-7xl px-6 py-16"><div className="grid gap-6 md:grid-cols-3">{features.items.map((item, index) => { const Icon = publicSiteIcon(item.icon); return <article key={index} className="rounded-3xl bg-slate-50 p-8"><Icon className="mb-6 size-8 text-blue-600" /><h2 className="text-2xl font-semibold">{item.title}</h2><p className="mt-3 leading-relaxed text-slate-600">{item.body}</p></article>; })}</div></section>}
    {howItWorks.steps.length > 0 && <section className="mx-auto max-w-7xl px-6 py-20"><p className="text-sm font-semibold uppercase tracking-wider text-blue-600">{howItWorks.eyebrow}</p><h2 className="mt-3 text-4xl font-semibold tracking-tight">{howItWorks.heading}</h2><div className="mt-10 grid gap-8 md:grid-cols-3">{howItWorks.steps.map((step, index) => <article key={index} className="space-y-4">{step.image && <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-100"><Image src={step.image} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover" /></div>}<h3 className="text-2xl font-semibold">{step.title}</h3><p className="leading-relaxed text-slate-600">{step.body}</p></article>)}</div></section>}
    <FaqSection heading={faq.heading} eyebrow={faq.eyebrow} categories={faq.categories} />
  </main>;
}
