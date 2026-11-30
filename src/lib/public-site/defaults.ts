/**
 * Bendo - Public marketing site defaults (pure, shared client+server)
 *
 * The site as it shipped, transcribed field by field out of the pages and
 * components that used to hold these strings as literals:
 *   src/app/page.tsx, src/app/properties/page.tsx,
 *   src/app/properties/[id]/page.tsx, src/app/contact/page.tsx,
 *   src/components/landing/{site-chrome,FaqSection,ContactForm,
 *   ListingsBrowser,UnitPicker}.tsx
 *
 * The point of this file is that an install which has never opened
 * /dashboard/public-site renders EXACTLY what it rendered before the module
 * existed — nothing stored, nothing changed. So the copy here is quoted, never
 * paraphrased or tidied: the em dashes, the "SECTION // 01" eyebrows and the
 * "1–2 business days" en dash are the ones already on the page.
 *
 * Treat it as read-only. resolvePublicSiteConfig() rebuilds every string and
 * every array row on its way out, so callers never hold a reference into this
 * object — it is module-level state shared by every request.
 */

import type { PublicSiteConfig } from "./content";

export const DEFAULT_PUBLIC_SITE_CONFIG: PublicSiteConfig = {
  // Shipping the marketing site on is what "nothing stored behaves like
  // before" means — the pages existed and were reachable before the module.
  enabled: true,
  redirectPath: "/auth/signin",
  signedInRedirectPath: "/dashboard",
  pages: {
    home: { enabled: true },
    properties: { enabled: true },
    propertyDetail: { enabled: true },
    contact: { enabled: true },
  },

  brand: {
    wordmark: "Bendo",
    logo: "/landing/logo.svg",
    // Not rendered as a tagline anywhere today; this is the home page's own
    // metadata title, which is the closest thing the site has to one.
    tagline: "Long-term rentals, direct from the owner",
  },

  nav: {
    // site-chrome's `navLinks`, shared by the header, the mobile sheet and the
    // footer's Navigation column.
    links: [
      { label: "Properties", href: "/properties" },
      { label: "Contact", href: "/contact" },
      { label: "FAQ", href: "/#faq" },
    ],
    signInLabel: "Apply / Login",
    // The phone-width label — the full call to action wraps at 390px.
    signInLabelShort: "Log in",
    // What the same pill says to a visitor who is already signed in, when it
    // links to the dashboard instead of the sign-in screen.
    dashboardLabel: "Dashboard",
  },

  footer: {
    tagline:
      "A boutique platform for long-term rentals. Connecting mindful owners with reliable residents.",
    navHeading: "Navigation",
    legalHeading: "Legal",
    // Plain labels, not links: no routes exist for these yet.
    legalLinks: [{ label: "Privacy Policy", href: "/privacy-policy" }, { label: "Terms of Service", href: "/terms-of-service" }, { label: "Payment Terms", href: "/payment-terms" }, { label: "Cookie Policy", href: "/cookie-policy" }, { label: "Security & Trust Centre", href: "/security-trust-centre" }, { label: "Accessibility", href: "/accessibility" }, { label: "Québec / TAL Legal Information", href: "/quebec-tal-legal-information" }],
    copyright: "© {year} Bendo. All rights reserved.",
    // Hrefs are blank because these render as icons with a "coming soon"
    // tooltip rather than as links; filling one in makes it a real link.
    socialLinks: [
      { icon: "Instagram", label: "Instagram", href: "" },
      { icon: "Facebook", label: "Facebook", href: "" },
      { icon: "Linkedin", label: "LinkedIn", href: "" },
    ],
  },

  home: {
    seo: {
      title: "Long-term rentals, direct from the owner",
      description:
        "Browse owner-managed homes and apartments for long-term rent. No brokers, no agency fees — apply, sign, and message the owner from one dashboard.",
      ogTitle: "Bendo — long-term rentals, direct from the owner",
      ogDescription:
        "Browse owner-managed homes and apartments for long-term rent. No brokers, no agency fees.",
      ogImage: "/landing/hero.jpg",
    },
    hero: {
      title: "Find your next home",
      subtitle:
        "Long-term rentals, managed directly by the owner. No brokers, no fuss, just beautiful spaces.",
      image: "/landing/hero.jpg",
      // All three controls are real filters on /properties. Only their
      // captions live here: the places, price bands and bedroom counts they
      // offer are read from the portfolio, so nothing in the bar can point at
      // inventory that doesn't exist.
      locationLabel: "Location",
      locationPlaceholder: "City, Province or Postal code",
      priceLabel: "Max price",
      anyPriceLabel: "Any price",
      bedsLabel: "Beds",
      anyBedsLabel: "Any bedrooms",
      searchLabel: "Search",
    },
    listings: {
      heading: "Available properties",
      // The rail is three-up at its widest, so six fills 1 / 2 / 3 columns
      // exactly and the row never ends in a ragged gap.
      count: 6,
      ctaLabel: "View all properties",
    },
    features: {
      items: [
        {
          icon: "UserCheck",
          title: "Rent direct",
          body: "Work directly with property owners. No hidden broker fees or complex agency hierarchies.",
        },
        {
          icon: "Wrench",
          title: "Fast maintenance",
          body: "Direct communication means faster fixes. Our owners are committed to high-quality care.",
        },
        {
          icon: "SquarePen",
          title: "Simple online applying",
          body: "Securely upload your documents and manage your application from a single, intuitive dashboard.",
        },
      ],
    },
    howItWorks: {
      heading: "How it works",
      eyebrow: "Moving house doesn't have to be a headache.",
      steps: [
        {
          eyebrow: "SECTION // 01",
          num: "1",
          title: "Browse",
          body: "Explore high-quality photos and virtual tours of our verified properties.",
          image: "/landing/step-1.jpg",
        },
        {
          eyebrow: "SECTION // 02",
          num: "2",
          title: "Apply online",
          body: "Complete your background check and sign your lease—all through our platform.",
          image: "/landing/step-2.jpg",
        },
        {
          eyebrow: "SECTION // 03",
          num: "3",
          title: "Contact owner",
          body: "Message owners directly to ask questions or schedule a private viewing.",
          image: "/landing/step-3.jpg",
        },
      ],
    },
    faq: {
      heading: "Help & FAQ",
      eyebrow:
        "Everything about leasing, paying rent, maintenance, and applying — answered by the owner.",
      // The filter chips are derived from these, never hand-listed — a second
      // literal list is how "Maintenance & pets" on a chip came to sit above a
      // "Maintenance & Pets" heading.
      categories: [
        {
          id: "leasing",
          label: "Leasing",
          items: [
            {
              q: "How long are the lease terms?",
              a: "Standard leases run 12 months. After the first year, most tenants renew annually or switch to month-to-month at a slightly higher rate — your choice.",
            },
            {
              q: "Can I renew or go month-to-month?",
              a: "Yes. About 60 days before your lease ends we'll reach out with renewal options — sign on for another year or move to a flexible month-to-month arrangement.",
            },
            {
              q: "What is included in the rent?",
              a: "Rent covers the home and any amenities listed on the property page. Utilities like electricity, gas, and internet are billed separately unless a property notes otherwise.",
            },
          ],
        },
        {
          id: "payments",
          label: "Payments",
          items: [
            {
              q: "Is a security deposit required?",
              a: "Most homes ask for a deposit equal to one month's rent, collected before move-in and returned within 30 days of move-out, less any documented damages.",
            },
            {
              q: "How do I pay rent each month?",
              a: "Rent is paid online from your tenant dashboard — connect a bank account or card and turn on autopay so you never miss a due date.",
            },
            {
              q: "Are there late fees?",
              a: "Rent is due on the 1st with a short grace period. After that a small flat late fee applies; reach out early if you're ever in a tight spot and we'll work with you.",
            },
          ],
        },
        {
          id: "applying",
          label: "Applying",
          items: [
            {
              q: "How do I apply for a unit?",
              a: "Tap Apply on any property, create an account, and complete the online application. You can upload documents and track your status from one dashboard.",
            },
            {
              q: "What is the application timeline?",
              a: "Most applications are reviewed within 1–2 business days once your documents and references are in. You'll get an email at every step.",
            },
            {
              q: "What are the income and credit requirements?",
              a: "We generally look for combined monthly income around 3× the rent and a fair-or-better credit history. Co-signers and guarantors are welcome if you're just starting out.",
            },
          ],
        },
        {
          id: "maintenance",
          label: "Maintenance & Pets",
          items: [
            {
              q: "How are maintenance requests handled?",
              a: "Submit a request from your dashboard with photos and we'll schedule a fix fast. Emergencies are handled 24/7 through the same channel.",
            },
            {
              q: "Are pets allowed?",
              a: "Many of our homes are pet friendly — check the badge on each property. Where pets are welcome, a small pet deposit or monthly pet rent may apply.",
            },
            {
              q: "Can I tour a unit before applying?",
              a: "Absolutely. Request a tour from any property or the contact page and the owner will set up an in-person or video walkthrough at a time that suits you.",
            },
          ],
        },
      ],
    },
  },

  properties: {
    seo: {
      title: "Available properties",
      description:
        "Browse owner-managed homes and apartment units for long-term rent. Filter by beds, pets, and availability — view results on a map or in a grid.",
      // The page ships no openGraph block of its own; these mirror the page
      // copy so that emitting one cannot contradict what a visitor lands on.
      ogTitle: "Available properties",
      ogDescription:
        "Browse owner-managed homes and apartment units for long-term rent. Filter by beds, pets, and availability — view results on a map or in a grid.",
      ogImage: "/landing/hero.jpg",
    },
    heading: "Available properties",
    subheading: "{count} owner-managed {home|homes} for long-term rent",
    // The unfiltered variants; the "Saved homes" toggle has its own pair.
    emptyHeading: "No homes match your filters",
    emptyBody: "Try a wider area, a higher budget, or clearing a filter.",
  },

  propertyDetail: {
    seo: {
      // A found listing names itself — this is what a visitor sees only when
      // the property behind the URL cannot be resolved.
      title: "Property not found",
      description:
        "Browse every owner-managed home and apartment unit in the portfolio.",
      ogTitle: "Property not found",
      ogDescription:
        "Browse every owner-managed home and apartment unit in the portfolio.",
      ogImage: "/landing/hero.jpg",
    },
    unitsHeading: "Available units",
    nearbyHeading: "Properties available in the same area",
    // The booking card's primary action on a listing with something to sign.
    ctaLabel: "Lease",
  },

  contact: {
    seo: {
      title: "Contact",
      description:
        "Questions about a rental, booking a tour, or help with your application — get in touch and hear back within one business day.",
      ogTitle: "Contact",
      ogDescription:
        "Questions about a rental, booking a tour, or help with your application — get in touch and hear back within one business day.",
      ogImage: "/landing/hero.jpg",
    },
    heading: "Get in touch!",
    subtitle:
      "Questions about a rental, booking a tour, or help with your application — send a note and you'll hear back from the person who actually owns the place.",
    methods: [
      {
        icon: "Phone",
        title: "Call or text",
        value: "(555) 010-2840",
        href: "tel:+15550102840",
        note: "Mon–Fri · 9am–5pm",
      },
      {
        icon: "Mail",
        title: "Email",
        value: "hello@bendo.ca",
        href: "mailto:hello@bendo.ca",
        note: "Replies within 1 business day",
      },
      {
        icon: "MapPin",
        title: "Office",
        value: "210 Harbor St, Old Town",
        // No href: the address is not a link today.
        href: "",
        note: "Tours by appointment",
      },
    ],
    form: {
      // Blank on purpose. The card opens straight on "First name" — the page's
      // own hero is the heading, and inventing a second one here would change
      // a page this file exists to leave untouched.
      heading: "",
      subheading: "",
      submitLabel: "Send message",
      successMessage:
        "Thanks, {name} — we'll get back to you within one business day. A copy of your message is on its way to your inbox.",
    },
  },
  companyPages: {
    about: { seo: { title: "About Bendo", description: "Learn about Bendo.", ogTitle: "About Bendo", ogDescription: "Learn about Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "About Bendo", heading: "A better way to run rentals.", description: "Bendo gives property teams one connected place to manage homes, leases, residents, and the work around them.", blocks: [] },
    helpCenter: { seo: { title: "Help centre | Bendo", description: "Find help using Bendo.", ogTitle: "Bendo help centre", ogDescription: "Find help using Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "Help centre", heading: "Support when you need it.", description: "Find answers, guidance, and ways to contact the Bendo team.", blocks: [] },
    careers: { seo: { title: "Careers | Bendo", description: "Careers at Bendo.", ogTitle: "Careers at Bendo", ogDescription: "Build the future of rental operations.", ogImage: "/landing/hero.jpg" }, eyebrow: "Careers", heading: "Help shape the future of renting.", description: "We are building tools that make rental operations clearer, faster, and more human.", blocks: [] },
    investors: { seo: { title: "Investors | Bendo", description: "Investor information for Bendo.", ogTitle: "Investors | Bendo", ogDescription: "Learn about Bendo's vision for rental operations.", ogImage: "/landing/hero.jpg" }, eyebrow: "Investors", heading: "Building the future of rental operations.", description: "Learn about Bendo's mission, platform, and opportunity to make rental operations clearer and more connected.", blocks: [] },
    aiData: { seo: { title: "AI & Data | Bendo", description: "How Bendo uses data and AI responsibly.", ogTitle: "AI & Data | Bendo", ogDescription: "Responsible data and AI practices at Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "AI & data", heading: "Practical intelligence, built with care.", description: "Learn how Bendo uses data to support clearer rental operations, with privacy, human review, and responsible use at the centre.", blocks: [] },
    esgImpact: { seo: { title: "ESG Impact | Bendo", description: "Bendo's approach to responsible rental operations and long-term impact.", ogTitle: "ESG Impact | Bendo", ogDescription: "Our approach to responsible, resilient rental operations.", ogImage: "/landing/hero.jpg" }, eyebrow: "ESG impact", heading: "Better rental operations, built for lasting impact.", description: "Explore how Bendo supports more transparent, accessible, and responsible rental operations for housing teams and residents.", blocks: [] },
    defiWorld: { seo: { title: "DeFi World | Bendo", description: "Explore Bendo's perspective on decentralized finance and rental operations.", ogTitle: "DeFi World | Bendo", ogDescription: "DeFi concepts, product thinking, and responsible innovation at Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "DeFi World", heading: "Exploring the future of financial infrastructure.", description: "Discover Bendo's perspective on decentralized finance, practical innovation, and the ideas shaping more connected financial experiences.", blocks: [] },
    insights: { seo: { title: "Bendo Insights", description: "Ideas, analysis, and updates from Bendo.", ogTitle: "Bendo Insights", ogDescription: "Ideas, analysis, and updates from Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "Bendo Insights", heading: "Ideas for sharper rental operations.", description: "Read practical perspectives, product updates, and news from the Bendo team.", blocks: [] },
    rentalMarketReports: { seo: { title: "Rental Market Reports | Bendo", description: "Rental market reports from Bendo.", ogTitle: "Rental Market Reports", ogDescription: "Rental market reports from Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "Market reports", heading: "Make decisions with a clearer market view.", description: "Explore rental market reports and data-driven insights for Canadian housing operators.", blocks: [] },
    landlordGuides: { seo: { title: "Landlord Guides | Bendo", description: "Guides for landlords and property managers.", ogTitle: "Landlord Guides", ogDescription: "Guides for landlords and property managers.", ogImage: "/landing/hero.jpg" }, eyebrow: "Landlord guides", heading: "Guidance for every stage of rental operations.", description: "Practical guides for landlords and property managers using Bendo.", blocks: [] },
    tenantGuides: { seo: { title: "Tenant Guides | Bendo", description: "Guides for renters.", ogTitle: "Tenant Guides", ogDescription: "Guides for renters.", ogImage: "/landing/hero.jpg" }, eyebrow: "Tenant guides", heading: "Clear guidance for renters.", description: "Find practical resources for searching, applying, and renting with confidence.", blocks: [] },
    leasingAgentGuides: { seo: { title: "Leasing Agent Guides | Bendo", description: "Guides for Bendo leasing agents.", ogTitle: "Leasing Agent Guides", ogDescription: "Resources for secure, effective leasing operations.", ogImage: "/landing/hero.jpg" }, eyebrow: "Leasing agent guides", heading: "Guidance for every leasing workflow.", description: "Learn how to manage viewings, applicant follow-up, document requests, and manager handoffs within your assigned Bendo workspace.", blocks: [] },
    systemStatus: { seo: { title: "System Status | Bendo", description: "The current status of Bendo services.", ogTitle: "Bendo System Status", ogDescription: "The current status of Bendo services.", ogImage: "/landing/hero.jpg" }, eyebrow: "System status", heading: "Service status and updates.", description: "Review the current availability of Bendo services and planned maintenance updates.", blocks: [] },
    privacyPolicy: { seo: { title: "Privacy Policy | Bendo", description: "Bendo privacy policy.", ogTitle: "Privacy Policy", ogDescription: "Bendo privacy policy.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Privacy Policy", description: "How Bendo collects, uses, and protects personal information.", blocks: [] },
    termsOfService: { seo: { title: "Terms of Service | Bendo", description: "Bendo terms of service.", ogTitle: "Terms of Service", ogDescription: "Bendo terms of service.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Terms of Service", description: "The terms governing use of Bendo services.", blocks: [] },
    paymentTerms: { seo: { title: "Payment Terms | Bendo", description: "Bendo payment terms.", ogTitle: "Payment Terms", ogDescription: "Bendo payment terms.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Payment Terms", description: "Terms that apply to payments and payment-related services on Bendo.", blocks: [] },
    cookiePolicy: { seo: { title: "Cookie Policy | Bendo", description: "Bendo cookie policy.", ogTitle: "Cookie Policy", ogDescription: "Bendo cookie policy.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Cookie Policy", description: "How Bendo uses cookies and similar technologies.", blocks: [] },
    securityTrustCentre: { seo: { title: "Security & Trust Centre | Bendo", description: "Security and trust information for Bendo.", ogTitle: "Security & Trust Centre", ogDescription: "Security and trust information for Bendo.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Security & Trust Centre", description: "Learn about the safeguards and practices that support Bendo.", blocks: [] },
    accessibility: { seo: { title: "Accessibility | Bendo", description: "Bendo accessibility information.", ogTitle: "Accessibility", ogDescription: "Bendo accessibility information.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Accessibility", description: "Bendo's commitment to accessible digital experiences.", blocks: [] },
    quebecTalLegalInformation: { seo: { title: "Québec / TAL Legal Information | Bendo", description: "Québec rental legal information.", ogTitle: "Québec / TAL Legal Information", ogDescription: "Québec rental legal information.", ogImage: "/landing/hero.jpg" }, eyebrow: "Legal & trust", heading: "Québec / TAL Legal Information", description: "Information and resources related to Québec rental processes and the Tribunal administratif du logement.", blocks: [] },
  },
};
