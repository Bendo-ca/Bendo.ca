import { localizeSections } from "@/lib/public-site/home-sections";
import Image from "next/image";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { EnterpriseFaq } from "@/components/marketing/EnterpriseFaq";
import { Pricing } from "./Pricing";
import { BendoAI } from "./BendoAI";
import { DashboardCarousel } from "./DashboardCarousel";
import type { PublicSiteConfig } from "@/lib/public-site/content";
import { Core, ESG, Industries, Portfolio } from "./EnterpriseProducts";
import { FlexRent } from "./FlexRent";
import { EnterpriseTrust, DemoCTA } from "./EnterpriseTrust";

/** Homepage sections use the existing public-site editor's persisted content. */
export default function BendoEnterpriseHome({
  content,
  contactLabel,
  signInLabel,
  navLinks,
  language,
}: {
  content: PublicSiteConfig["home"];
  contactLabel: string;
  signInLabel: string;
  navLinks: PublicSiteConfig["nav"]["links"];
  language: string;
}) {
  const { hero, howItWorks, faq } = content;
  const fr = language === "fr";
  const sections = content.sections;
  const copy = localizeSections(sections, fr);
  const hiddenLinks = Object.entries({
    "#features": sections.core.enabled,
    "#how-it-works": sections.propertyTypes.enabled,
    "#integrations": sections.integrations.enabled,
    "#pricing": sections.pricing.enabled,
    "#stakeholders": sections.stakeholders.enabled,
    "#faq": sections.faq.enabled,
    "#portfolio": sections.portfolio.enabled,
    "#esg": sections.esg.enabled,
    "#bendo-ai": sections.ai.enabled,
    "#flex-rent": sections.flexRent.enabled,
  })
    .filter(([, visible]) => !visible)
    .map(([href]) => href);
  const sectors = [
    {
      title: copy.propertyTypes.residential,
      image: copy.propertyTypes.residentialImage,
      available: true,
    },
    {
      title: copy.propertyTypes.commercial,
      image: copy.propertyTypes.commercialImage,
    },
    {
      title: copy.propertyTypes.seniorLiving,
      image: copy.propertyTypes.seniorLivingImage,
    },
    {
      title: copy.propertyTypes.studentHousing,
      image: copy.propertyTypes.studentHousingImage,
    },
    {
      title: copy.propertyTypes.condominiums,
      image: copy.propertyTypes.condominiumsImage,
    },
    {
      title: copy.propertyTypes.industrial,
      image: copy.propertyTypes.industrialImage,
    },
    {
      title: copy.propertyTypes.selfStorage,
      image: copy.propertyTypes.selfStorageImage,
    },
    {
      title: copy.propertyTypes.hospitality,
      image: copy.propertyTypes.hospitalityImage,
    },
  ];
  return (
    <main className="bg-white text-slate-950">
      <header className="relative z-20 bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center gap-6 px-6 sm:px-10">
          <Link href="/" className="mr-auto shrink-0">
            <Image
              src="/landing/bendo-header-logo.png"
              alt="Bendo"
              width={154}
              height={42}
              className="h-8 w-auto"
            />
          </Link>
          <nav className="hidden items-center gap-8 lg:flex">
            {navLinks
              .filter(
                ({ href }) => !hiddenLinks.includes(href.replace(/^\//, "")),
              )
              .map((link, index) => (
                <Link
                  key={index}
                  href={link.href}
                  className="text-sm font-semibold text-black hover:text-blue-600"
                >
                  {link.label}
                </Link>
              ))}
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher className="hidden sm:inline-flex" />
            <Link
              href="/auth/signin"
              className="rounded-full bg-slate-100 px-5 py-3 text-sm font-semibold text-black"
            >
              {signInLabel}
            </Link>
            <Link
              href="/contact"
              className="hidden rounded-full bg-green-600 px-5 py-3 text-sm font-semibold text-white sm:inline-flex"
            >
              {contactLabel}
            </Link>
          </div>
        </div>
      </header>
      {sections.hero.enabled && (
        <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#eaf2ff_0%,#fff_72%)] px-6 pb-16 pt-16 sm:pt-20">
          <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
            <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {hero.title}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
              {hero.subtitle}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                className="rounded-full bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700"
                href="/contact"
              >
                {contactLabel}
              </Link>
              <Link
                className="rounded-full bg-slate-100 px-6 py-3 font-semibold hover:bg-slate-200"
                href="/auth/signin"
              >
                {signInLabel}
              </Link>
            </div>
          </div>
          {hero.image && sections.carousel.enabled && (
            <DashboardCarousel
              dashboard={hero.image}
              fr={fr}
              copy={copy.carousel}
            />
          )}
        </section>
      )}
      {sections.industries.enabled && <Industries copy={copy.industries} />}
      {sections.propertyTypes.enabled && (
        <section
          id="how-it-works"
          className="mx-auto max-w-[1160px] px-6 pt-16 sm:pt-20"
        >
          <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            {copy.propertyTypes.heading}
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {sectors.map((sector) => (
              <article key={sector.title} className="min-w-0">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100">
                  <Image
                    src={sector.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                  <h3 className="absolute bottom-5 left-5 right-5 text-xl font-semibold leading-tight text-white">
                    {sector.title}
                  </h3>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {sections.core.enabled && <Core fr={fr} copy={copy.core} />}
      {sections.portfolio.enabled && (
        <Portfolio fr={fr} copy={copy.portfolio} />
      )}
      {sections.flexRent.enabled && <FlexRent fr={fr} copy={copy.flexRent} />}
      {sections.ai.enabled && <BendoAI copy={copy.ai} />}
      {sections.esg.enabled && <ESG fr={fr} copy={copy.esg} />}
      {sections.integrations.enabled && (
        <section
          id="integrations"
          className="mx-auto max-w-[1160px] px-6 py-12 sm:py-20"
        >
          <div className="grid items-center gap-10 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0879e9] to-[#009ff5] px-6 py-12 text-white sm:px-12 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-8 lg:px-16">
            <div>
              <h2 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
                {content.integrations.heading}
              </h2>
              <p className="mt-6 max-w-lg text-lg leading-relaxed sm:text-2xl">
                {content.integrations.description}
              </p>
              <Link
                href={content.integrations.buttonHref}
                className="mt-8 inline-flex min-h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
              >
                {content.integrations.buttonLabel}
              </Link>
            </div>
            <div className="min-w-0">
              <p className="mb-6 text-center text-sm font-semibold uppercase tracking-[0.3em]">
                {content.integrations.eyebrow}
              </p>
              {content.integrations.networkImage && (
                <Image
                  src={content.integrations.networkImage}
                  alt={
                    fr
                      ? "Illustration du réseau d’intégrations de Bendo"
                      : "Illustration of Bendo’s integrations network"
                  }
                  width={1616}
                  height={978}
                  sizes="(min-width: 1024px) 55vw, 100vw"
                  draggable={false}
                  className="h-auto w-full select-none"
                />
              )}
            </div>
          </div>
        </section>
      )}
      <EnterpriseTrust copy={copy} sections={sections} />
      {sections.pricing.enabled && (
        <Pricing
          fr={fr}
          copy={copy.pricing}
          calculator={copy.calculator}
          comparison={copy.comparison}
          services={copy.services}
          sections={{
            calculator: sections.calculator.enabled,
            services: sections.services.enabled,
            comparison: sections.comparison.enabled,
          }}
        />
      )}
      {sections.about.enabled && howItWorks.steps.length > 0 && (
        <section className="mx-auto grid max-w-[1160px] items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:gap-20 lg:py-28">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {howItWorks.eyebrow}
            </p>
            <h2 className="mt-3 max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              {howItWorks.heading}
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-slate-600">
              {howItWorks.description}
            </p>
            <ul className="mt-8 space-y-6">
              {howItWorks.steps.map((step, index) => (
                <li key={index}>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {step.body}
                  </p>
                </li>
              ))}
            </ul>
            <Link
              href={howItWorks.buttonHref}
              className="mt-9 inline-flex rounded-full bg-green-600 px-6 py-3 text-sm font-semibold text-white hover:bg-green-700"
            >
              {howItWorks.buttonLabel} →
            </Link>
          </div>
          {howItWorks.steps[0]?.image && (
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-slate-100">
              <Image
                src={howItWorks.steps[0].image}
                alt=""
                fill
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
          )}
        </section>
      )}
      {sections.faq.enabled && (
        <EnterpriseFaq heading={faq.heading} categories={faq.categories} />
      )}
      {sections.demo.enabled && <DemoCTA copy={copy.demo} />}
    </main>
  );
}
