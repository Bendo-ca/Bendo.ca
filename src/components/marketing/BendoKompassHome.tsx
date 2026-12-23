"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BarChart3, Building2, CalendarDays, Check, ChevronDown, ClipboardCheck, ContactRound, FileText, FolderOpen, Menu, MessageCircle, ReceiptText, ShieldCheck, Sparkles, Users, WalletCards, Wrench, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { PublicSiteConfig } from "@/lib/public-site/content";

const BLUE = "#1a8fe3";
const GREEN = "#4caf50";
const NAVY = "#0d2340";

const operatingPreviews = [
  {
    label: "Properties",
    eyebrow: "Property portfolio",
    title: "Keep every property and unit easy to manage.",
    description: "View availability, occupancy, unit counts, and property details in one organized portfolio workspace.",
    points: ["Find properties and units quickly", "See availability at a glance", "Keep portfolio details current"],
    image: "/landing/properties.png",
    alt: "Bendo properties page",
  },
  {
    label: "Leases",
    eyebrow: "Lease management",
    title: "Stay ahead of every agreement and renewal.",
    description: "Manage active, pending, expiring, and archived leases from one clear, searchable view.",
    points: ["Monitor lease status in real time", "Spot upcoming expirations", "Access agreements by property or tenant"],
    image: "/landing/leases.png",
    alt: "Bendo leases page",
  },
  {
    label: "Invoices",
    eyebrow: "Invoice management",
    title: "Bring every lease-related charge into focus.",
    description: "Create, issue, and follow invoices while keeping payment status and balances visible across your portfolio.",
    points: ["Create and track invoices", "Flag overdue balances early", "Review payments and outstanding amounts"],
    image: "/landing/invoices.png",
    alt: "Bendo invoices page",
  },
  {
    label: "Financials",
    eyebrow: "Financial performance",
    title: "Understand the performance behind your portfolio.",
    description: "Track rent, expenses, operating income, occupancy, and recent activity from one financial view.",
    points: ["Compare income and expenses", "Follow portfolio cash flow", "See financial activity as it happens"],
    image: "/landing/financial-performance.png",
    alt: "Bendo financial performance page",
  },
  {
    label: "Maintenance",
    eyebrow: "Maintenance requests",
    title: "Keep every repair request on track.",
    description: "Receive, prioritize, assign, and follow maintenance work from the first report through to completion.",
    points: ["Surface urgent work immediately", "Assign the right service provider", "Track progress and overdue requests"],
    image: "/landing/maintenance-requests.png",
    alt: "Bendo maintenance requests page",
  },
  {
    label: "Inspections",
    eyebrow: "Property inspections",
    title: "Keep every inspection moving forward.",
    description: "Schedule, assign, and monitor property inspections while keeping status, condition, and action items visible.",
    points: ["Schedule inspections with confidence", "Track work in progress", "Surface items that need attention"],
    image: "/landing/inspections.png",
    alt: "Bendo inspections page",
  },
  {
    label: "Live chats",
    eyebrow: "Resident communication",
    title: "Keep conversations close to the work.",
    description: "Give residents and teams a clear place to share updates, ask questions, and coordinate next steps.",
    points: ["Keep every conversation organized", "Connect messages to active tenancies", "Respond quickly with full context"],
    image: "/landing/live-chats.png",
    alt: "Bendo live chats page",
  },
];

const benefits = [
  ["Save time", "Automate the workflows that keep your portfolio moving."],
  ["See clearly", "One connected view of properties, tenants, and cash flow."],
  ["Grow confidently", "Built for Canadian operators at every stage."],
];

const faqs = [
  ["Who is Bendo for?", "Bendo is built for landlords and property managers who want one connected place to manage properties, leases, residents, payments, and day-to-day operations."],
  ["Can tenants use Bendo too?", "Yes. Your landlord invites you by email, and you can then view your lease and invoices, follow updates, and stay connected with your property team through your own experience."],
  ["What can I manage from Bendo?", "You can manage properties, availability, leases, invoices, financial performance, inspections, maintenance, resident communication, and team administration."],
  ["Does Bendo support Canadian rental operations?", "Yes. Bendo is designed for Canadian rental teams and the workflows they need to manage homes and residents with confidence."],
  ["How do I get started?", "Choose whether you are a landlord, property manager, or tenant, then follow the guided setup steps. You can begin with the tools that matter most to you."],
];

const products = [
  { title: "Listings & lead matching", description: "Publish available homes, organize inquiries, and guide prospective renters to the units that suit them best.", icon: Building2 },
  { title: "Application workflow", description: "Collect applications, set review stages, compare applicants, and move a leasing decision forward with confidence.", icon: Users },
  { title: "Leases & e-signatures", description: "Create compliant agreements, collect signatures, manage renewal dates, and keep lease documents in one place.", icon: FileText },
  { title: "Maintenance coordination", description: "Receive requests, assign the right work, schedule access, and track each repair through completion.", icon: Wrench },
  { title: "Resident communication", description: "Send updates and announcements, keep conversations organized, and give every resident a clear next step.", icon: MessageCircle, points: ["Send property-wide announcements", "Keep resident conversations together", "Share timely updates and reminders", "Track messages that need a response"] },
  { title: "Team administration", description: "Manage user access, permissions, activity logs, company settings, and the controls behind your operation.", icon: ClipboardCheck, points: ["Invite and manage team members", "Set role-based permissions", "Review account activity", "Control company and site settings"] },
];

const productSuites = [
  { name: "Bendo Pay", color: BLUE, icon: WalletCards, description: "A rent-payment hub that gives operators a dependable way to collect, reconcile, and follow up on money due.", points: ["Accept recurring rent payments", "See balances and payment status", "Automate collection reminders", "Reconcile deposits in one place"] },
  { name: "Bendo Flex", color: GREEN, icon: CalendarDays, description: "A practical tool for arranging approved payment plans without losing clarity around what is due and when.", points: ["Set custom due-date schedules", "Split an eligible balance", "Track plan progress", "Keep arrangements accountable"] },
  { name: "Bendo Verify", color: "#f59e0b", icon: ShieldCheck, description: "A dedicated verification layer for validating the key information needed before a tenancy is approved.", points: ["Confirm government-issued ID", "Validate income information", "Run consent-based credit checks", "Store verification outcomes securely"] },
  { name: "Bendo Tenant Passport", color: BLUE, icon: ContactRound, description: "A renter-controlled profile that makes it easier to share a ready-to-review application with a new landlord.", points: ["Share a reusable profile", "Present approved documents", "Add rental references", "Apply with less repetition"] },
  { name: "Bendo Score", color: GREEN, icon: BarChart3, description: "An in-development rental reliability view that turns tenancy signals into a consistent decision-support summary.", points: ["Review payment consistency", "Consider tenancy duration", "Surface unresolved balances", "Compare trends over time"], status: "In development" },
  { name: "Bendo Casefile", color: "#f59e0b", icon: FolderOpen, description: "A protected incident workspace for organizing the facts, files, and actions behind a tenancy issue.", points: ["Build a dated event timeline", "Attach supporting evidence", "Document formal notices", "Prepare a complete case record"] },
];

/** Cartes et blocs qui n'existent que si la vitrine publique (annonces, candidatures) est allumée. */
const MARKETPLACE_PRODUCT_TITLES = new Set(["Listings & lead matching", "Application workflow"]);
const MARKETPLACE_SUITE_NAMES = new Set(["Bendo Tenant Passport"]);

type BendoKompassHomeProps = {
  /** Public-site CMS content rendered by the live homepage. */
  content?: Pick<PublicSiteConfig["home"], "hero" | "faq">;
  /** MARKETPLACE_ENABLED côté serveur. Éteint par défaut : la page présente le logiciel de gestion seulement. */
  marketplace?: boolean;
};

export default function BendoKompassHome({ content, marketplace = false }: BendoKompassHomeProps) {
  const visibleProducts = marketplace ? products : products.filter((product) => !MARKETPLACE_PRODUCT_TITLES.has(product.title));
  const visibleSuites = marketplace ? productSuites : productSuites.filter((suite) => !MARKETPLACE_SUITE_NAMES.has(suite.name));
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePreview, setActivePreview] = useState(0);
  const [openFaq, setOpenFaq] = useState(0);
  const [expandedPreview, setExpandedPreview] = useState<(typeof operatingPreviews)[number] | null>(null);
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
          alt="Riverside homes in a green valley"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-70"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[38%] bg-gradient-to-b from-transparent via-[#c7f2f2]/55 to-[#0d9ed5]" aria-hidden="true" />
        <nav className="relative z-20 mx-auto flex max-w-6xl items-center justify-between rounded-full bg-white px-4 py-3 shadow-[0_10px_30px_rgba(13,35,64,0.12)] sm:px-6">
          <Link href="/" aria-label="Bendo home" className="flex items-center">
            <Image src="/landing/bendo-header-logo.png" alt="Bendo" width={154} height={42} className="h-8 w-auto object-contain" />
          </Link>
          <div className="hidden items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.06em] lg:flex">
            <a href="#products" className="inline-flex items-center gap-1 hover:text-[#1a8fe3]">Products <ChevronDown className="size-3" /></a>
            <a href="#how-it-works" className="hover:text-[#1a8fe3]">How it works</a>
            <a href="#for-you" className="hover:text-[#1a8fe3]">For you</a>
            <a href="#why-bendo" className="hover:text-[#1a8fe3]">Why Bendo</a>
          </div>
          <div className="hidden items-center sm:flex">
            <Link href="/auth/signup" className="rounded-full px-4 py-2 text-xs font-bold text-white transition hover:brightness-95" style={{ backgroundColor: BLUE }}>Get started <ArrowRight className="ml-1 inline size-3" /></Link>
          </div>
          <button type="button" className="grid size-9 place-items-center rounded-full bg-[#eaf6fd] lg:hidden" aria-label="Open navigation" onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </nav>

        {menuOpen && (
          <div className="relative z-20 mx-auto mt-3 max-w-6xl rounded-3xl bg-white p-5 shadow-xl lg:hidden">
            <div className="grid gap-4 text-sm font-semibold">
              <a href="#products" onClick={() => setMenuOpen(false)}>Products</a>
              <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
              <a href="#for-you" onClick={() => setMenuOpen(false)}>For you</a>
              <Link href="/auth/signin" onClick={() => setMenuOpen(false)}>Sign in</Link>
            </div>
          </div>
        )}

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pb-12 pt-20 text-center sm:pt-24">
          <p className="mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0d2340]/75"><Sparkles className="size-4" style={{ color: GREEN }} /> Eco-friendly Canadian startup</p>
          <h1 className="max-w-3xl text-4xl font-medium leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">{hero?.title || "Property management that moves at your speed."}</h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-[#0d2340]/75 sm:text-lg">{hero?.subtitle || "One intelligent place to list homes, find tenants, manage leases, collect rent, and keep every property operation in flow."}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={marketplace ? "#intelligence" : "#products"} className="rounded-full px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#1a8fe3]/25" style={{ backgroundColor: BLUE }}>Explore Bendo <ArrowRight className="ml-1 inline size-4" /></a>
            {marketplace && <Link href="/properties" className="rounded-full border border-[#0d2340]/20 bg-white/80 px-6 py-3 text-sm font-bold backdrop-blur hover:bg-white">Browse rentals</Link>}
          </div>
        </div>

        <div className="relative z-10 mx-auto mt-2 max-w-7xl overflow-hidden rounded-t-[2rem] border-[18px] border-white/75 bg-[#eff8fc] p-2 pb-0 shadow-[0_25px_80px_rgba(13,35,64,0.24)] sm:rounded-t-[2.5rem] sm:p-4 sm:pb-0">
          <Image src="/landing/manager-dashboard-hero-latest.png" alt="Bendo property management dashboard" width={1600} height={768} className="h-auto w-full rounded-t-[1.25rem] object-contain object-top" />
        </div>
      </section>

      <section id="how-it-works" className="relative -mt-px bg-[#1a8fe3] px-6 pb-40 pt-24 text-white sm:px-10 lg:pb-48 lg:pt-32">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-[#1a8fe3] to-[#f4f9fc] lg:h-48" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <p className="text-center text-xs font-bold uppercase tracking-[0.16em] text-white/85">One connected operating system</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-center text-3xl font-medium leading-tight sm:text-5xl">Everything in your rental business, working together.</h2>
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
                <a href="#products" className="mt-8 inline-flex items-center gap-2 rounded-sm border border-[#0d2340]/35 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.05em] transition hover:bg-white">Explore {activeOperatingPreview.label} <ArrowRight className="size-3.5" /></a>
              </div>
              <div className="overflow-hidden rounded-2xl bg-white p-2 shadow-[0_12px_35px_rgba(13,35,64,0.14)] transition-transform duration-500 sm:p-3 lg:origin-right lg:[transform:perspective(1400px)_rotateY(-7deg)_rotateX(1deg)] lg:shadow-[22px_20px_42px_rgba(13,35,64,0.22)]">
                <button type="button" onClick={() => setExpandedPreview(activeOperatingPreview)} className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1a8fe3]" aria-label={`Open full-size ${activeOperatingPreview.label} preview`}>
                  <Image src={activeOperatingPreview.image} alt={activeOperatingPreview.alt} width={1600} height={1013} quality={100} className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.015]" />
                  <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#0d2340]/80 px-3 py-1.5 text-xs font-bold text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Click to enlarge</span>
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
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: BLUE }}>Products</p>
              <h2 className="mt-4 text-3xl font-medium leading-tight sm:text-5xl">Every part of rental operations, connected with purpose.</h2>
            </div>
            <p className="max-w-2xl text-base leading-7 text-[#0d2340]/70">Bendo replaces scattered tools with a connected operating layer for the work that happens before, during, and after a tenancy. Each product is useful on its own—and more powerful together.</p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleProducts.map(({ title, description, icon: Icon, points }, index) => (
              <article key={title} className={`group rounded-2xl border border-[#0d2340]/10 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-[#1a8fe3]/35 hover:shadow-[0_16px_38px_rgba(13,35,64,0.1)] ${points ? "min-h-[285px]" : "min-h-[235px]"}`}>
                <div className="flex items-start justify-between"><span className="grid size-11 place-items-center rounded-xl bg-[#eaf6fd]" style={{ color: index % 3 === 1 ? GREEN : BLUE }}><Icon className="size-5" /></span><span className="text-xs font-semibold text-[#0d2340]/30">0{index + 1}</span></div>
                <h3 className={`mt-9 text-lg font-bold tracking-[-0.02em] ${points ? "min-h-[48px]" : ""}`}>{title}</h3>
                <p className={`mt-3 text-sm leading-6 text-[#0d2340]/65 ${points ? "min-h-[120px]" : ""}`}>{description}</p>
                {points && <ul className="mt-5 grid gap-2 text-sm leading-5 text-[#0d2340]/65">{points.map((point) => <li key={point} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: index % 3 === 1 ? GREEN : BLUE }} />{point}</li>)}</ul>}
              </article>
            ))}
            {visibleSuites.map(({ name, color, icon: Icon, description, points, status }, index) => (
              <article key={name} className="group min-h-[309px] rounded-2xl border border-[#0d2340]/10 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-[#1a8fe3]/35 hover:shadow-[0_16px_38px_rgba(13,35,64,0.1)]">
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
        <Image src="/landing/community-courtyard.png" alt="Modern rental community courtyard" fill sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[#0d2340]/45" />
        <div className="relative mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8bd2ff]">Made for the people behind great homes</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-medium leading-tight text-white sm:text-5xl">A better experience for your whole rental community.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {["Owners", "Property managers", "Tenants"].map((role, index) => <article key={role} className="rounded-2xl bg-white/95 p-6 shadow-xl"><p className="text-lg font-bold" style={{ color: index === 1 ? GREEN : BLUE }}>{role}</p><p className="mt-3 text-sm leading-6 text-[#0d2340]/75">{index === 0 ? "See the health of your portfolio without chasing updates." : index === 1 ? "Bring leasing, payments, and operations into one rhythm." : marketplace ? "Search, apply, sign, and stay connected from one place." : "Sign your lease, follow your rent, and stay connected from one place."}</p></article>)}
          </div>
        </div>
      </section>

      {marketplace && (
      <section id="intelligence" className="relative overflow-hidden bg-[#f7fafc] px-5 pb-36 pt-20 sm:px-8 lg:pb-44 lg:px-12">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-[#f7fafc] to-[#4caf50] lg:h-48" aria-hidden="true" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: BLUE }}>Bendo Verify + Bendo Flex</p>
              <h2 className="mt-4 max-w-xl text-3xl font-medium leading-tight sm:text-5xl">Find homes you&apos;re prequalified to lease.</h2>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#0d2340]/70">Get verified, understand your budget, and explore rentals that fit. Bendo Verify helps you build a trusted renter profile, while Bendo Flex gives eligible tenants the option to split rent into manageable scheduled payments.</p>
            </div>
            <div className="flex items-end justify-center overflow-hidden rounded-3xl bg-gradient-to-b from-[#dff6ff] to-white px-3 pt-8 shadow-[0_18px_45px_rgba(0,0,0,0.24)] sm:px-7 sm:pt-12"><Image src="/landing/bendo-why-mockup-20260831-v3.png" alt="Bendo Verify, Flex, and rental prequalification on mobile" width={1792} height={1024} className="h-auto w-full max-w-2xl" /></div>
          </div>
        </div>
      </section>
      )}

      <section id="why-bendo" className="-mt-px bg-[#4caf50] px-6 pb-24 pt-12 text-white sm:px-10 lg:pb-32 lg:pt-16">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#d4f5c2]">{content?.faq.eyebrow || "Frequently asked questions"}</p>
            <h2 className="mt-4 text-3xl font-medium leading-tight sm:text-5xl">{content?.faq.heading || "Answers for your rental operation."}</h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/70">Everything you need to know about getting started and managing your rental work in one connected place.</p>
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
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#06192e]/85 p-4 backdrop-blur-sm sm:p-8" role="dialog" aria-modal="true" aria-label={`${expandedPreview.label} full-size preview`} onMouseDown={() => setExpandedPreview(null)}>
          <div className="relative flex max-h-full w-full max-w-7xl items-center justify-center" onMouseDown={(event) => event.stopPropagation()}>
            <Image src={expandedPreview.image} alt={expandedPreview.alt} width={2400} height={1519} quality={100} className="max-h-[88vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl" />
            <button type="button" onClick={() => setExpandedPreview(null)} className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white text-[#0d2340] shadow-lg transition hover:bg-[#eaf6fd] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white" aria-label="Close full-size preview"><X className="size-5" /></button>
          </div>
        </div>
      )}
    </main>
  );
}
