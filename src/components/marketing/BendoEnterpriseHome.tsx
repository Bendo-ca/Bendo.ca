import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { FaqSection } from "@/components/landing/FaqSection";
import { publicSiteIcon, type PublicSiteConfig } from "@/lib/public-site/content";

/** Homepage sections use the existing public-site editor's persisted content. */
export default function BendoEnterpriseHome({ content, contactLabel, signInLabel, navLinks, language }: { content: PublicSiteConfig["home"]; contactLabel: string; signInLabel: string; navLinks: PublicSiteConfig["nav"]["links"]; language: string }) {
  const { hero, features, howItWorks, faq } = content;
  const fr = language === "fr";
  const sectors = [
    { title: fr ? "Résidentiel" : "Residential", image: "/landing/listing-1.jpg", available: true },
    { title: fr ? "Commercial" : "Commercial", image: "/landing/toronto-skyline.jpg" },
    { title: fr ? "Résidences pour aînés" : "Senior Living", image: "/landing/community-courtyard.png" },
    { title: fr ? "Logement étudiant" : "Student Housing", image: "/landing/listing-2.jpg" },
    { title: fr ? "Copropriétés" : "Condominiums", image: "/landing/vancouver-downtown-skyline.jpg" },
    { title: fr ? "Industriel" : "Industrial", image: "/landing/investors-office-growth.png" },
    { title: fr ? "Entreposage libre-service" : "Self-Storage", image: "/landing/listing-3.jpg" },
    { title: fr ? "Hôtellerie" : "Hospitality", image: "/landing/hero-landscape.png" },
  ];
  return <main className="bg-white text-slate-950">
    <header className="relative z-20 bg-white"><div className="mx-auto flex h-[72px] max-w-[1440px] items-center gap-6 px-6 sm:px-10"><Link href="/" className="mr-auto shrink-0"><Image src="/landing/bendo-header-logo.png" alt="Bendo" width={154} height={42} className="h-8 w-auto" /></Link><nav className="hidden items-center gap-8 lg:flex">{navLinks.map((link, index) => <Link key={index} href={link.href} className="text-sm font-semibold text-black hover:text-blue-600">{link.label}</Link>)}</nav><div className="flex items-center gap-2 sm:gap-3"><LanguageSwitcher className="hidden sm:inline-flex" /><Link href="/auth/signin" className="rounded-full bg-slate-100 px-5 py-3 text-sm font-semibold text-black">{signInLabel}</Link><Link href="/contact" className="hidden rounded-full bg-green-600 px-5 py-3 text-sm font-semibold text-white sm:inline-flex">{contactLabel}</Link></div></div></header>
    <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#eaf2ff_0%,#fff_72%)] px-6 pb-16 pt-16 sm:pt-20">
      <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
        <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">{hero.title}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">{hero.subtitle}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3"><Link className="rounded-full bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700" href="/contact">{contactLabel}</Link><Link className="rounded-full bg-slate-100 px-6 py-3 font-semibold hover:bg-slate-200" href="/auth/signin">{signInLabel}</Link></div>
      </div>
      {hero.image && <div className="relative mx-auto mt-12 aspect-[16/9] w-full max-w-[1100px] overflow-hidden rounded-2xl bg-white shadow-[0_20px_70px_rgba(35,83,160,0.14)] sm:mt-16"><Image src={hero.image} alt={fr ? "Aperçu du tableau de bord Bendo" : "Preview of the Bendo dashboard"} fill priority sizes="(min-width: 1100px) 1100px, 100vw" className="object-contain object-top" /></div>}
    </section>
    <span id="features" />
    <span id="how-it-works" />
    <section className="mx-auto max-w-[1160px] px-6 pb-24 pt-8 sm:pb-32"><div className="flex flex-wrap items-center justify-between gap-6"><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{fr ? "Conçu pour les équipes immobilières" : "Built for real estate teams"}</h2><Link href="/contact" className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">{contactLabel}</Link></div><p className="mt-4 text-sm text-slate-500">{fr ? "Marques fictives à titre d’exemple" : "Illustrative sample brands"}</p><div className="mt-12 grid grid-cols-2 items-center gap-8 text-center text-xl font-bold tracking-tight text-slate-700 sm:grid-cols-3 lg:grid-cols-6">{["NORTHFIELD", "HARBOR & CO.", "AURORA", "FIELDSTONE", "SUMMIT", "MERIDIAN"].map((brand) => <span key={brand}>{brand}</span>)}</div></section>
    <section className="mx-auto max-w-[1160px] px-6 py-16 sm:py-24">
      <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">{fr ? "Types de propriétés" : "Property types"}</h2>
      <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {sectors.map((sector) => <article key={sector.title} className="min-w-0">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100">
            <Image src={sector.image} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
            <h3 className="absolute bottom-5 left-5 right-5 text-xl font-semibold leading-tight text-white">{sector.title}</h3>
          </div>
          <span className="mt-3 inline-flex rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">{sector.available ? (fr ? "Disponible" : "Available") : (fr ? "À venir" : "Coming soon")}</span>
        </article>)}
      </div>
    </section>
    {howItWorks.steps.length > 0 && <section className="mx-auto grid max-w-[1160px] items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28">
      <div>
        <p className="text-sm font-semibold text-slate-900">{howItWorks.eyebrow}</p>
        <h2 className="mt-3 max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">{howItWorks.heading}</h2>
        <ol className="mt-8 space-y-6">{howItWorks.steps.map((step, index) => <li key={index} className="flex items-start gap-4"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">{step.num || index + 1}</span><div><h3 className="font-semibold">{step.title}</h3><p className="mt-1 text-sm leading-relaxed text-slate-600">{step.body}</p></div></li>)}</ol>
        <Link href="/contact" className="mt-9 inline-flex rounded-full bg-green-600 px-6 py-3 text-sm font-semibold text-white hover:bg-green-700">{contactLabel}</Link>
      </div>
      {howItWorks.steps[0]?.image && <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-slate-100"><Image src={howItWorks.steps[0].image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" /></div>}
    </section>}
    <section className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 sm:py-20">
      <div className="relative">
        {content.integrations.image && <Image src={content.integrations.image} alt={fr ? "Illustration de l’écosystème d’intégrations envisagé pour Bendo" : "Illustration of Bendo’s proposed integrations ecosystem"} width={1664} height={936} sizes="(min-width: 1440px) 1400px, 100vw" className="h-auto w-full" />}
        <Link href={content.integrations.buttonHref} className="absolute left-[7%] top-[65%] rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-900 shadow-sm hover:bg-slate-100 sm:px-5 sm:py-2.5 sm:text-sm">{content.integrations.buttonLabel}</Link>
      </div>
      <p className="text-center text-sm text-slate-600">{content.integrations.note}</p>
    </section>
    {features.items.length > 0 && <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20">
      <div className="rounded-[28px] bg-[#f3f5fa] px-6 py-16 sm:px-12 lg:px-16">
        <p className="text-center text-sm font-semibold uppercase tracking-wider text-blue-600">{fr ? "Exemples de témoignages" : "Sample testimonials"}</p>
        <h2 className="mx-auto mt-4 max-w-3xl text-center text-3xl font-semibold tracking-tight sm:text-4xl">{fr ? "Pensé pour les équipes immobilières" : "Made for property teams"}</h2>
        <div className="mt-12 grid gap-8 md:grid-cols-3">{features.items.map((item, index) => <article key={index} className="space-y-3"><h3 className="font-semibold text-slate-900">{item.title}</h3><p className="text-sm leading-relaxed text-slate-600">{item.body}</p><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{fr ? "Contenu d’exemple" : "Sample content"}</p></article>)}</div>
        <div className="mt-12 text-center"><Link href="/contact" className="inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100">{contactLabel}</Link></div>
      </div>
    </section>}
    <section className="bg-[radial-gradient(ellipse_at_center,#e6f3ff_0%,#fff_65%)] px-6 py-20 text-center sm:py-28">
      <div className="mx-auto flex max-w-3xl flex-col items-center">
        <div className="relative size-28 overflow-hidden rounded-2xl bg-slate-100"><Image src="/landing/bendo-team.png" alt="" fill sizes="112px" className="object-cover" /></div>
        <h2 className="mt-8 text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">{fr ? "Prêt à simplifier votre gestion immobilière ?" : "Ready to simplify your property management?"}</h2>
        <Link href="/contact" className="mt-8 inline-flex rounded-full bg-green-600 px-6 py-3 text-sm font-semibold text-white hover:bg-green-700">{contactLabel}</Link>
      </div>
    </section>
    <FaqSection heading={faq.heading} eyebrow={faq.eyebrow} categories={faq.categories} />
  </main>;
}
