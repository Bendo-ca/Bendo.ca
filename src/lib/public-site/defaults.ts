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
    privacyPolicy: {"seo": {"title": "Politique de confidentialité | Bendo", "description": "Comment Bendo recueille, utilise, conserve et protège vos renseignements personnels.", "ogTitle": "Politique de confidentialité", "ogDescription": "Comment Bendo recueille, utilise, conserve et protège vos renseignements personnels.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Politique de confidentialité", "description": "Comment Bendo recueille, utilise, conserve et protège vos renseignements personnels, conformément à la Loi sur la protection des renseignements personnels dans le secteur privé (Québec).", "blocks": [{"type": "text", "title": "Qui est responsable de vos renseignements", "body": "Bendo est exploitée par [À compléter : dénomination sociale exacte, NEQ et adresse au Québec] (« Bendo », « nous »). Nous sommes responsables des renseignements personnels que nous détenons.\n\nResponsable de la protection des renseignements personnels : [À compléter : nom et titre de la personne responsable].\nPour une question, une demande d'accès ou une plainte : [À compléter : courriel dédié aux questions de confidentialité].", "src": "", "href": ""}, {"type": "text", "title": "Les renseignements que nous recueillons", "body": "Nous ne recueillons que ce dont nous avons besoin :\n• Compte : nom, courriel, téléphone et mot de passe (conservé sous une forme protégée, que personne ne peut relire).\n• Candidature de location : date de naissance, emploi et revenu, personnes qui emménagent, animaux, véhicules, personne à joindre en cas d'urgence et documents que vous choisissez de téléverser.\n• Bail et loyers : dates, montant du loyer, factures, reçus et historique des paiements.\n• Propriétaires : renseignements sur l'entreprise, les immeubles et les logements publiés.\n• Utilisation du service : adresse IP, type d'appareil et journaux de connexion, pour la sécurité et le dépannage.", "src": "", "href": ""}, {"type": "text", "title": "Pourquoi nous les utilisons", "body": "• Créer et gérer votre compte.\n• Traiter une candidature et la transmettre au propriétaire concerné.\n• Préparer et suivre les baux, les factures et les reçus.\n• Vous envoyer les courriels liés à votre dossier (avis de service).\n• Assurer la sécurité du service, prévenir la fraude et respecter la loi.\n\nNous ne vendons pas vos renseignements et nous ne les utilisons pas pour de la publicité. Aucune décision à votre sujet n'est prise uniquement par un traitement automatisé; si cela devait changer, nous vous en informerions d'abord.", "src": "", "href": ""}, {"type": "text", "title": "Avec qui nous les partageons", "body": "• Le propriétaire de l'immeuble visé par votre candidature ou votre bail. Chaque propriétaire voit uniquement les renseignements de ses propres candidats et locataires.\n• Nos fournisseurs techniques (hébergement, envoi de courriels, cartes et recherche d'adresses), qui n'ont accès qu'à ce qu'il faut pour rendre leur service et qui sont liés par contrat. Liste actuelle : [À compléter : hébergeur et pays d'hébergement, service de courriel, autres fournisseurs].\n• Les autorités, lorsque la loi l'exige.\n\nAvant de confier des renseignements à un fournisseur ou de les héberger à l'extérieur du Québec, nous évaluons les risques pour la vie privée et nous nous assurons qu'ils seront protégés de façon adéquate.", "src": "", "href": ""}, {"type": "text", "title": "Combien de temps nous les conservons", "body": "Nous conservons vos renseignements tant que votre compte est actif, puis aussi longtemps que la loi nous oblige à garder certains documents (baux, pièces comptables). Ensuite, nous les détruisons ou nous les rendons anonymes.\n\nDurées précises : [À compléter : p. ex. candidatures refusées, comptes fermés, pièces financières].", "src": "", "href": ""}, {"type": "text", "title": "Vos droits", "body": "Vous pouvez :\n• savoir quels renseignements nous détenons à votre sujet et en obtenir une copie;\n• les faire corriger;\n• retirer votre consentement;\n• demander qu'ils vous soient remis dans un format technologique structuré et couramment utilisé;\n• demander la fermeture de votre compte et la destruction de vos renseignements, sous réserve des durées de conservation que la loi impose.\n\nÉcrivez-nous à [À compléter : courriel dédié aux questions de confidentialité]. Nous répondons par écrit dans les 30 jours. Si vous n'êtes pas satisfait, vous pouvez porter plainte à la Commission d'accès à l'information du Québec (cai.gouv.qc.ca).", "src": "", "href": ""}, {"type": "text", "title": "Protection et incidents", "body": "• Connexions chiffrées (HTTPS).\n• Accès limité selon le rôle de chaque personne; chaque propriétaire ne voit que ses propres dossiers.\n• Certains renseignements sensibles sont chiffrés dans la base de données.\n• Les actions importantes sont journalisées et des sauvegardes sont faites régulièrement.\n\nNous tenons un registre des incidents de confidentialité. Si un incident présente un risque de préjudice sérieux, nous avisons la Commission d'accès à l'information et les personnes concernées.", "src": "", "href": ""}, {"type": "text", "title": "Témoins et mesure d'audience", "body": "Nous utilisons seulement les témoins nécessaires au fonctionnement du site (connexion, sécurité, préférences d'affichage). Nous n'utilisons pas de témoins publicitaires.\n\nMesure d'audience : [À compléter : « aucune » ou nom de l'outil, but et pays]. Voir aussi la politique sur les témoins.", "src": "", "href": ""}, {"type": "text", "title": "Modifications de cette politique", "body": "Nous pouvons modifier cette politique. Nous vous signalerons les changements importants.\n\nDernière mise à jour : [À compléter : date de mise en ligne]. Version du texte : 2026-12.", "src": "", "href": ""}]},
    termsOfService: {"seo": {"title": "Conditions d'utilisation | Bendo", "description": "Les conditions qui encadrent l'utilisation de Bendo.", "ogTitle": "Conditions d'utilisation", "ogDescription": "Les conditions qui encadrent l'utilisation de Bendo.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Conditions d'utilisation", "description": "Les règles qui s'appliquent quand vous utilisez Bendo, que vous soyez propriétaire, candidat ou locataire.", "blocks": [{"type": "text", "title": "Ce qu'est Bendo", "body": "Bendo est un outil de gestion locative et de mise en relation entre propriétaires et locataires, exploité par [À compléter : dénomination sociale exacte, NEQ et adresse au Québec].\n\nBendo n'est pas partie au bail. Nous ne sommes ni courtier immobilier ni conseiller juridique, nous ne choisissons ni les locataires ni les logements, et nous ne garantissons pas qu'une candidature sera acceptée. Le propriétaire est responsable de ses annonces, de son bail et de ses décisions.", "src": "", "href": ""}, {"type": "text", "title": "Votre compte", "body": "• Vous devez avoir 18 ans ou plus et fournir des renseignements exacts.\n• Gardez votre mot de passe confidentiel et avisez-nous si vous pensez que quelqu'un d'autre utilise votre compte.\n• Un compte de propriétaire est vérifié par l'équipe de Bendo avant d'être activé. Nous pouvons refuser ou suspendre un compte qui ne respecte pas ces conditions.", "src": "", "href": ""}, {"type": "text", "title": "Règles pour les propriétaires", "body": "En utilisant Bendo, vous vous engagez à respecter la loi, notamment :\n• conclure le bail sur le formulaire obligatoire du Tribunal administratif du logement et en remettre un exemplaire au locataire dans les 10 jours de sa conclusion;\n• n'exiger aucune somme autre que le loyer : pas de dépôt de garantie, de dépôt pour animaux ni de clés (art. 1904 du Code civil du Québec). Bendo bloque ces montants;\n• ne pas imposer de frais de retard ni de pénalité : ils ne sont pas applicables au Québec. Bendo ne les calcule pas;\n• ne pas discriminer, en vertu de la Charte des droits et libertés de la personne;\n• publier des annonces exactes;\n• ne conserver que les renseignements nécessaires sur vos candidats et locataires, et les protéger.", "src": "", "href": ""}, {"type": "text", "title": "Règles pour les candidats et les locataires", "body": "• Fournir des renseignements véridiques dans votre candidature.\n• Respecter votre bail et le règlement de l'immeuble.\n• Payer votre loyer directement à votre propriétaire, selon le mode prévu au bail (voir les conditions de paiement).", "src": "", "href": ""}, {"type": "text", "title": "Usages interdits", "body": "Il est interdit de :\n• publier de fausses annonces ou fournir de faux renseignements;\n• accéder aux données d'une autre personne ou tenter de contourner la sécurité du service;\n• perturber le fonctionnement de Bendo ou l'utiliser de façon automatisée sans notre accord;\n• utiliser Bendo à des fins illégales.", "src": "", "href": ""}, {"type": "text", "title": "Prix", "body": "Pour le moment, l'inscription et la publication d'un immeuble sont gratuites pour les propriétaires.\n\nSi des frais sont ajoutés plus tard, nous vous en informerons à l'avance ([À compléter : délai de préavis]) et vous pourrez fermer votre compte avant leur entrée en vigueur, sans pénalité.", "src": "", "href": ""}, {"type": "text", "title": "Responsabilité", "body": "Dans la mesure permise par la loi, Bendo est fourni « tel quel » et nous ne sommes pas responsables des décisions des propriétaires ou des locataires, ni des litiges entre eux. Rien dans ces conditions ne limite les droits que la loi vous accorde, notamment comme consommateur.\n\n[À compléter : clause de limitation de responsabilité, rédigée ou validée par un juriste].", "src": "", "href": ""}, {"type": "text", "title": "Fermeture du compte", "body": "Vous pouvez fermer votre compte en tout temps. Nous pouvons le suspendre ou le fermer si vous ne respectez pas ces conditions. Vos renseignements sont ensuite traités selon la politique de confidentialité.", "src": "", "href": ""}, {"type": "text", "title": "Droit applicable et langue", "body": "Ces conditions sont régies par les lois du Québec. Les litiges entre un locateur et un locataire relèvent du Tribunal administratif du logement. Pour tout autre litige, les tribunaux du district de [À compléter : district judiciaire] sont compétents.\n\nLes parties ont exigé que les présentes conditions soient rédigées en français. The parties have required that these terms be drafted in French.\n\nDernière mise à jour : [À compléter : date de mise en ligne]. Version du texte : 2026-12.", "src": "", "href": ""}]},
    paymentTerms: {"seo": {"title": "Conditions de paiement | Bendo", "description": "Comment le loyer est payé et ce que Bendo fait ou ne fait pas avec l'argent.", "ogTitle": "Conditions de paiement", "ogDescription": "Comment le loyer est payé et ce que Bendo fait ou ne fait pas avec l'argent.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Conditions de paiement", "description": "Comment le loyer se paie, ce que Bendo fait (et ne fait pas) avec l'argent, et ce que la loi interdit.", "blocks": [{"type": "text", "title": "Le loyer se paie directement au propriétaire", "body": "Bendo ne reçoit pas et ne détient pas l'argent du loyer. Le locataire paie son propriétaire directement, par le moyen prévu au bail (virement Interac, prélèvement préautorisé, chèque ou autre).\n\nLe propriétaire confirme la réception du paiement dans Bendo, et le locataire peut consulter son reçu.", "src": "", "href": ""}, {"type": "text", "title": "Aucuns frais de Bendo sur le loyer", "body": "Bendo ne prélève aucuns frais sur les loyers. Les frais que votre institution financière peut facturer (par exemple pour un virement ou un chèque) restent entre vous et elle.", "src": "", "href": ""}, {"type": "text", "title": "Ce que la loi interdit", "body": "Au Québec, un propriétaire ne peut pas exiger de dépôt de garantie, de dépôt pour animaux ni de clés, et ne peut pas imposer de frais de retard ni de pénalité. Seul le loyer peut être demandé, et au plus le premier terme d'avance (art. 1904 du Code civil du Québec).\n\nEn cas de retard, le propriétaire peut s'adresser au Tribunal administratif du logement, qui peut accorder l'intérêt légal. Bendo n'ajoute ni dépôt ni frais de retard.", "src": "", "href": ""}, {"type": "text", "title": "Paiement en ligne, plus tard", "body": "Si Bendo ajoute un jour le paiement en ligne, il passera par un fournisseur de paiement reconnu. Nous vous en informerons avant son activation et nous mettrons ces conditions à jour.", "src": "", "href": ""}, {"type": "text", "title": "Erreur ou désaccord", "body": "En cas d'erreur sur un paiement, communiquez d'abord avec votre propriétaire. Pour un désaccord sur le loyer ou le bail, le Tribunal administratif du logement est l'instance compétente. Bendo peut vous aider à retrouver l'historique des paiements et des reçus.", "src": "", "href": ""}]},
    cookiePolicy: {"seo": {"title": "Politique sur les témoins | Bendo", "description": "Comment Bendo utilise les témoins (cookies).", "ogTitle": "Politique sur les témoins", "ogDescription": "Comment Bendo utilise les témoins (cookies).", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Politique sur les témoins", "description": "Les témoins (cookies) sont de petits fichiers que votre navigateur garde. Voici ceux que Bendo utilise, et pourquoi.", "blocks": [{"type": "text", "title": "Témoins nécessaires", "body": "Ils font fonctionner le site et ne peuvent pas être désactivés sans empêcher son utilisation :\n• garder votre session ouverte une fois connecté;\n• protéger votre compte et le site contre les attaques;\n• mémoriser vos préférences d'affichage (par exemple le thème clair ou sombre).", "src": "", "href": ""}, {"type": "text", "title": "Ce que nous n'utilisons pas", "body": "Nous n'utilisons pas de témoins publicitaires et nous ne suivons pas votre navigation d'un site à l'autre.", "src": "", "href": ""}, {"type": "text", "title": "Mesure d'audience", "body": "[À compléter : « Bendo n'utilise aucune mesure d'audience. » ou, si un outil est activé, son nom, son but, les données recueillies et le pays où elles sont traitées.]", "src": "", "href": ""}, {"type": "text", "title": "Votre contrôle", "body": "Vous pouvez bloquer ou effacer les témoins dans les réglages de votre navigateur. Si vous bloquez les témoins nécessaires, vous ne pourrez plus vous connecter.", "src": "", "href": ""}]},
    securityTrustCentre: {"seo": {"title": "Sécurité et confiance | Bendo", "description": "Les mesures de sécurité qui protègent les données sur Bendo.", "ogTitle": "Sécurité et confiance", "ogDescription": "Les mesures de sécurité qui protègent les données sur Bendo.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Sécurité et confiance", "description": "Les mesures qui protègent vos comptes et vos données sur Bendo.", "blocks": [{"type": "text", "title": "Connexions", "body": "Toutes les connexions au site sont chiffrées (HTTPS).", "src": "", "href": ""}, {"type": "text", "title": "Comptes", "body": "• Les mots de passe sont conservés sous une forme que personne ne peut relire.\n• Les tentatives de connexion répétées sont limitées et un compte peut être verrouillé après des échecs.\n• Les comptes de propriétaires sont vérifiés par l'équipe de Bendo avant activation.", "src": "", "href": ""}, {"type": "text", "title": "Cloisonnement des données", "body": "Chaque personne n'accède qu'à ce que son rôle permet. Un propriétaire ne voit que ses propres immeubles, locataires, baux et factures.", "src": "", "href": ""}, {"type": "text", "title": "Protection des données", "body": "• Certains renseignements sensibles sont chiffrés dans la base de données.\n• Des sauvegardes sont faites régulièrement et leur restauration est vérifiée par des tests automatiques.\n• L'accès aux serveurs est restreint.", "src": "", "href": ""}, {"type": "text", "title": "Journal et incidents", "body": "Les actions importantes sont journalisées. Nous tenons un registre des incidents de confidentialité et, lorsque la loi l'exige, nous avisons la Commission d'accès à l'information et les personnes concernées.", "src": "", "href": ""}, {"type": "text", "title": "Signaler un problème de sécurité", "body": "Si vous croyez avoir trouvé une faille, écrivez-nous à [À compléter : courriel de sécurité]. Merci de nous laisser le temps de la corriger avant d'en parler publiquement.", "src": "", "href": ""}]},
    accessibility: {"seo": {"title": "Accessibilité | Bendo", "description": "L'engagement de Bendo en matière d'accessibilité.", "ogTitle": "Accessibilité", "ogDescription": "L'engagement de Bendo en matière d'accessibilité.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Accessibilité", "description": "Nous voulons que Bendo soit utilisable par tout le monde.", "blocks": [{"type": "text", "title": "Notre objectif", "body": "Nous visons la conformité aux Règles pour l'accessibilité des contenus Web (WCAG) 2.1, niveau AA. Nous n'avons pas encore fait d'audit d'accessibilité complet : certaines pages peuvent présenter des obstacles.", "src": "", "href": ""}, {"type": "text", "title": "Un problème d'accès ?", "body": "Si vous rencontrez un obstacle ou si vous avez besoin d'une autre façon d'obtenir une information, écrivez-nous à [À compléter : courriel d'accessibilité]. Nous répondons dans les [À compléter : nombre] jours ouvrables et proposons une solution de rechange.", "src": "", "href": ""}]},
    quebecTalLegalInformation: {"seo": {"title": "Information juridique : Québec et TAL | Bendo", "description": "Règles de base du logement locatif au Québec et ressources du Tribunal administratif du logement.", "ogTitle": "Information juridique : Québec et TAL", "ogDescription": "Règles de base du logement locatif au Québec et ressources du Tribunal administratif du logement.", "ogImage": "/landing/hero.jpg"}, "eyebrow": "Juridique et confiance", "heading": "Information juridique : Québec et TAL", "description": "Des repères sur le logement locatif au Québec et le Tribunal administratif du logement (TAL).", "blocks": [{"type": "text", "title": "À propos de cette page", "body": "Cette page donne de l'information générale. Elle ne remplace ni la loi, ni le Tribunal administratif du logement, ni l'avis d'un avocat ou d'un conseiller juridique.", "src": "", "href": ""}, {"type": "text", "title": "Le bail", "body": "Pour un logement, le bail doit être fait sur le formulaire obligatoire du TAL. Le propriétaire doit en remettre un exemplaire au locataire dans les 10 jours de sa conclusion, et donner au nouveau locataire l'avis sur le loyer le plus bas payé au cours des 12 derniers mois.\n\nBendo aide à suivre vos baux, mais ne remplace pas ce formulaire.", "src": "", "href": ""}, {"type": "text", "title": "Ce qu'un propriétaire ne peut pas exiger", "body": "Aucune somme autre que le loyer : ni dépôt de garantie, ni dépôt pour animaux, ni clés. Au plus, le premier terme de loyer peut être payé d'avance, jusqu'à un mois (art. 1904 du Code civil du Québec). Les frais de retard et les pénalités ne sont pas applicables non plus. C'est pourquoi Bendo ne permet pas de les facturer.", "src": "", "href": ""}, {"type": "text", "title": "Augmentation de loyer et reconduction", "body": "Des règles précises encadrent l'avis, les délais et la réponse du locataire. Consultez le TAL avant d'envoyer ou de répondre à un avis.", "src": "", "href": ""}, {"type": "link", "title": "Tribunal administratif du logement", "body": "Formulaires, calcul de l'augmentation de loyer, dépôt d'une demande et renseignements.", "src": "", "href": "https://www.tal.gouv.qc.ca"}, {"type": "link", "title": "Éducaloi", "body": "Information juridique en langage simple sur le bail et le logement.", "src": "", "href": "https://educaloi.qc.ca"}, {"type": "link", "title": "Commission d'accès à l'information du Québec", "body": "Vos droits en matière de renseignements personnels et dépôt d'une plainte.", "src": "", "href": "https://www.cai.gouv.qc.ca"}]},
  },
};
