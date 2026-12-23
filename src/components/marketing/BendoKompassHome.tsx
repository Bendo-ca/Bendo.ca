"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BarChart3, Building2, CalendarDays, Check, ChevronDown, ClipboardCheck, ContactRound, FileText, FolderOpen, Menu, MessageCircle, ReceiptText, ShieldCheck, Sparkles, Users, WalletCards, Wrench, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { PublicSiteConfig } from "@/lib/public-site/content";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

const BLUE = "#1a8fe3";
const GREEN = "#4caf50";
const NAVY = "#0d2340";

// Les textes viennent du catalogue de traduction (fichiers home.json de src/locales, clés « home.… ») : ici, seulement la structure.
const PREVIEW_DEFS = [
  { id: "properties", image: "/landing/properties.png" },
  { id: "leases", image: "/landing/leases.png" },
  { id: "invoices", image: "/landing/invoices.png" },
  { id: "financials", image: "/landing/financial-performance.png" },
  { id: "maintenance", image: "/landing/maintenance-requests.png" },
  { id: "inspections", image: "/landing/inspections.png" },
  { id: "chats", image: "/landing/live-chats.png" },
] as const;

const BENEFIT_IDS = ["save", "see", "grow"] as const;

const FALLBACK_FAQ_IDS = ["who", "tenants", "manage", "canada", "start"] as const;

const PRODUCT_DEFS = [
  { id: "listings", icon: Building2, points: 0 },
  { id: "applications", icon: Users, points: 0 },
  { id: "leases", icon: FileText, points: 0 },
  { id: "maintenance", icon: Wrench, points: 0 },
  { id: "communication", icon: MessageCircle, points: 4 },
  { id: "team", icon: ClipboardCheck, points: 4 },
] as const;

// Les noms des produits sont des marques : ils ne se traduisent pas.
const SUITE_DEFS = [
  { id: "pay", name: "Bendo Pay", color: BLUE, icon: WalletCards, points: 4, hasStatus: false },
  { id: "flex", name: "Bendo Flex", color: GREEN, icon: CalendarDays, points: 4, hasStatus: false },
  { id: "verify", name: "Bendo Verify", color: "#f59e0b", icon: ShieldCheck, points: 4, hasStatus: false },
  { id: "passport", name: "Bendo Tenant Passport", color: BLUE, icon: ContactRound, points: 4, hasStatus: false },
  { id: "score", name: "Bendo Score", color: GREEN, icon: BarChart3, points: 4, hasStatus: true },
  { id: "casefile", name: "Bendo Casefile", color: "#f59e0b", icon: FolderOpen, points: 4, hasStatus: false },
] as const;

/** Cartes et blocs qui n'existent que si la vitrine publique (annonces, candidatures) est allumée. */
const MARKETPLACE_PRODUCT_IDS = new Set<string>(["listings", "applications"]);
const MARKETPLACE_SUITE_IDS = new Set<string>(["passport"]);

type BendoKompassHomeProps = {
  /** Public-site CMS content rendered by the live homepage. */
  content?: Pick<PublicSiteConfig["home"], "hero" | "faq">;
  /** MARKETPLACE_ENABLED côté serveur. Éteint par défaut : la page présente le logiciel de gestion seulement. */
  marketplace?: boolean;
};

export default function BendoKompassHome({ content, marketplace = false }: BendoKompassHomeProps) {
  const { t } = useLocalizationContext();
  const numbered = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  const operatingPreviews = PREVIEW_DEFS.map((def) => ({
    id: def.id,
    label: t(`home.preview.${def.id}.label`),
    eyebrow: t(`home.preview.${def.id}.eyebrow`),
    title: t(`home.preview.${def.id}.title`),
    description: t(`home.preview.${def.id}.description`),
    points: numbered(3).map((n) => t(`home.preview.${def.id}.point${n}`)),
    image: def.image,
    alt: t(`home.preview.${def.id}.alt`),
  }));
  const benefits = BENEFIT_IDS.map((id) => [t(`home.benefit.${id}.title`), t(`home.benefit.${id}.body`)]);
  const faqs = FALLBACK_FAQ_IDS.map((id) => [t(`home.fallbackFaq.${id}.q`), t(`home.fallbackFaq.${id}.a`)] as [string, string]);
  const visibleProducts = PRODUCT_DEFS.filter((def) => marketplace || !MARKETPLACE_PRODUCT_IDS.has(def.id)).map((def) => ({
    id: def.id,
    icon: def.icon,
    title: t(`home.product.${def.id}.title`),
    description: t(`home.product.${def.id}.description`),
    points: def.points ? numbered(def.points).map((n) => t(`home.product.${def.id}.point${n}`)) : undefined,
  }));
  const visibleSuites = SUITE_DEFS.filter((def) => marketplace || !MARKETPLACE_SUITE_IDS.has(def.id)).map((def) => ({
    id: def.id,
    name: def.name,
    color: def.color,
    icon: def.icon,
    description: t(`home.suite.${def.id}.description`),
    points: numbered(def.points).map((n) => t(`home.suite.${def.id}.point${n}`)),
    status: def.hasStatus ? t(`home.suite.${def.id}.status`) : undefined,
  }));
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePreview, setActivePreview] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null);
  const expandedPreview = operatingPreviews.find((preview) => preview.id === expandedPreviewId) ?? null;
  const setExpandedPreview = (preview: { id: string } | null) => setExpandedPreviewId(preview ? preview.id : null);
  // Fast Refresh preserves component state while the tab list changes. Clamp
  // the saved index so removing a tab can never leave the preview undefined.
  const safeActivePreview = Math.min(activePreview, operatingPreviews.length - 1);
  const activeOperatingPreview = operatingPreviews[safeActivePreview];
  const hero = content?.hero;
  const managedFaqs = content?.faq.categories.flatMap((category) =>
    category.items.map((item) => [item.q, item.a] as [string, string])
  );
  const displayedFaqs = managedFaqs?.length ? managedFaqs : faqs;

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpandedPreview(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  return (
    <main className="overflow-hidden bg-white text-[#0d2340]">
      <section className="relative min-h-[720px] bg-[#e8f7f5] px-4 pb-0 pt-5 sm:px-6 lg:px-10">
        <Image
          src="/landing/hero-riverside-homes.png"
          alt={t("home.hero.imageAlt")}
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-70"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[38%] bg-gradient-to-b from-transparent via-[#c7f2f2]/55 to-[#0d9ed5]" aria-hidden="true" />
        <nav className="relative z-20 mx-auto flex max-w-6xl items-center justify-between rounded-full bg-white px-4 py-3 shadow-[0_10px_30px_rgba(13,35,64,0.12)] sm:px-6">
          <Link href="/" aria-label={t("home.nav.homeAria")} className="flex items-center">
            <Image src="/landing/bendo-header-logo.png" alt="Bendo" width={154} height={42} className="h-8 w-auto object-contain" />
          </Link>
          <div className="hidden items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.06em] lg:flex">
            <a href="#products" className="inline-flex items-center gap-1 hover:text-[#1a8fe3]">{t("home.nav.products")} <ChevronDown className="size-3" /></a>
            <a href="#how-it-works" className="hover:text-[#1a8fe3]">{t("home.nav.howItWorks")}</a>
            <a href="#for-you" className="hover:text-[#1a8fe3]">{t("home.nav.forYou")}</a>
            <a href="#why-bendo" className="hover:text-[#1a8fe3]">{t("home.nav.why")}</a>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <LanguageSwitcher />
            <Link href="/auth/signin" className="text-xs font-bold hover:text-[#1a8fe3]">{t("home.nav.signIn")}</Link>
            <Link href="/auth/signup" className="rounded-full px-4 py-2 text-xs font-bold text-white transition hover:brightness-95" style={{ backgroundColor: BLUE }}>{t("home.nav.getStarted")} <ArrowRight className="ml-1 inline size-3" /></Link>
          </div>
          <button type="button" className="grid size-9 place-items-center rounded-full bg-[#eaf6fd] lg:hidden" aria-label={t("home.nav.openNavigation")} onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </nav>

        {menuOpen && (
          <div className="relative z-20 mx-auto mt-3 max-w-6xl rounded-3xl bg-white p-5 shadow-xl lg:hidden">
            <div className="grid gap-4 text-sm font-semibold">
              <a href="#products" onClick={() => setMenuOpen(false)}>{t("home.nav.products")}</a>
              <a href="#how-it-works" onClick={() => setMenuOpen(false)}>{t("home.nav.howItWorks")}</a>
              <a href="#for-you" onClick={() => setMenuOpen(false)}>{t("home.nav.forYou")}</a>
              <Link href="/auth/signin" onClick={() => setMenuOpen(false)}>{t("home.nav.signIn")}</Link>
              <LanguageSwitcher className="w-fit sm:hidden" />
            </div>
          </div>
        )}

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pb-12 pt-20 text-center sm:pt-24">
          <p className="mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0d2340]/75"><Sparkles className="size-4" style={{ color: GREEN }} /> {t("home.hero.badge")}</p>
          <h1 className="max-w-3xl text-4xl font-medium leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">{hero?.title || t("home.hero.defaultTitle")}</h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-[#0d2340]/75 sm:text-lg">{hero?.subtitle || t("home.hero.defaultSubtitle")}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={marketplace ? "#intelligence" : "#products"} className="rounded-full px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#1a8fe3]/25" style={{ backgroundColor: BLUE }}>{t("home.hero.explore")} <ArrowRight className="ml-1 inline size-4" /></a>
            {marketplace && <Link href="/properties" className="rounded-full border border-[#0d2340]/20 bg-white/80 px-6 py-3 text-sm font-bold backdrop-blur hover:bg-white">{t("home.hero.browse")}</Link>}
          </div>
        </div>

        <div className="relative z-10 mx-auto mt-2 max-w-7xl overflow-hidden rounded-t-[2rem] border-[18px] border-white/75 bg-[#eff8fc] p-2 pb-0 shadow-[0_25px_80px_rgba(13,35,64,0.24)] sm:rounded-t-[2.5rem] sm:p-4 sm:pb-0">
          <Image src="/landing/manager-dashboard-hero-latest.png" alt={t("home.hero.dashboardAlt")} width={1600} height={768} className="h-auto w-full rounded-t-[1.25rem] object-contain object-top" />
        </div>
      </section>

      <section id="how-it-works" className="relative -mt-px bg-[#1a8fe3] px-6 pb-40 pt-24 text-white sm:px-10 lg:pb-48 lg:pt-32">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-[#1a8fe3] to-[#f4f9fc] lg:h-48" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-[0.16em] text-white/85">{t("home.os.eyebrow")}</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-center text-3xl font-medium leading-tight sm:text-5xl">{t("home.os.title")}</h2>
          <div className="mx-auto mt-16 max-w-6xl overflow-hidden rounded-3xl border border-white/70 bg-white/90 p-5 text-[#0d2340] shadow-[0_24px_70px_rgba(6,51,104,0.24)] backdrop-blur-sm sm:p-8">
            <div className="flex overflow-x-auto border-b border-[#0d2340]/25">
              {operatingPreviews.map((preview, index) => (
                <button key={preview.label} type="button" onClick={() => setActivePreview(index)} className={`shrink-0 border-b-2 border-r border-[#0d2340]/15 px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.08em] transition last:border-r-0 ${safeActivePreview === index ? "border-[#1a8fe3] text-[#0d2340]" : "border-b-transparent text-[#0d2340]/55 hover:text-[#0d2340]"}`}>
                  {preview.label}
                </button>
              ))}
            </div>
            <div className="grid items-center gap-8 pt-8 lg:grid-cols-[0.68fr_1.52fr] lg:gap-12">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: GREEN }}>{activeOperatingPreview.eyebrow}</p>
                <h3 className="mt-4 max-w-md text-3xl font-medium leading-tight sm:text-4xl">{activeOperatingPreview.title}</h3>
                <p className="mt-5 max-w-md text-sm leading-6 text-[#0d2340]/70">{activeOperatingPreview.description}</p>
                <ul className="mt-7 grid gap-3 text-sm leading-5 text-[#0d2340]/85">
                  {activeOperatingPreview.points.map((point) => <li key={point} className="flex gap-3"><span className="mt-1 grid size-4 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: GREEN }}><Check className="size-2.5" strokeWidth={3} /></span>{point}</li>)}
                </ul>
                <a href="#products" className="mt-8 inline-flex items-center gap-2 rounded-sm border border-[#0d2340]/35 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.05em] transition hover:bg-white">{t("home.os.explore", { label: activeOperatingPreview.label })} <ArrowRight className="size-3.5" /></a>
              </div>
              <div className="overflow-hidden rounded-2xl bg-white p-2 shadow-[0_12px_35px_rgba(13,35,64,0.14)] transition-transform duration-500 sm:p-3 lg:origin-right lg:[transform:perspective(1400px)_rotateY(-7deg)_rotateX(1deg)] lg:shadow-[22px_20px_42px_rgba(13,35,64,0.22)]">
                <button type="button" onClick={() => setExpandedPreview(activeOperatingPreview)} className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1a8fe3]" aria-label={t("home.os.openFull", { label: activeOperatingPreview.label })}>
                  <Image src={activeOperatingPreview.image} alt={activeOperatingPreview.alt} width={1600} height={1013} quality={100} className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.015]" />
                  <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#0d2340]/80 px-3 py-1.5 text-xs font-bold text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{t("home.os.enlarge")}</span>
                </button>
              </div>
            </div>
          </div>
          <div className="mx-auto mt-16 grid max-w-4xl gap-7 border-t border-white/25 pt-9 text-center sm:grid-cols-3">
            {benefits.map(([title, body]) => <div key={title}><p className="text-xl font-medium text-white">{title}</p><p className="mx-auto mt-2 max-w-[14rem] text-sm leading-6 text-white/80">{body}</p></div>)}
          </div>
        </div>
      </section>

      <section id="products" className="scroll-mt-8 bg-[#f4f9fc] px-6 pb-24 pt-12 sm:px-10 lg:pb-32 lg:pt-16">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: BLUE }}>{t("home.products.eyebrow")}</p>
              <h2 className="mt-4 text-3xl font-medium leading-tight sm:text-5xl">{t("home.products.title")}</h2>
            </div>
            <p className="max-w-2xl text-base leading-7 text-[#0d2340]/70">{t("home.products.intro")}</p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleProducts.map(({ id, title, description, icon: Icon, points }, index) => (
              <article key={id} className={`group rounded-2xl border border-[#0d2340]/10 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-[#1a8fe3]/35 hover:shadow-[0_16px_38px_rgba(13,35,64,0.1)] ${points ? "min-h-[285px]" : "min-h-[235px]"}`}>
                <div className="flex items-start justify-between"><span className="grid size-11 place-items-center rounded-xl bg-[#eaf6fd]" style={{ color: index % 3 === 1 ? GREEN : BLUE }}><Icon className="size-5" /></span><span className="text-xs font-semibold text-[#0d2340]/30">0{index + 1}</span></div>
                <h3 className={`mt-9 text-lg font-bold tracking-[-0.02em] ${points ? "min-h-[48px]" : ""}`}>{title}</h3>
                <p className={`mt-3 text-sm leading-6 text-[#0d2340]/65 ${points ? "min-h-[120px]" : ""}`}>{description}</p>
                {points && <ul className="mt-5 grid gap-2 text-sm leading-5 text-[#0d2340]/65">{points.map((point) => <li key={point} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: index % 3 === 1 ? GREEN : BLUE }} />{point}</li>)}</ul>}
              </article>
            ))}
            {visibleSuites.map(({ id, name, color, icon: Icon, description, points, status }, index) => (
              <article key={id} className="group min-h-[309px] rounded-2xl border border-[#0d2340]/10 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-[#1a8fe3]/35 hover:shadow-[0_16px_38px_rgba(13,35,64,0.1)]">
                <div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-xl bg-[#eaf6fd]" style={{ color }}><Icon className="size-5" /></span>{status ? <span className="rounded-full bg-[#eaf6fd] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[#0d2340]/60">{status}</span> : <span className="text-xs font-semibold text-[#0d2340]/30">{String(visibleProducts.length + index + 1).padStart(2, "0")}</span>}</div>
                <h3 className="mt-9 min-h-[48px] text-lg font-bold tracking-[-0.02em]">{name}</h3>
                <p className="mt-3 min-h-[120px] text-sm leading-6 text-[#0d2340]/65">{description}</p>
                <ul className="mt-5 grid gap-2 text-sm leading-5 text-[#0d2340]/65">{points.map((point) => <li key={point} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />{point}</li>)}</ul>
              </article>
            ))}
          </div>

        </div>
      </section>

      <section id="for-you" className="relative px-6 py-24 sm:px-10 lg:py-32">
        <Image src="/landing/community-courtyard.png" alt={t("home.forYou.imageAlt")} fill sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[#0d2340]/45" />
        <div className="relative mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8bd2ff]">{t("home.forYou.eyebrow")}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-medium leading-tight text-white sm:text-5xl">{t("home.forYou.title")}</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              ["owners", t("home.forYou.owners"), t("home.forYou.ownersBody")],
              ["managers", t("home.forYou.managers"), t("home.forYou.managersBody")],
              ["tenants", t("home.forYou.tenants"), marketplace ? t("home.forYou.tenantsBodyMarketplace") : t("home.forYou.tenantsBody")],
            ].map(([id, role, body], index) => <article key={id} className="rounded-2xl bg-white/95 p-6 shadow-xl"><p className="text-lg font-bold" style={{ color: index === 1 ? GREEN : BLUE }}>{role}</p><p className="mt-3 text-sm leading-6 text-[#0d2340]/75">{body}</p></article>)}
          </div>
        </div>
      </section>

      {marketplace && (
      <section id="intelligence" className="relative overflow-hidden bg-[#f7fafc] px-5 pb-36 pt-20 sm:px-8 lg:pb-44 lg:px-12">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-[#f7fafc] to-[#4caf50] lg:h-48" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: BLUE }}>{t("home.intelligence.eyebrow")}</p>
              <h2 className="mt-4 max-w-xl text-3xl font-medium leading-tight sm:text-5xl">{t("home.intelligence.title")}</h2>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#0d2340]/70">{t("home.intelligence.body")}</p>
            </div>
            <div className="flex items-end justify-center overflow-hidden rounded-3xl bg-gradient-to-b from-[#dff6ff] to-white px-3 pt-8 shadow-[0_18px_45px_rgba(0,0,0,0.24)] sm:px-7 sm:pt-12"><Image src="/landing/bendo-why-mockup-20260831-v3.png" alt={t("home.intelligence.imageAlt")} width={1792} height={1024} className="h-auto w-full max-w-2xl" /></div>
          </div>
        </div>
      </section>
      )}

      <section id="why-bendo" className="-mt-px bg-[#4caf50] px-6 pb-24 pt-12 text-white sm:px-10 lg:pb-32 lg:pt-16">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#d4f5c2]">{content?.faq.eyebrow || t("home.faq.eyebrow")}</p>
            <h2 className="mt-4 text-3xl font-medium leading-tight sm:text-5xl">{content?.faq.heading || t("home.faq.title")}</h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/70">{t("home.faq.intro")}</p>
          </div>
          <div className="mx-auto mt-14 max-w-3xl divide-y divide-white/15 rounded-2xl border border-white/15 bg-white/5 px-6 sm:px-8">
            {displayedFaqs.map(([question, answer], index) => {
              const isOpen = openFaq === index;
              return (
                <div key={question}>
                  <button type="button" onClick={() => setOpenFaq(isOpen ? -1 : index)} className="flex w-full items-center justify-between gap-6 py-6 text-left text-base font-bold sm:text-lg">
                    {question}
                    <ChevronDown className={`size-5 shrink-0 text-[#d4f5c2] transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen && <p className="max-w-2xl pb-6 text-sm leading-7 text-white/70 sm:text-base">{answer}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {expandedPreview && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#06192e]/85 p-4 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label={t("home.os.fullPreview", { label: expandedPreview.label })} onMouseDown={() => setExpandedPreview(null)}>
          <div className="relative flex max-h-full w-full max-w-7xl items-center justify-center" onMouseDown={(event) => event.stopPropagation()}>
            <Image src={expandedPreview.image} alt={expandedPreview.alt} width={2400} height={1519} quality={100} className="max-h-[88vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl" />
            <button type="button" onClick={() => setExpandedPreview(null)} className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white text-[#0d2340] shadow-lg transition hover:bg-[#eaf6fd] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" aria-label={t("home.os.closePreview")}><X className="size-5" /></button>
          </div>
        </div>
      )}
    </main>
  );
}
