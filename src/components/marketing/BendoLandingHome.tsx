"use client";

import { useEffect, useState } from "react";
const bendoLogo = "/bendo-landing/dc64640e-b1b2-4e86-9c93-b9273e805fc3.png";
const concordiaLogo = "/bendo-landing/concordia-logo.png";
const etsLogo = "/bendo-landing/ets-logo.png";
const mcgillLogo = "/bendo-landing/mcgill-logo.png";
const municipalBlainville = "/bendo-landing/municipal-blainville.png";
const municipalBrossard = "/bendo-landing/municipal-brossard.png";
const municipalLaval = "/bendo-landing/municipal-laval.png";
const municipalLongueuil = "/bendo-landing/municipal-longueuil.png";
const municipalMontreal = "/bendo-landing/municipal-montreal.png";
const municipalQuebec = "/bendo-landing/municipal-quebec.png";
const mobileMockup = "/bendo-landing/mobile-mockup-v3.png";
const platformListings = "/bendo-landing/platform-listings.png";
const platformManager = "/bendo-landing/platform-manager.png";
const platformTenant = "/bendo-landing/platform-tenant.png";
const udemLogo = "/bendo-landing/udem-logo.png";
const uqamLogo = "/bendo-landing/uqam-logo.webp";

const BLUE = "#1a8fe3";
const GREEN = "#4caf50";
const LIME = "#69c513";
const DARK = "#0d2340";
const SUBMISSION_ENDPOINT = "/api/student-applications";
const CHAT_ENDPOINT = "/api/bendoai-chat";
const LANGUAGE_STORAGE_KEY = "bendo-language";

type Language = "en" | "fr";
type BendoModel = "BendoAI Mercury" | "BendoAI Neptune" | "BendoAI Atlas";
type ChatRole = "assistant" | "user";

type VolunteerFormState = {
  fullName: string;
  studiesWhere: string;
  roleInterest: string;
  whyBendo: string;
  skillStrong: string;
  skillImproving: string;
  proudWork: string;
  noPortfolioProject: string;
  tools: string;
  aiUsage: string;
  excitedWorkOn: string;
  improveSomething: string;
  instructionStyle: string;
  figuredOut: string;
  rentalWrong: string;
  featureIdea: string;
  internshipOutcome: string;
  weeklyCommitment: string;
  links: string;
  interestingFact: string;
  cvFileName: string;
  department: string;
};

type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  options?: string[];
};

type ChatStep = {
  key: keyof VolunteerFormState;
  question: string;
  placeholder?: string;
  options?: string[];
};

type NavItem = {
  href: string;
  label: string;
};

type LocalizedContent = {
  nav: {
    items: NavItem[];
    cta: string;
    languageLabel: string;
  };
  hero: {
    badge: string;
    lineOne: string;
    lineTwo: string;
    lineThree: string;
    notLabel: string;
    brokers: string;
    description: string;
    subDescription: string;
    cta: string;
    footnote: string;
  };
  partners: {
    title: string;
  };
  platform: {
    eyebrow: string;
    title: string;
    features: Array<{ title: string; desc: string }>;
  };
  overview: {
    eyebrow: string;
    title: string;
    description: string;
    cards: Array<{
      title: string;
      headline: string;
      description: string;
      tags: string[];
    }>;
  };
  audience: {
    eyebrow: string;
    title: string;
    description: string;
    cards: Array<{
      audience: string;
      desc: string;
      points: string[];
    }>;
    rentersTitle: string;
    rentersDescription: string;
  };
  founders: {
    eyebrow: string;
    title: string;
    description: string;
    roles: {
      ceo: string;
      cto: string;
    };
    bios: {
      karim: string[];
      sif: string[];
    };
  };
  student: {
    badge: string;
    title: string;
    description: string;
    cta: string;
    loadingTitle: string;
    loadingDescription: string;
    terminalBadge: string;
    statusDelivered: string;
    statusReady: string;
    statusLive: string;
    uploadPrompt: string;
    uploadButton: string;
    submitButton: string;
    sendingButton: string;
    modelHint: string;
    close: string;
    inputComplete: string;
    inputChoose: string;
    inputType: string;
    send: string;
    creditsReached: string;
    restart: string;
    campus: string;
    typingLabel: string;
    intro: string;
    finish: string;
    cvConfirmed: string;
    cvUploadedPrefix: string;
    thinkingWith: string;
    fallbackPrefix: string;
    fallbackDefault: string;
    submissionFailed: string;
    submissionSuccess: string;
    deliveryProblem: string;
    modelNames: {
      mercury: string;
      neptune: string;
      atlas: string;
    };
    modelRoles: Record<BendoModel, string>;
    modelTaglines: Record<BendoModel, string>;
    atlasComingSoon: string;
    popup: string;
    chatSteps: ChatStep[];
  };
  waitlist: {
    badge: string;
    title: string;
    description: string;
    successTitle: string;
    successDescriptionBefore: string;
    successDescriptionAfter: string;
    emailPlaceholder: string;
    rolePlaceholder: string;
    roles: string[];
    submit: string;
    footnote: string;
  };
  footer: {
    copyright: string;
  };
  preview: {
    closeLabel: string;
    eyebrow: string;
  };
};

const modelConfigs: Record<BendoModel, { thinkingMs: number; typingMs: number; available: boolean }> = {
  "BendoAI Mercury": {
    thinkingMs: 3000,
    typingMs: 1500,
    available: true,
  },
  "BendoAI Neptune": {
    thinkingMs: 5000,
    typingMs: 3000,
    available: true,
  },
  "BendoAI Atlas": {
    thinkingMs: 0,
    typingMs: 0,
    available: false,
  },
};

const showcaseImages = [
  { image: platformListings, accent: BLUE },
  { image: platformManager, accent: GREEN },
  { image: platformTenant, accent: "#f59e0b" },
] as const;

const audienceCardStyles = [
  { color: BLUE, bg: "#eff8ff" },
  { color: GREEN, bg: "#f0fdf4" },
  { color: "#f59e0b", bg: "#fffbeb" },
] as const;

const universityLogos = [
  { name: "Ecole de technologie superieure", src: etsLogo, className: "h-16 sm:h-20" },
  { name: "McGill University", src: mcgillLogo, className: "h-40 sm:h-44" },
  { name: "Universite de Montreal", src: udemLogo, className: "h-28 sm:h-36" },
  { name: "Concordia University", src: concordiaLogo, className: "h-14 sm:h-18" },
  { name: "Universite du Quebec a Montreal", src: uqamLogo, className: "h-10 sm:h-12" },
];

const institutionalPartners = [
  { name: "Ville de Montreal", src: municipalMontreal, className: "max-h-10 sm:max-h-12 max-w-[9rem]" },
  { name: "Ville de Quebec", src: municipalQuebec, className: "max-h-12 sm:max-h-14 max-w-[10rem]" },
  { name: "Ville de Longueuil", src: municipalLongueuil, className: "max-h-12 sm:max-h-14 max-w-[10rem]" },
  { name: "Ville de Laval", src: municipalLaval, className: "max-h-12 sm:max-h-14 max-w-[10rem]" },
  { name: "Ville de Brossard", src: municipalBrossard, className: "max-h-10 sm:max-h-12 max-w-[9rem]" },
  { name: "Ville de Blainville", src: municipalBlainville, className: "max-h-12 sm:max-h-14 max-w-[10rem]" },
] as const;

const initialVolunteerForm: VolunteerFormState = {
  fullName: "",
  studiesWhere: "",
  roleInterest: "",
  whyBendo: "",
  skillStrong: "",
  skillImproving: "",
  proudWork: "",
  noPortfolioProject: "",
  tools: "",
  aiUsage: "",
  excitedWorkOn: "",
  improveSomething: "",
  instructionStyle: "",
  figuredOut: "",
  rentalWrong: "",
  featureIdea: "",
  internshipOutcome: "",
  weeklyCommitment: "",
  links: "",
  interestingFact: "",
  cvFileName: "",
  department: "Operations",
};

const localizedContent: Record<Language, LocalizedContent> = {
  en: {
    nav: {
      items: [
        { href: "#what", label: "What is Bendo" },
        { href: "#overview", label: "Platform" },
        { href: "#who", label: "Who it's for" },
        { href: "#founders", label: "Founders" },
        { href: "#student-talent", label: "Student Talent" },
        { href: "#waitlist", label: "Join Waitlist" },
      ],
      cta: "Join the waitlist",
      languageLabel: "Language",
    },
    hero: {
      badge: "Launching soon across Quebec",
      lineOne: "The smartest way to",
      lineTwo: "rent and manage",
      lineThree: "with AI",
      notLabel: "not",
      brokers: "brokers",
      description:
        "Bendo.ca is an AI-powered rental platform built for Canadian real estate investors, developers, property managers, and the tenants they serve.",
      subDescription:
        "From listing and screening to leases, rent collection, and maintenance, everything lives in one intelligent dashboard.",
      cta: "Join the early access list",
      footnote: "Free to join. No credit card required.",
    },
    partners: {
      title: "Our institutional partners",
    },
    platform: {
      eyebrow: "The platform",
      title: "What is Bendo.ca?",
      features: [
        {
          title: "AI-powered listing and matching",
          desc: "Bendo pairs the right tenants with the right units faster, helping reduce vacancy time and improve lead quality automatically.",
        },
        {
          title: "End-to-end tenant screening",
          desc: "Run Equifax credit checks, income verification, and rental history reviews inside one compliant Canadian workflow.",
        },
        {
          title: "Digital leases and e-signatures",
          desc: "Generate province-specific leases, collect signatures online, and keep every document organized in one place.",
        },
        {
          title: "Automated rent collection",
          desc: "Set up recurring EFT rent payments, monitor confirmations, and manage payouts without chasing cheques or spreadsheets.",
        },
        {
          title: "Maintenance request tracking",
          desc: "Tenants submit requests in-app while landlords assign, track, and close them with a clear communication history.",
        },
        {
          title: "Portfolio analytics",
          desc: "See occupancy, revenue, expenses, and pricing signals across your portfolio in real time from a single view.",
        },
      ],
    },
    overview: {
      eyebrow: "Platform overview",
      title: "One connected experience for listings, operations, and tenants",
      description:
        "Bendo gives every user type a purpose-built interface while keeping data, workflow, and communication aligned behind the scenes.",
      cards: [
        {
          title: "Listing Portal",
          headline: "Make property discovery simple and high-converting",
          description:
            "A polished rental discovery experience where renters browse availability, compare units, and move quickly into application and leasing.",
          tags: ["Search and filter", "Property cards", "Listing-first UX"],
        },
        {
          title: "Property Manager Portal",
          headline: "Run your portfolio from one intelligent workspace",
          description:
            "A centralized control layer for collections, leases, maintenance, portfolio performance, and day-to-day property operations.",
          tags: ["Portfolio dashboard", "Collections and leases", "Maintenance oversight"],
        },
        {
          title: "Tenant Portal",
          headline: "Give tenants a clear, modern self-serve experience",
          description:
            "A streamlined tenant space for lease details, payments, maintenance follow-up, communication, and ongoing account visibility.",
          tags: ["Lease view", "Payment tracking", "Maintenance follow-up"],
        },
      ],
    },
    audience: {
      eyebrow: "Built for you",
      title: "Who Bendo is for",
      description: "Whether you manage one unit or hundreds, Bendo scales with the way you operate.",
      cards: [
        {
          audience: "Real estate investors",
          desc: "Manage multi-unit portfolios, optimize pricing with AI, and track performance across properties from a single dashboard.",
          points: ["Portfolio analytics", "AI pricing insights", "Multi-property dashboard"],
        },
        {
          audience: "Real estate developers",
          desc: "Launch projects faster, centralize leasing operations, and present a polished digital experience for every building.",
          points: ["Project launch campaigns", "Centralized leasing workflows", "Portfolio-ready branding"],
        },
        {
          audience: "Independent landlords",
          desc: "List your property, find stronger tenants faster, collect rent on time, and stay compliant without extra friction.",
          points: ["Tenant screening", "Province-compliant leases", "Automated rent collection"],
        },
      ],
      rentersTitle: "Renters and tenants",
      rentersDescription:
        "Bendo also helps tenants search, apply, sign leases, and pay rent from their phone. A better rental experience starts here.",
    },
    founders: {
      eyebrow: "The founders",
      title: "Built by two lifelong friends with complementary strengths",
      description:
        "Bendo.ca was co-founded by M. Karim Lahnin and Sif D. Marchane through Delanova Ventures Holding Ltd., with a shared focus on practical technology for real estate.",
      roles: {
        ceo: "Co-Founder & CEO",
        cto: "Co-Founder & CTO",
      },
      bios: {
        karim: [
          "Karim studied computer science and mathematics before applying that analytical foundation in finance and trading. After working as an execution trader at one of Canada's largest banks, he brought that experience in strategy, business, capital, and entrepreneurship into the venture.",
          "At Bendo and Delanova Ventures Holding Ltd., he leads overall direction, business development, partnerships, and venture growth.",
        ],
        sif: [
          "Sif pursued computer science with a specialization in software engineering and developed deep expertise as a software architect and engineer. Before co-founding Bendo, he was working as an engineer at one of Canada's largest energy companies.",
          "He leads product development, software architecture, technical infrastructure, and the long-term technology vision behind the platform.",
        ],
      },
    },
    student: {
      badge: "Student Talent Network",
      title: "Join the team before the venture fully launches.",
      description:
        "Bendo is opening early-stage opportunities for students who want more than a line on a resume. Work across real functions, contribute to meaningful execution, and grow inside a live startup environment.",
      cta: "Join the team",
      loadingTitle: "Loading the experience",
      loadingDescription: "BendoAI is preparing your student application terminal.",
      terminalBadge: "Student application terminal",
      statusDelivered: "Delivered",
      statusReady: "Ready to submit",
      statusLive: "Live chat",
      uploadPrompt: "Upload your CV in PDF format, then submit your application when you are ready.",
      uploadButton: "Upload PDF CV",
      submitButton: "Submit application",
      sendingButton: "Sending...",
      modelHint: "Try Mercury for speed or stay with Neptune for balanced reasoning.",
      close: "Close",
      inputComplete: "Conversation complete",
      inputChoose: "Choose one of the options above",
      inputType: "Type your answer",
      send: "Send",
      creditsReached: "All questions completed. We will reset the terminal after we review your application.",
      restart: "Submit another application",
      campus: "Campus talent across leading Quebec universities",
      typingLabel: "BendoAI is typing",
      intro: "Hi, I'm BendoAI :) I'll guide your student application one question at a time. Let's keep this sharp and human.",
      finish: "Thank you. Final step: upload your CV in PDF format below, then send everything through.",
      cvConfirmed: "Perfect. Your CV is attached. You can now submit your application securely.",
      cvUploadedPrefix: "Uploaded CV",
      thinkingWith: "BendoAI is thinking with",
      fallbackPrefix: "Got it",
      fallbackDefault: "Got it.",
      submissionFailed: "Submission failed.",
      submissionSuccess: "Application sent successfully.",
      deliveryProblem: "There was a delivery problem:",
      modelNames: {
        mercury: "BendoAI Mercury",
        neptune: "BendoAI Neptune",
        atlas: "BendoAI Atlas",
      },
      modelRoles: {
        "BendoAI Mercury": "Ultra-fast",
        "BendoAI Neptune": "Balanced",
        "BendoAI Atlas": "Frontier",
      },
      modelTaglines: {
        "BendoAI Mercury": "Fast & efficient",
        "BendoAI Neptune": "Everyday intelligence",
        "BendoAI Atlas": "Frontier intelligence",
      },
      atlasComingSoon: "Coming soon",
      popup: "Try Mercury for speed or stay with Neptune for balanced reasoning.",
      chatSteps: [
        {
          key: "fullName",
          question: "First things first: tell us a little about yourself.",
          placeholder: "Introduce yourself in a few lines",
        },
        {
          key: "studiesWhere",
          question: "What are you studying, and where?",
          placeholder: "Program, school, and current level",
        },
        {
          key: "roleInterest",
          question: "What kind of role are you hoping to explore at Bendo?",
          placeholder: "Operations, sales, product, marketing...",
        },
        {
          key: "whyBendo",
          question: "Why Bendo? What caught your attention about what we're building?",
          placeholder: "Tell us what stood out to you",
        },
        {
          key: "skillStrong",
          question: "What is something you're genuinely strong at?",
          placeholder: "A strength you trust yourself with",
        },
        {
          key: "skillImproving",
          question: "What are you actively trying to get better at right now?",
          placeholder: "A skill or habit you are improving",
        },
        {
          key: "proudWork",
          question: "Show us something you've built, designed, written, organized, sold, or worked on that you're proud of.",
          placeholder: "Share the project, work, or outcome",
        },
        {
          key: "noPortfolioProject",
          question: "No portfolio? No problem. Tell us about a project or idea you worked on.",
          placeholder: "Describe the project or idea",
        },
        {
          key: "tools",
          question: "What tools, technologies, or software are you comfortable using?",
          placeholder: "List the tools you use confidently",
        },
        {
          key: "aiUsage",
          question: "How are you using AI in your work or studies right now?",
          placeholder: "Tell us how AI fits into your workflow",
        },
        {
          key: "excitedWorkOn",
          question: "If you joined Bendo tomorrow, what would you be excited to work on first?",
          placeholder: "What would you jump into first?",
        },
        {
          key: "improveSomething",
          question: "If you noticed something at Bendo that could be much better, what would you do?",
          placeholder: "How would you approach it?",
        },
        {
          key: "instructionStyle",
          question: "Do you work better with step-by-step instructions, or with a goal and room to figure it out? Why?",
          placeholder: "Explain how you work best",
        },
        {
          key: "figuredOut",
          question: "Tell us about a time you had to figure something out without knowing exactly what to do.",
          placeholder: "Share the situation and how you handled it",
        },
        {
          key: "rentalWrong",
          question: "What is one thing most rental platforms still get wrong?",
          placeholder: "Your view on the market",
        },
        {
          key: "featureIdea",
          question: "If you could add one feature to Bendo, what would you build?",
          placeholder: "Describe the feature and why it matters",
        },
        {
          key: "internshipOutcome",
          question: "What do you want to leave this internship knowing or being able to do?",
          placeholder: "What growth are you aiming for?",
        },
        {
          key: "weeklyCommitment",
          question: "How much time could you realistically commit each week?",
          placeholder: "Hours per week",
        },
        {
          key: "links",
          question: "Drop your LinkedIn, GitHub, portfolio, website, or anything else you'd like us to review.",
          placeholder: "Paste any relevant links",
        },
        {
          key: "interestingFact",
          question: "Last one: tell us something interesting about you that your resume probably does not.",
          placeholder: "Something memorable about you",
        },
      ],
    },
    waitlist: {
      badge: "Now accepting early access signups",
      title: "Be first when we launch",
      description:
        "Join the Bendo.ca early access list. We'll notify you when we go live, and early members get priority onboarding and founding-member pricing.",
      successTitle: "You're on the list!",
      successDescriptionBefore: "We'll reach out to",
      successDescriptionAfter: "when Bendo.ca launches. Thanks for your interest.",
      emailPlaceholder: "your@email.com",
      rolePlaceholder: "I am a... (optional)",
      roles: [
        "Real estate investor",
        "Property developer / builder",
        "Independent landlord",
        "Property manager",
        "Renter / tenant",
        "Other",
      ],
      submit: "Join the early access list",
      footnote: "No spam, ever. Unsubscribe at any time. Ottawa, Canada",
    },
    footer: {
      copyright: "Copyright 2026 Bendo Technologies Inc. by Delanova Ventures Holding Ltd.",
    },
    preview: {
      closeLabel: "Close image preview",
      eyebrow: "Platform preview",
    },
  },
  fr: {
    nav: {
      items: [
        { href: "#what", label: "Bendo en bref" },
        { href: "#overview", label: "Plateforme" },
        { href: "#who", label: "Pour qui" },
        { href: "#founders", label: "Fondateurs" },
        { href: "#student-talent", label: "Talents étudiants" },
        { href: "#waitlist", label: "Liste d'attente" },
      ],
      cta: "Rejoindre la liste",
      languageLabel: "Langue",
    },
    hero: {
      badge: "Lancement prochain au Québec",
      lineOne: "La façon la plus intelligente de",
      lineTwo: "louer et gérer",
      lineThree: "avec l'IA",
      notLabel: "pas",
      brokers: "des courtiers",
      description:
        "Bendo.ca est une plateforme locative propulsée par l'IA, conçue pour les investisseurs immobiliers, promoteurs, gestionnaires et locataires du marché canadien.",
      subDescription:
        "De la mise en ligne à la sélection des locataires, en passant par les baux, les loyers et l'entretien, tout est réuni dans un seul tableau de bord intelligent.",
      cta: "Rejoindre l'accès anticipé",
      footnote: "Inscription gratuite. Aucune carte de crédit requise.",
    },
    partners: {
      title: "Nos partenaires institutionnels",
    },
    platform: {
      eyebrow: "La plateforme",
      title: "Qu'est-ce que Bendo.ca?",
      features: [
        {
          title: "Mises en ligne et appariement par IA",
          desc: "Bendo aide à relier plus vite les bons locataires aux bonnes unités, afin de réduire la vacance et d'améliorer la qualité des demandes.",
        },
        {
          title: "Vérification complète des locataires",
          desc: "Lancez les vérifications Equifax, la validation des revenus et l'historique locatif dans un seul parcours conforme et conçu au Canada.",
        },
        {
          title: "Baux numériques et signatures électroniques",
          desc: "Générez des baux adaptés à chaque province, recueillez les signatures en ligne et conservez tous les documents au même endroit.",
        },
        {
          title: "Perception automatisée des loyers",
          desc: "Mettez en place des paiements EFT récurrents, suivez les confirmations et gérez les versements sans chèques ni feuilles de calcul.",
        },
        {
          title: "Suivi des demandes d'entretien",
          desc: "Les locataires soumettent leurs demandes dans l'application et les propriétaires peuvent les assigner, les suivre et les fermer avec un historique clair.",
        },
        {
          title: "Analytique de portefeuille",
          desc: "Consultez en temps réel l'occupation, les revenus, les dépenses et les signaux de tarification de l'ensemble de votre portefeuille.",
        },
      ],
    },
    overview: {
      eyebrow: "Vue d'ensemble",
      title: "Une expérience connectée pour les annonces, l'exploitation et les locataires",
      description:
        "Bendo offre à chaque type d'utilisateur une interface pensée pour son rôle, tout en gardant les données, les flux de travail et les échanges parfaitement alignés.",
      cards: [
        {
          title: "Portail des annonces",
          headline: "Simplifier la découverte des logements et mieux convertir",
          description:
            "Une expérience de recherche soignée où les locataires peuvent parcourir les disponibilités, comparer les unités et passer rapidement à la candidature puis à la location.",
          tags: ["Recherche et filtres", "Cartes d'annonces", "UX orientée conversion"],
        },
        {
          title: "Portail de gestion",
          headline: "Piloter son portefeuille depuis un seul espace intelligent",
          description:
            "Un centre de contrôle unique pour les loyers, les baux, l'entretien, la performance du portefeuille et les opérations quotidiennes.",
          tags: ["Tableau de bord portefeuille", "Loyers et baux", "Suivi de l'entretien"],
        },
        {
          title: "Portail locataire",
          headline: "Offrir aux locataires une expérience autonome et moderne",
          description:
            "Un espace clair pour consulter le bail, suivre les paiements, faire un suivi d'entretien, communiquer et garder une visibilité continue sur son dossier.",
          tags: ["Vue du bail", "Suivi des paiements", "Suivi des entretiens"],
        },
      ],
    },
    audience: {
      eyebrow: "Conçu pour vous",
      title: "À qui s'adresse Bendo",
      description: "Que vous gériez une seule porte ou des centaines, Bendo s'adapte à votre façon d'opérer.",
      cards: [
        {
          audience: "Investisseurs immobiliers",
          desc: "Gérez des portefeuilles multilogements, optimisez vos prix avec l'IA et suivez la performance de vos immeubles dans un seul tableau de bord.",
          points: ["Analytique de portefeuille", "Insights de tarification IA", "Vue multi-immeubles"],
        },
        {
          audience: "Promoteurs immobiliers",
          desc: "Lancez vos projets plus vite, centralisez la mise en location et présentez une expérience numérique cohérente pour chaque bâtiment.",
          points: ["Campagnes de lancement", "Parcours locatif centralisé", "Image de marque portefeuille"],
        },
        {
          audience: "Propriétaires indépendants",
          desc: "Affichez votre logement, trouvez plus vite de bons locataires, percevez les loyers à temps et restez conforme sans lourdeur administrative.",
          points: ["Sélection des locataires", "Baux conformes à la province", "Perception automatisée des loyers"],
        },
      ],
      rentersTitle: "Locataires",
      rentersDescription:
        "Bendo aide aussi les locataires à chercher un logement, soumettre une candidature, signer leur bail et payer leur loyer directement depuis leur téléphone.",
    },
    founders: {
      eyebrow: "Les fondateurs",
      title: "Une entreprise bâtie par deux amis de longue date aux forces complémentaires",
      description:
        "Bendo.ca a été cofondée par M. Karim Lahnin et Sif D. Marchane au sein de Delanova Ventures Holding Ltd., avec une même volonté de créer une technologie utile et concrète pour l'immobilier.",
      roles: {
        ceo: "Cofondateur et chef de la direction",
        cto: "Cofondateur et chef de la technologie",
      },
      bios: {
        karim: [
          "Karim a étudié l'informatique et les mathématiques avant d'appliquer cette base analytique au monde de la finance et du trading. Après avoir travaillé comme execution trader dans l'une des plus grandes banques du Canada, il a mis cette expérience en stratégie, en affaires, en capital et en entrepreneuriat au service du projet.",
          "Chez Bendo et Delanova Ventures Holding Ltd., il dirige l'orientation globale, le développement des affaires, les partenariats et la croissance de l'entreprise.",
        ],
        sif: [
          "Sif a poursuivi des études en informatique avec une spécialisation en génie logiciel et a développé une expertise approfondie comme architecte et ingénieur logiciel. Avant de cofonder Bendo, il travaillait comme ingénieur au sein de l'une des plus grandes entreprises énergétiques du Canada.",
          "Il dirige le développement produit, l'architecture logicielle, l'infrastructure technique et la vision technologique à long terme derrière la plateforme.",
        ],
      },
    },
    student: {
      badge: "Réseau de talents étudiants",
      title: "Rejoignez l'équipe avant le lancement complet de l'entreprise.",
      description:
        "Bendo ouvre des opportunités de démarrage à des étudiants qui cherchent plus qu'une ligne sur un CV. Travaillez sur de vraies fonctions, contribuez à l'exécution et développez-vous dans un environnement startup bien réel.",
      cta: "Rejoindre l'équipe",
      loadingTitle: "Chargement de l'expérience",
      loadingDescription: "BendoAI prépare votre terminal de candidature étudiante.",
      terminalBadge: "Terminal de candidature étudiante",
      statusDelivered: "Envoyé",
      statusReady: "Prêt à soumettre",
      statusLive: "Clavardage en direct",
      uploadPrompt: "Téléversez votre CV en format PDF, puis soumettez votre candidature lorsque vous êtes prêt.",
      uploadButton: "Téléverser le CV PDF",
      submitButton: "Soumettre la candidature",
      sendingButton: "Envoi en cours...",
      modelHint: "Choisissez Mercury pour la vitesse ou Neptune pour un raisonnement plus équilibré.",
      close: "Fermer",
      inputComplete: "Conversation terminée",
      inputChoose: "Choisissez l'une des options ci-dessus",
      inputType: "Saisissez votre réponse",
      send: "Envoyer",
      creditsReached: "Toutes les questions sont complétées. Nous réinitialiserons le terminal après l'évaluation de votre candidature.",
      restart: "Soumettre une autre candidature",
      campus: "Talents campus issus des grandes universités du Québec",
      typingLabel: "BendoAI est en train d'écrire",
      intro: "Bonjour, je suis BendoAI :) Je vais vous guider dans votre candidature étudiante, une question à la fois.",
      finish: "Merci. Dernière étape : téléversez votre CV en PDF ci-dessous, puis envoyez votre candidature.",
      cvConfirmed: "Parfait. Votre CV est bien joint. Vous pouvez maintenant soumettre votre candidature en toute sécurité.",
      cvUploadedPrefix: "CV téléversé",
      thinkingWith: "BendoAI réfléchit avec",
      fallbackPrefix: "C'est noté",
      fallbackDefault: "C'est noté.",
      submissionFailed: "Échec de l'envoi.",
      submissionSuccess: "Candidature envoyée avec succès.",
      deliveryProblem: "Un problème est survenu lors de l'envoi :",
      modelNames: {
        mercury: "BendoAI Mercury",
        neptune: "BendoAI Neptune",
        atlas: "BendoAI Atlas",
      },
      modelRoles: {
        "BendoAI Mercury": "Ultra-rapide",
        "BendoAI Neptune": "Équilibré",
        "BendoAI Atlas": "Frontière",
      },
      modelTaglines: {
        "BendoAI Mercury": "Rapide et efficace",
        "BendoAI Neptune": "Intelligence du quotidien",
        "BendoAI Atlas": "Intelligence de pointe",
      },
      atlasComingSoon: "Bientôt disponible",
      popup: "Choisissez Mercury pour la vitesse ou Neptune pour un raisonnement plus équilibré.",
      chatSteps: [
        {
          key: "fullName",
          question: "Commençons simplement : parlez-nous un peu de vous.",
          placeholder: "Présentez-vous en quelques lignes",
        },
        {
          key: "studiesWhere",
          question: "Qu'étudiez-vous, et dans quel établissement?",
          placeholder: "Programme, établissement et niveau actuel",
        },
        {
          key: "roleInterest",
          question: "Quel type de rôle aimeriez-vous explorer chez Bendo?",
          placeholder: "Opérations, ventes, produit, marketing...",
        },
        {
          key: "whyBendo",
          question: "Pourquoi Bendo? Qu'est-ce qui vous interpelle dans ce que nous construisons?",
          placeholder: "Dites-nous ce qui vous a marqué",
        },
        {
          key: "skillStrong",
          question: "Quelle est une vraie force chez vous?",
          placeholder: "Une compétence sur laquelle vous pouvez compter",
        },
        {
          key: "skillImproving",
          question: "Sur quoi travaillez-vous activement pour vous améliorer?",
          placeholder: "Une compétence ou une habitude en progression",
        },
        {
          key: "proudWork",
          question: "Montrez-nous quelque chose que vous avez construit, conçu, écrit, organisé, vendu ou mené et dont vous êtes fier.",
          placeholder: "Partagez le projet, le travail ou le résultat",
        },
        {
          key: "noPortfolioProject",
          question: "Pas de portfolio? Aucun problème. Parlez-nous d'un projet ou d'une idée sur laquelle vous avez travaillé.",
          placeholder: "Décrivez le projet ou l'idée",
        },
        {
          key: "tools",
          question: "Quels outils, technologies ou logiciels utilisez-vous avec aisance?",
          placeholder: "Listez les outils que vous maîtrisez",
        },
        {
          key: "aiUsage",
          question: "Comment utilisez-vous l'IA dans vos études ou votre travail en ce moment?",
          placeholder: "Expliquez comment l'IA s'intègre à votre méthode",
        },
        {
          key: "excitedWorkOn",
          question: "Si vous rejoigniez Bendo demain, sur quoi auriez-vous envie de travailler en premier?",
          placeholder: "Sur quoi plongeriez-vous d'abord?",
        },
        {
          key: "improveSomething",
          question: "Si vous remarquiez quelque chose chez Bendo qui pourrait être nettement meilleur, que feriez-vous?",
          placeholder: "Quelle serait votre approche?",
        },
        {
          key: "instructionStyle",
          question: "Préférez-vous des consignes détaillées, ou un objectif clair avec la liberté de trouver le chemin? Pourquoi?",
          placeholder: "Expliquez votre façon de travailler",
        },
        {
          key: "figuredOut",
          question: "Parlez-nous d'un moment où vous avez dû trouver une solution sans savoir exactement comment vous y prendre.",
          placeholder: "Décrivez la situation et votre démarche",
        },
        {
          key: "rentalWrong",
          question: "Selon vous, quelle erreur la plupart des plateformes locatives continuent-elles de faire?",
          placeholder: "Votre point de vue sur le marché",
        },
        {
          key: "featureIdea",
          question: "Si vous pouviez ajouter une seule fonctionnalité à Bendo, laquelle construiriez-vous?",
          placeholder: "Décrivez la fonctionnalité et sa valeur",
        },
        {
          key: "internshipOutcome",
          question: "Que voulez-vous savoir faire ou maîtriser à la fin de ce stage?",
          placeholder: "Quelle progression recherchez-vous?",
        },
        {
          key: "weeklyCommitment",
          question: "Combien de temps pourriez-vous consacrer de façon réaliste chaque semaine?",
          placeholder: "Heures par semaine",
        },
        {
          key: "links",
          question: "Partagez votre LinkedIn, GitHub, portfolio, site web ou toute autre ressource que vous souhaitez nous montrer.",
          placeholder: "Collez vos liens pertinents",
        },
        {
          key: "interestingFact",
          question: "Dernière question : dites-nous quelque chose d'intéressant sur vous que votre CV ne raconte probablement pas.",
          placeholder: "Quelque chose de mémorable à votre sujet",
        },
      ],
    },
    waitlist: {
      badge: "Les inscriptions à l'accès anticipé sont ouvertes",
      title: "Soyez parmi les premiers au lancement",
      description:
        "Rejoignez la liste d'accès anticipé de Bendo.ca. Nous vous informerons dès l'ouverture, et les premiers inscrits bénéficieront d'un accompagnement prioritaire et d'un tarif fondateur.",
      successTitle: "Vous êtes sur la liste!",
      successDescriptionBefore: "Nous communiquerons avec",
      successDescriptionAfter: "lors du lancement de Bendo.ca. Merci pour votre intérêt.",
      emailPlaceholder: "votre@email.com",
      rolePlaceholder: "Je suis... (optionnel)",
      roles: [
        "Investisseur immobilier",
        "Promoteur / Développeur immobilier",
        "Propriétaire indépendant",
        "Gestionnaire immobilier",
        "Locataire",
        "Autre",
      ],
      submit: "Rejoindre l'accès anticipé",
      footnote: "Aucun pourriel. Désabonnement possible en tout temps. Ottawa, Canada",
    },
    footer: {
      copyright: "Copyright 2026 Bendo Technologies Inc. par Delanova Ventures Holding Ltd.",
    },
    preview: {
      closeLabel: "Fermer l'aperçu de l'image",
      eyebrow: "Aperçu de la plateforme",
    },
  },
};

const extendedRentalContent = {
  en: {
    operations: {
      eyebrow: "Rental operations",
      title: "Everything you need to manage rentals",
      description:
        "Bendo gives landlords the tools to manage rental operations without jumping between multiple platforms.",
      items: [
        "Manage properties",
        "Manage tenants",
        "Create and store leases",
        "Collect rent",
        "Track payments",
        "Manage maintenance requests",
        "Track expenses",
        "Store documents",
        "Communicate with tenants",
        "Review rental activity",
        "Access reports and insights",
      ],
    },
    products: {
      eyebrow: "Core products",
      title: "Built to cover payments, screening, trust, and records",
      cards: [
        {
          name: "Bendo Pay",
          description:
            "Collect and manage rent directly through Bendo while tracking every payment from one dashboard.",
          points: [
            "See when rent was paid",
            "Track outstanding balances",
            "Schedule automatic payments",
            "Maintain a complete payment history",
          ],
        },
        {
          name: "Bendo Flex",
          description:
            "Eligible tenants can divide rent into smaller scheduled payments while landlords keep a structured collection flow.",
          points: [
            "Choose a schedule that better matches income",
            "Split eligible rent payments",
            "Reduce payment chasing",
            "Improve visibility into payment activity",
          ],
        },
        {
          name: "Bendo Verify",
          description:
            "Bring identity verification and tenant screening together so landlords can make more informed rental decisions.",
          points: [
            "Government ID verification",
            "Identity and liveness verification",
            "Credit screening integrations",
            "Rental history and tenant consent management",
          ],
        },
        {
          name: "Bendo Tenant Passport",
          description:
            "Create a portable rental profile based on verified activity inside Bendo that tenants can choose to share.",
          points: [
            "Verified identity",
            "Recorded rent payments",
            "On-time payment percentage",
            "Verified rental references",
          ],
        },
        {
          name: "Bendo Score",
          description:
            "A rental-focused scoring system in development designed to give landlords a clearer view of reliability.",
          points: [
            "Rent payment history",
            "Rental history",
            "Outstanding balances",
            "Previous tenancy performance",
          ],
        },
        {
          name: "Bendo CaseFile",
          description:
            "Turn rent records, notices, messages, and documents into a structured case file when disputes become serious.",
          points: [
            "Missed and late payments",
            "Communications and notices",
            "Lease and maintenance records",
            "Timeline, summary, and evidence index with BendoAI",
          ],
        },
      ],
    },
    trust: {
      eyebrow: "Trust and history",
      title: "Your rental history should follow you",
      description:
        "Bendo combines tenant history, screening, payment performance, and identity into a shareable trust profile.",
      stats: [
        "Identity Verified",
        "Income Verified",
        "Credit Screening Completed",
        "Rental History 4 Years",
        "On Time Payments 97%",
        "Outstanding Rent $0",
        "Completed Tenancies 3",
        "Bendo Score 86 out of 100",
      ],
      footnote:
        "Tenants control when their profile is shared with another landlord, while landlords get better information in one place.",
    },
    aiMaintenance: {
      eyebrow: "Powered by BendoAI",
      title: "AI assistance and maintenance without the chaos",
      description:
        "BendoAI works across the platform to summarize tenant activity, review payment history, find documents, prepare reports, and build dispute timelines using information already stored inside your account.",
      maintenanceTitle: "Maintenance without the chaos",
      maintenanceDescription:
        "Tenants can submit maintenance requests directly through Bendo while landlords review the request, communicate, assign work, and maintain a complete history of the issue.",
      maintenancePoints: [
        "Create maintenance requests",
        "Upload photos and documents",
        "Track request status",
        "Communicate inside the request",
        "Assign contractors",
        "Store invoices",
      ],
    },
    journey: {
      eyebrow: "Rental journey",
      title: "One platform for the entire rental relationship",
      steps: ["Find", "Apply", "Verify", "Lease", "Pay", "Flex", "Build", "Manage", "Resolve"],
      descriptions: [
        "Discover rental opportunities",
        "Submit your rental profile",
        "Confirm identity and complete screening",
        "Manage tenancy documents",
        "Collect and track rent through Bendo Pay",
        "Access eligible flexible payment options",
        "Create a verified rental history",
        "Handle maintenance, documents and communication",
        "Organize rental records with Bendo CaseFile",
      ],
    },
    closing: {
      eyebrow: "Why Bendo",
      title: "One account. One rental history. One platform.",
      description:
        "Traditional property management software focuses mainly on the property. Bendo is designed around the entire rental relationship for landlords and tenants.",
      tags: [
        "Property management",
        "Rent payments",
        "Tenant verification",
        "Rental history",
        "Flexible payments",
        "Maintenance",
        "Tenant reputation",
        "AI powered rental tools",
        "Dispute organization",
      ],
    },
  },
  fr: {
    operations: {
      eyebrow: "Operations locatives",
      title: "Tout ce qu'il faut pour gérer la location",
      description:
        "Bendo donne aux propriétaires les outils pour gérer leurs opérations locatives sans passer d'une plateforme à l'autre.",
      items: [
        "Gérer les propriétés",
        "Gérer les locataires",
        "Créer et stocker les baux",
        "Collecter le loyer",
        "Suivre les paiements",
        "Gérer les demandes d'entretien",
        "Suivre les dépenses",
        "Stocker les documents",
        "Communiquer avec les locataires",
        "Consulter l'activité locative",
        "Accéder aux rapports et aux analyses",
      ],
    },
    products: {
      eyebrow: "Produits principaux",
      title: "Conçu pour les paiements, la vérification, la confiance et les dossiers",
      cards: [
        {
          name: "Bendo Pay",
          description:
            "Collectez et gérez les loyers directement dans Bendo tout en suivant chaque paiement depuis un seul tableau de bord.",
          points: [
            "Voir quand le loyer a été payé",
            "Suivre les soldes impayés",
            "Planifier des paiements automatiques",
            "Conserver un historique complet des paiements",
          ],
        },
        {
          name: "Bendo Flex",
          description:
            "Les locataires admissibles peuvent fractionner leur loyer en paiements planifiés plus petits, tout en gardant une collecte structurée pour le propriétaire.",
          points: [
            "Choisir un calendrier adapté au revenu",
            "Fractionner les paiements admissibles",
            "Réduire les suivis de paiement",
            "Mieux voir l'activité de paiement",
          ],
        },
        {
          name: "Bendo Verify",
          description:
            "Regroupez la vérification d'identité et le filtrage des locataires pour prendre de meilleures décisions locatives.",
          points: [
            "Vérification de pièce d'identité",
            "Vérification d'identité et de présence",
            "Intégrations de vérification de crédit",
            "Historique locatif et gestion du consentement",
          ],
        },
        {
          name: "Bendo Tenant Passport",
          description:
            "Créez un profil locatif portable basé sur l'activité vérifiée dans Bendo que le locataire peut choisir de partager.",
          points: [
            "Identité vérifiée",
            "Paiements de loyer enregistrés",
            "Pourcentage de paiements à temps",
            "Références locatives vérifiées",
          ],
        },
        {
          name: "Bendo Score",
          description:
            "Un système de pointage locatif en développement pour offrir une vision plus claire de la fiabilité du locataire.",
          points: [
            "Historique des paiements de loyer",
            "Historique locatif",
            "Soldes impayés",
            "Performance des locations précédentes",
          ],
        },
        {
          name: "Bendo CaseFile",
          description:
            "Transformez paiements, avis, messages et documents en dossier structuré lorsque les litiges deviennent sérieux.",
          points: [
            "Paiements manqués et en retard",
            "Communications et avis",
            "Documents de bail et d'entretien",
            "Chronologie, résumé et index des preuves avec BendoAI",
          ],
        },
      ],
    },
    trust: {
      eyebrow: "Confiance et historique",
      title: "Votre historique locatif devrait vous suivre",
      description:
        "Bendo regroupe l'historique locatif, la vérification, les paiements et l'identité dans un profil de confiance partageable.",
      stats: [
        "Identité vérifiée",
        "Revenu vérifié",
        "Vérification de crédit complétée",
        "Historique locatif 4 ans",
        "Paiements à temps 97 %",
        "Loyer impayé 0 $",
        "Locations complétées 3",
        "Bendo Score 86 sur 100",
      ],
      footnote:
        "Les locataires contrôlent le partage de leur profil avec un futur propriétaire, tandis que les propriétaires obtiennent de meilleures informations.",
    },
    aiMaintenance: {
      eyebrow: "Propulsé par BendoAI",
      title: "Assistance IA et entretien sans chaos",
      description:
        "BendoAI aide à résumer l'activité des locataires, revoir l'historique des paiements, trouver des documents, préparer des rapports et construire des chronologies de litige à partir des données déjà stockées.",
      maintenanceTitle: "L'entretien sans chaos",
      maintenanceDescription:
        "Les locataires peuvent soumettre des demandes d'entretien directement dans Bendo pendant que les propriétaires gèrent le suivi complet du dossier.",
      maintenancePoints: [
        "Créer des demandes d'entretien",
        "Téléverser des photos et documents",
        "Suivre l'état de la demande",
        "Communiquer dans la demande",
        "Assigner des entrepreneurs",
        "Stocker les factures",
      ],
    },
    journey: {
      eyebrow: "Parcours locatif",
      title: "Une seule plateforme pour toute la relation locative",
      steps: ["Trouver", "Postuler", "Vérifier", "Bail", "Payer", "Flex", "Construire", "Gérer", "Résoudre"],
      descriptions: [
        "Découvrir des occasions locatives",
        "Soumettre votre profil locatif",
        "Confirmer l'identité et compléter la vérification",
        "Gérer les documents de location",
        "Collecter et suivre le loyer avec Bendo Pay",
        "Accéder aux options de paiement flexibles admissibles",
        "Créer un historique locatif vérifié",
        "Gérer l'entretien, les documents et la communication",
        "Organiser les dossiers locatifs avec Bendo CaseFile",
      ],
    },
    closing: {
      eyebrow: "Pourquoi Bendo",
      title: "Un compte. Un historique locatif. Une plateforme.",
      description:
        "Les logiciels traditionnels de gestion immobilière se concentrent surtout sur la propriété. Bendo est conçu autour de toute la relation locative pour les propriétaires et les locataires.",
      tags: [
        "Gestion locative",
        "Paiements de loyer",
        "Vérification des locataires",
        "Historique locatif",
        "Paiements flexibles",
        "Entretien",
        "Réputation locative",
        "Outils locatifs propulsés par l'IA",
        "Organisation des litiges",
      ],
    },
  },
} as const;

const mobileAppContent = {
  en: {
    eyebrow: "Mobile apps coming soon",
    title: "Bendo will be available on mobile too.",
    description:
      "Alongside the web version, Bendo mobile apps are coming soon so landlords and tenants can manage rentals on the go.",
    points: [
      "Planned availability on Google Play",
      "Planned availability on the Apple App Store",
      "Access your rental activity from mobile and web",
    ],
  },
  fr: {
    eyebrow: "Applications mobiles bientôt disponibles",
    title: "Bendo sera aussi disponible sur mobile.",
    description:
      "En plus de la version web, les applications mobiles de Bendo arrivent bientôt pour permettre aux propriétaires et aux locataires de gérer la location en déplacement.",
    points: [
      "Disponibilité prévue sur Google Play",
      "Disponibilité prévue sur l'App Store d'Apple",
      "Accès à votre activité locative sur mobile et sur le web",
    ],
  },
} as const;

function getNextStepIndex(startIndex: number, steps: ChatStep[], answers: VolunteerFormState) {
  let index = startIndex;
  while (index < steps.length) {
    const value = answers[steps[index].key];
    if (typeof value !== "string" || value.trim().length === 0) {
      return index;
    }
    index += 1;
  }
  return -1;
}

function createAssistantMessage(stepIndex: number, steps: ChatStep[]): ChatMessage {
  const step = steps[stepIndex];
  return {
    id: `assistant-${step.key}-${stepIndex}`,
    role: "assistant",
    text: step.question,
    options: step.options,
  };
}

function getEffectiveQuestionTotal(steps: ChatStep[]) {
  return steps.length;
}

function getAnsweredQuestionCount(steps: ChatStep[], answers: VolunteerFormState) {
  return steps.filter((step) => {
    const value = answers[step.key];
    return typeof value === "string" && value.trim().length > 0;
  }).length;
}

function detectBrowserLanguage(): Language {
  if (typeof window === "undefined") return "en";
  const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (storedLanguage === "en" || storedLanguage === "fr") return storedLanguage;
  return window.navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

function buildInitialChatMessages(copy: LocalizedContent["student"], steps: ChatStep[]): ChatMessage[] {
  return [
    {
      id: "assistant-intro",
      role: "assistant",
      text: copy.intro,
    },
    createAssistantMessage(0, steps),
  ];
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() => detectBrowserLanguage());
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [activePreview, setActivePreview] = useState<{ src: string; title: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState("Operations");
  const [volunteerSubmitted, setVolunteerSubmitted] = useState(false);
  const [volunteerForm, setVolunteerForm] = useState<VolunteerFormState>(initialVolunteerForm);
  const [volunteerCvFile, setVolunteerCvFile] = useState<File | null>(null);
  const [submissionState, setSubmissionState] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentStepIndex, setStudentStepIndex] = useState(0);

  const copy = localizedContent[language];
  const rentalCopy = extendedRentalContent[language];
  const mobileCopy = mobileAppContent[language];
  const chatSteps = copy.student.chatSteps;

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language === "fr" ? "fr-CA" : "en-CA";
  }, [language]);

  const handleLanguageChange = (nextLanguage: Language) => {
    if (nextLanguage === language) return;
    setLanguage(nextLanguage);
    setMenuOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setSubmitted(true);
  };

  const handleVolunteerInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setVolunteerForm((current) => ({
      ...current,
      [name]: value,
      department: name === "roleInterest" ? value : current.department,
    }));

    if (name === "roleInterest") {
      setSelectedDepartment(value);
    }
  };

  const handleCvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setVolunteerCvFile(file ?? null);
    setVolunteerForm((current) => ({
      ...current,
      cvFileName: file?.name ?? "",
    }));
  };

  const submitVolunteerApplication = async () => {
    if (submissionState === "submitting" || !volunteerCvFile) return;

    try {
      setSubmissionState("submitting");
      setSubmissionMessage("");

      const formData = new FormData();
      formData.append(
        "application",
        JSON.stringify({
          ...volunteerForm,
          department: volunteerForm.department || selectedDepartment,
          language,
        }),
      );
      if (volunteerCvFile) {
        formData.append("cv", volunteerCvFile);
      }

      const response = await fetch(SUBMISSION_ENDPOINT, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.message || copy.student.submissionFailed);
      }

      setVolunteerSubmitted(true);
      setSubmissionState("success");
      setSubmissionMessage(data.message || copy.student.submissionSuccess);
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.student.submissionFailed;
      setSubmissionState("error");
      setSubmissionMessage(message);
    }
  };

  const resetVolunteerApplication = () => {
    setVolunteerForm(initialVolunteerForm);
    setSelectedDepartment("Operations");
    setVolunteerSubmitted(false);
    setVolunteerCvFile(null);
    setSubmissionState("idle");
    setSubmissionMessage("");
    setStudentStepIndex(0);
  };

  const formProgress = getAnsweredQuestionCount(chatSteps, volunteerForm);
  const formTotal = getEffectiveQuestionTotal(chatSteps);
  const currentStudentStep = chatSteps[studentStepIndex] ?? null;
  const studentQuestionCount = chatSteps.length;
  const isUploadStep = studentStepIndex >= studentQuestionCount;
  const isFinalSubmitStep = isUploadStep && !volunteerSubmitted;
  const roleOptions =
    language === "fr"
      ? [
          { value: "Operations", label: "Opérations" },
          { value: "Marketing", label: "Marketing" },
          { value: "Sales", label: "Ventes" },
          { value: "Relationship Building", label: "Partenariats" },
          { value: "IT Support", label: "Support TI" },
          { value: "Tech development", label: "Développement technologique" },
        ]
      : [
          { value: "Operations", label: "Operations" },
          { value: "Marketing", label: "Marketing" },
          { value: "Sales", label: "Sales" },
          { value: "Relationship Building", label: "Relationship Building" },
          { value: "IT Support", label: "IT Support" },
          { value: "Tech development", label: "Tech development" },
        ];

  const openStudentModal = () => {
    setStudentModalOpen(true);
  };

  const closeStudentModal = () => {
    setStudentModalOpen(false);
  };

  const handleStudentStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentStudentStep) {
      return;
    }

    const currentValue = String(volunteerForm[currentStudentStep.key] ?? "").trim();

    if (!currentValue) {
      return;
    }

    setStudentStepIndex((current) => Math.min(current + 1, studentQuestionCount));
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      <nav className="sticky top-0 z-50 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <img src={bendoLogo} alt="Bendo.ca" className="h-9 w-auto object-contain" />

          <div className="hidden items-center gap-6 text-sm font-medium text-slate-500 lg:flex">
            {copy.nav.items.map((item) => (
              <a key={item.href} href={item.href} className="transition-colors hover:text-[#1a8fe3]">
                {item.label}
              </a>
            ))}
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
              {(["en", "fr"] as const).map((langOption) => (
                <button
                  key={langOption}
                  type="button"
                  onClick={() => handleLanguageChange(langOption)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    language === langOption ? "text-white" : "text-slate-500"
                  }`}
                  style={language === langOption ? { background: BLUE } : undefined}
                  aria-label={`${copy.nav.languageLabel}: ${langOption.toUpperCase()}`}
                >
                  {langOption.toUpperCase()}
                </button>
              ))}
            </div>

            <a
              href="/auth/signin"
              className="text-sm font-semibold text-slate-600 transition-colors hover:text-[#1a8fe3]"
            >
              {language === "fr" ? "Se connecter" : "Sign in"}
            </a>

            <a
              href="#waitlist"
              className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: BLUE }}
            >
              {copy.nav.cta}
            </a>
          </div>

          <button
            type="button"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
          >
            {menuOpen ? (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-slate-100 bg-white px-5 py-4 md:hidden">
            <div className="mb-4 inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
              {(["en", "fr"] as const).map((langOption) => (
                <button
                  key={langOption}
                  type="button"
                  onClick={() => handleLanguageChange(langOption)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    language === langOption ? "text-white" : "text-slate-500"
                  }`}
                  style={language === langOption ? { background: BLUE } : undefined}
                >
                  {langOption.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-3">
              {copy.nav.items.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="py-1.5 text-sm font-medium text-slate-700"
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
              <a
                href="/auth/signin"
                className="py-1.5 text-sm font-semibold text-slate-700"
                onClick={() => setMenuOpen(false)}
              >
                {language === "fr" ? "Se connecter" : "Sign in"}
              </a>
              <a
                href="#waitlist"
                className="mt-2 rounded-full py-3 text-center text-sm font-semibold text-white"
                style={{ background: BLUE }}
                onClick={() => setMenuOpen(false)}
              >
                {copy.nav.cta}
              </a>
            </div>
          </div>
        )}
      </nav>

      <section className="relative overflow-hidden px-5 pb-12 pt-16 text-center sm:pb-14 sm:pt-20">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(26,143,227,0.10) 0%, transparent 70%)",
          }}
        />

        <div className="relative mx-auto max-w-3xl">
          <div
            className="mb-6 inline-flex max-w-full items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-1.5 text-[11px] font-semibold sm:mb-7 sm:text-xs"
            style={{ color: BLUE }}
          >
            <span>{copy.hero.badge}</span>
          </div>

          <h1
            className="mb-5 text-3xl font-bold leading-tight text-slate-900 sm:text-5xl md:text-6xl"
            style={{ fontFamily: "'DM Sans', sans-serif", letterSpacing: "-0.02em" }}
          >
            <span className="block">{copy.hero.lineOne}</span>
            <span className="block" style={{ color: BLUE }}>
              {copy.hero.lineTwo}
            </span>{" "}
            <span className="bendo-ai-link inline-flex items-center" style={{ color: LIME }}>
              {copy.hero.lineThree}
            </span>
            <span className="mt-2 block text-base font-semibold text-slate-900 sm:text-[1.45rem]">
              {copy.hero.notLabel}{" "}
              <span className="text-red-500 line-through decoration-2 decoration-red-500">{copy.hero.brokers}</span>
            </span>
          </h1>

          <p className="mx-auto mb-4 max-w-2xl text-base leading-relaxed text-slate-500 sm:text-lg">
            {copy.hero.description}
          </p>

          <p className="mx-auto mb-8 max-w-xl text-sm text-slate-400 sm:mb-10">{copy.hero.subDescription}</p>

          <a
            href="#waitlist"
            className="inline-flex w-full max-w-[18rem] items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-semibold text-white shadow-lg transition-all hover:opacity-90 sm:w-auto sm:max-w-none sm:px-8"
            style={{ background: BLUE, boxShadow: "0 8px 30px rgba(26,143,227,0.30)" }}
          >
            {copy.hero.cta}
          </a>

          <p className="mt-4 text-xs text-slate-400">{copy.hero.footnote}</p>
        </div>
      </section>

      <section className="px-5 pb-10">
        <div className="mx-auto max-w-6xl overflow-hidden">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">{copy.partners.title}</p>
          </div>
          <div className="mt-5 overflow-hidden">
            <div className="bendo-marquee">
              <div className="bendo-marquee__track">
                {[0, 1].map((groupIndex) => (
                  <div key={groupIndex} className="bendo-marquee__group">
                    {institutionalPartners.map((logo) => (
                      <div key={`${groupIndex}-${logo.name}`} className="group flex h-20 items-center justify-center">
                        <img
                          src={logo.src}
                          alt={logo.name}
                          className={`${logo.className} w-auto max-w-none object-contain opacity-72 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0 group-hover:saturate-150`}
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-16" id="what">
        <div className="mx-auto max-w-4xl">
          <div className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: BLUE }}>
              {copy.platform.eyebrow}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              {copy.platform.title}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {copy.platform.features.map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-slate-100 bg-white p-5 transition-all hover:border-blue-100 hover:shadow-sm"
              >
                <h3 className="mb-1 text-sm font-semibold text-slate-900">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-slate-500">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:py-18" id="overview">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: BLUE }}>
              {copy.overview.eyebrow}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              {copy.overview.title}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-500">{copy.overview.description}</p>
          </div>

          <div className="space-y-8">
            {copy.overview.cards.map((screen, index) => (
              <div
                key={screen.title}
                className={`grid gap-6 rounded-[2rem] border border-slate-200 bg-white p-4 shadow-[0_16px_40px_rgba(13,35,64,0.05)] sm:p-5 md:p-6 lg:grid-cols-[1.1fr_0.9fr] ${
                  index % 2 === 1 ? "lg:grid-cols-[0.9fr_1.1fr]" : ""
                }`}
              >
                <div className={`${index % 2 === 1 ? "lg:order-2" : ""}`}>
                  <button
                    type="button"
                    onClick={() => setActivePreview({ src: showcaseImages[index].image, title: screen.title })}
                    className="group block w-full overflow-hidden rounded-[1.5rem] border border-slate-100 bg-slate-50 text-left shadow-[0_14px_30px_rgba(13,35,64,0.06)] transition-transform duration-300 hover:-translate-y-1"
                  >
                    <img
                      src={showcaseImages[index].image}
                      alt={screen.title}
                      className="aspect-[16/10] w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02] sm:aspect-[16/9]"
                    />
                  </button>
                </div>
                <div className={`flex flex-col justify-center ${index % 2 === 1 ? "lg:order-1" : ""}`}>
                  <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: showcaseImages[index].accent }}>
                    {screen.title}
                  </p>
                  <h3 className="text-xl font-bold text-slate-900 sm:text-2xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                    {screen.headline}
                  </h3>
                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600">{screen.description}</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    {screen.tags.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-slate-50 px-5 py-16" id="who">
        <div className="mx-auto max-w-4xl">
          <div className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: GREEN }}>
              {copy.audience.eyebrow}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              {copy.audience.title}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{copy.audience.description}</p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {copy.audience.cards.map((card, index) => (
              <div
                key={card.audience}
                className="rounded-2xl border p-6"
                style={{
                  background: audienceCardStyles[index].bg,
                  borderColor: `${audienceCardStyles[index].color}22`,
                }}
              >
                <h3 className="mb-2 text-base font-bold text-slate-900">{card.audience}</h3>
                <p className="mb-4 text-sm leading-relaxed text-slate-600">{card.desc}</p>
                <ul className="space-y-1.5">
                  {card.points.map((point) => (
                    <li key={point} className="text-xs font-medium" style={{ color: audienceCardStyles[index].color }}>
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-white p-5">
            <h4 className="mb-1 text-sm font-semibold text-slate-900">{copy.audience.rentersTitle}</h4>
            <p className="text-sm leading-relaxed text-slate-500">{copy.audience.rentersDescription}</p>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 px-5 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: GREEN }}>
              {rentalCopy.products.eyebrow}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              {rentalCopy.products.title}
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {rentalCopy.products.cards.map((card, index) => (
              <div
                key={card.name}
                className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_14px_34px_rgba(13,35,64,0.05)]"
              >
                <p
                  className="mb-3 text-xs font-semibold uppercase tracking-[0.18em]"
                  style={{ color: audienceCardStyles[index % audienceCardStyles.length].color }}
                >
                  {card.name}
                </p>
                <p className="text-sm leading-relaxed text-slate-600">{card.description}</p>
                <ul className="mt-5 space-y-2">
                  {card.points.map((point) => (
                    <li key={point} className="flex items-start gap-2 text-sm text-slate-600">
                      <span
                        className="mt-1.5 h-2 w-2 rounded-full"
                        style={{ background: audienceCardStyles[index % audienceCardStyles.length].color }}
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-slate-50 px-5 py-16">
        <div className="mx-auto max-w-5xl text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: GREEN }}>
            {rentalCopy.closing.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
            {rentalCopy.closing.title}
          </h2>
          <p className="mx-auto mt-3 max-w-3xl text-sm leading-relaxed text-slate-500">{rentalCopy.closing.description}</p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {rentalCopy.closing.tags.map((tag) => (
              <span key={tag} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600">
                {tag}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:py-18" id="founders">
        <div className="mx-auto max-w-5xl">
          <div className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: BLUE }}>
              {copy.founders.eyebrow}
            </p>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              {copy.founders.title}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-500">{copy.founders.description}</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_14px_34px_rgba(13,35,64,0.05)] sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{copy.founders.roles.ceo}</p>
              <a
                href="https://www.linkedin.com/in/karimlahnin/"
                target="_blank"
                rel="noreferrer"
                className="founder-link mt-3 inline-flex text-xl font-bold text-slate-900 underline decoration-blue-200 decoration-2 underline-offset-4 transition-colors hover:text-[#1a8fe3] sm:text-2xl"
              >
                M. Karim Lahnin
              </a>
              {copy.founders.bios.karim.map((paragraph) => (
                <p key={paragraph} className="mt-4 text-sm leading-relaxed text-slate-600">
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_14px_34px_rgba(13,35,64,0.05)] sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{copy.founders.roles.cto}</p>
              <a
                href="https://www.linkedin.com/in/sif-marchane-3813b0221/"
                target="_blank"
                rel="noreferrer"
                className="founder-link mt-3 inline-flex text-xl font-bold text-slate-900 underline decoration-blue-200 decoration-2 underline-offset-4 transition-colors hover:text-[#1a8fe3] sm:text-2xl"
              >
                Sif D. Marchane
              </a>
              {copy.founders.bios.sif.map((paragraph) => (
                <p key={paragraph} className="mt-4 text-sm leading-relaxed text-slate-600">
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 px-5 py-16 sm:py-20" id="student-talent">
        <div className="relative mx-auto max-w-5xl">
          <div className="mb-12 text-center">
            <div className="inline-flex rounded-full border border-lime-200 bg-lime-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-lime-700">
              {copy.student.badge}
            </div>
            <h2
              className="mx-auto mt-6 max-w-3xl text-3xl font-bold leading-tight text-slate-900 sm:text-4xl"
              style={{ fontFamily: "'DM Sans', sans-serif" }}
            >
              {copy.student.title}
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600">{copy.student.description}</p>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={openStudentModal}
              className="inline-flex items-center justify-center rounded-full px-8 py-4 text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: BLUE, boxShadow: "0 12px 32px rgba(26,143,227,0.18)" }}
            >
              {copy.student.cta}
            </button>
          </div>

          {studentModalOpen && (
            <div
              className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 px-4 py-8 backdrop-blur-sm"
              onClick={closeStudentModal}
            >
              <div
                className="relative w-full max-w-2xl rounded-[2rem] border border-slate-200 bg-white shadow-[0_30px_80px_rgba(13,35,64,0.24)]"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={closeStudentModal}
                  className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-lg font-semibold text-slate-600 transition-colors hover:bg-slate-200"
                  aria-label={copy.student.close}
                >
                  X
                </button>

                <div className="border-b border-slate-100 px-6 py-6 sm:px-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                    {copy.student.badge}
                  </p>
                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div>
                      <h3
                        className="text-2xl font-bold text-slate-900"
                        style={{ fontFamily: "'DM Sans', sans-serif" }}
                      >
                        {isFinalSubmitStep
                          ? language === "fr"
                            ? "Dernière étape"
                            : "Final step"
                          : volunteerSubmitted
                            ? language === "fr"
                              ? "Candidature envoyée"
                              : "Application submitted"
                            : language === "fr"
                              ? `Question ${Math.min(studentStepIndex + 1, studentQuestionCount)} sur ${studentQuestionCount}`
                              : `Question ${Math.min(studentStepIndex + 1, studentQuestionCount)} of ${studentQuestionCount}`}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-500">
                        {volunteerSubmitted
                          ? submissionMessage || copy.student.submissionSuccess
                          : isFinalSubmitStep
                            ? copy.student.uploadPrompt
                            : language === "fr"
                              ? "Soumettez votre réponse pour passer automatiquement à la suivante."
                              : "Submit your answer to move automatically to the next question."}
                      </p>
                    </div>
                    {!volunteerSubmitted && (
                      <div className="text-right">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                          {language === "fr" ? "Progression" : "Progress"}
                        </p>
                        <p className="mt-1 text-lg font-bold text-slate-900">
                          {Math.min(studentStepIndex, studentQuestionCount)} / {studentQuestionCount}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {volunteerSubmitted ? (
                  <div className="px-6 py-8 sm:px-8">
                    <button
                      type="button"
                      onClick={resetVolunteerApplication}
                      className="inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-white"
                      style={{ background: BLUE }}
                    >
                      {copy.student.restart}
                    </button>
                  </div>
                ) : isFinalSubmitStep ? (
                  <div className="px-6 py-8 sm:px-8">
                    <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5">
                      <label className="mb-2 block text-sm font-medium text-slate-700">{copy.student.uploadPrompt}</label>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <label className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300">
                          {volunteerForm.cvFileName || copy.student.uploadButton}
                          <input type="file" accept="application/pdf" className="hidden" onChange={handleCvChange} />
                        </label>
                        <button
                          type="button"
                          onClick={() => void submitVolunteerApplication()}
                          disabled={!volunteerCvFile || submissionState === "submitting"}
                          className="inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                          style={{ background: BLUE }}
                        >
                          {submissionState === "submitting" ? copy.student.sendingButton : copy.student.submitButton}
                        </button>
                      </div>
                      {submissionState === "error" && <p className="mt-3 text-sm text-rose-600">{submissionMessage}</p>}
                      {submissionState === "idle" && !volunteerCvFile && (
                        <p className="mt-3 text-sm text-slate-500">
                          {language === "fr" ? "Ajoutez votre CV en PDF pour terminer." : "Add your PDF CV to finish."}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleStudentStepSubmit} className="px-6 py-8 sm:px-8">
                    <label className="mb-3 block text-lg font-semibold leading-snug text-slate-900">
                      {currentStudentStep?.question}
                    </label>

                    {currentStudentStep?.key === "roleInterest" ? (
                      <select
                        name="roleInterest"
                        value={volunteerForm.roleInterest}
                        onChange={handleVolunteerInputChange}
                        required
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-all focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                      >
                        <option value="">{language === "fr" ? "Choisissez une équipe" : "Choose a team"}</option>
                        {roleOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <textarea
                        name={currentStudentStep?.key}
                        value={currentStudentStep ? String(volunteerForm[currentStudentStep.key] ?? "") : ""}
                        onChange={handleVolunteerInputChange}
                        placeholder={currentStudentStep?.placeholder}
                        rows={
                          currentStudentStep?.key === "weeklyCommitment" || currentStudentStep?.key === "links"
                            ? 2
                            : currentStudentStep?.key === "fullName"
                              ? 3
                              : 5
                        }
                        required
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                      />
                    )}

                    <div className="mt-6 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setStudentStepIndex((current) => Math.max(current - 1, 0))}
                        disabled={studentStepIndex === 0}
                        className="inline-flex items-center justify-center rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {language === "fr" ? "Retour" : "Back"}
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-white transition-all hover:opacity-90"
                        style={{ background: BLUE }}
                      >
                        {studentStepIndex === studentQuestionCount - 1
                          ? language === "fr"
                            ? "Passer au CV"
                            : "Continue to CV"
                          : language === "fr"
                            ? "Soumettre et continuer"
                            : "Submit and continue"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          <div className="mt-6 overflow-hidden px-0 py-4">
            <div className="px-2 text-center sm:px-6">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">{copy.student.campus}</p>
            </div>
            <div className="mt-5 overflow-hidden">
              <div className="bendo-marquee">
                <div className="bendo-marquee__track">
                  {[0, 1].map((groupIndex) => (
                    <div key={groupIndex} className="bendo-marquee__group">
                      {universityLogos.map((logo) => (
                        <div key={`${groupIndex}-${logo.name}`} className="group flex h-20 items-center justify-center">
                          <img
                            src={logo.src}
                            alt={logo.name}
                            className={`${logo.className} w-auto max-w-none object-contain opacity-70 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0 group-hover:saturate-150`}
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-slate-50 px-5 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-6 overflow-hidden rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_14px_34px_rgba(13,35,64,0.05)] sm:p-7 lg:grid-cols-[0.95fr_1.05fr] lg:items-end">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest" style={{ color: BLUE }}>
                {mobileCopy.eyebrow}
              </p>
              <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                {mobileCopy.title}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-500">{mobileCopy.description}</p>
              <div className="mt-5 grid max-w-sm grid-cols-2 gap-2.5 sm:flex sm:flex-nowrap">
                <button
                  type="button"
                  className="inline-flex h-[72px] min-w-0 items-center gap-2.5 rounded-[1.05rem] bg-[#0a0d14] px-3 py-3 text-left text-white shadow-[0_12px_28px_rgba(15,23,42,0.18)] sm:h-[80px] sm:w-[190px] sm:gap-3 sm:rounded-[1.15rem] sm:px-4"
                >
                  <svg viewBox="0 0 384 512" className="h-7 w-7 flex-none fill-current sm:h-8 sm:w-8" aria-hidden="true">
                    <path d="M318.7 268.1c-.2-41.5 18.6-72.8 56.5-95.9-21.2-30.4-53-47.1-95-50.5-39.8-3.2-83.3 23.2-99.2 23.2-16.8 0-55.2-22.1-85.4-21.5-62.4 1-128.7 49.8-128.7 151.2 0 29.9 5.5 60.8 16.6 92.7 14.8 41.9 68.1 144.6 123.7 142.9 29.1-.7 49.7-20.7 87.6-20.7 36.8 0 55.9 20.7 88.3 20.7 56.1-.8 104.3-94.1 118.4-136.1-67.2-31.7-82.8-97.4-82.8-106zM255.1 70.4c30.6-36.3 27.8-69.4 26.9-81.4-27 .9-58.2 18.3-76 39.2-19.6 22.4-31.1 50.1-28.6 81.1 29.3 2.3 55.3-12.7 77.7-38.9z" />
                  </svg>
                  <span className="min-w-0">
                    <span className="block text-[8px] font-semibold uppercase tracking-[0.14em] text-white/75 sm:text-[9px] sm:tracking-[0.18em]">
                      Coming soon to
                    </span>
                    <span className="block text-[1rem] font-medium leading-none sm:text-[1.15rem]" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                      App Store
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  className="inline-flex h-[72px] min-w-0 items-center gap-2.5 rounded-[1.05rem] bg-[#0a0d14] px-3 py-3 text-left text-white shadow-[0_12px_28px_rgba(15,23,42,0.18)] sm:h-[80px] sm:w-[190px] sm:gap-3 sm:rounded-[1.15rem] sm:px-4"
                >
                  <svg viewBox="0 0 512 512" className="h-7 w-7 flex-none sm:h-8 sm:w-8" aria-hidden="true">
                    <path fill="#32d1ff" d="M20 20 276 256 20 492Z" />
                    <path fill="#a6ff7a" d="M20 20 342 210 276 256Z" />
                    <path fill="#ffcc66" d="M342 210 432 256 276 256Z" />
                    <path fill="#ff5f87" d="M276 256 432 256 20 492Z" />
                  </svg>
                  <span className="min-w-0">
                    <span className="block text-[8px] font-semibold uppercase tracking-[0.14em] text-white/75 sm:text-[9px] sm:tracking-[0.18em]">
                      Coming soon to
                    </span>
                    <span className="block text-[1rem] font-medium leading-none sm:text-[1.15rem]" style={{ fontFamily: "'DM Sans', sans-serif" }}>
                      Google play
                    </span>
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-end justify-center self-end pt-4 lg:justify-end lg:pl-10 lg:pt-0">
              <img
                src={mobileMockup}
                alt={language === "fr" ? "Apercu des applications mobiles Bendo" : "Preview of the Bendo mobile apps"}
                className="-mb-6 h-auto w-[100%] max-w-[28rem] object-contain sm:-mb-8 sm:w-[112%] sm:max-w-[40rem] sm:translate-x-4 lg:-mb-10 lg:w-[120%] lg:max-w-[54rem] lg:translate-x-8"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-20" id="waitlist">
        <div className="mx-auto max-w-lg text-center">
          <span className="mb-6 inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />
            {copy.waitlist.badge}
          </span>

          <h2 className="mb-3 text-2xl font-bold text-slate-900 sm:text-3xl" style={{ fontFamily: "'DM Sans', sans-serif" }}>
            {copy.waitlist.title}
          </h2>
          <p className="mx-auto mb-8 max-w-sm text-sm leading-relaxed text-slate-500">{copy.waitlist.description}</p>

          {submitted ? (
            <div className="rounded-2xl border border-green-200 bg-green-50 px-6 py-8 text-center">
              <h3 className="mb-2 text-lg font-bold text-slate-900">{copy.waitlist.successTitle}</h3>
              <p className="text-sm text-slate-500">
                {copy.waitlist.successDescriptionBefore} <strong>{email}</strong> {copy.waitlist.successDescriptionAfter}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={copy.waitlist.emailPlaceholder}
                className="w-full rounded-full border border-slate-200 px-5 py-4 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full cursor-pointer appearance-none rounded-full border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 outline-none transition-all focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">{copy.waitlist.rolePlaceholder}</option>
                {copy.waitlist.roles.map((roleOption) => (
                  <option key={roleOption}>{roleOption}</option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full rounded-full py-4 text-sm font-semibold text-white shadow-lg transition-all hover:opacity-90"
                style={{ background: BLUE, boxShadow: "0 8px 30px rgba(26,143,227,0.28)" }}
              >
                {copy.waitlist.submit}
              </button>
            </form>
          )}

          <p className="mt-5 text-xs text-slate-400">{copy.waitlist.footnote}</p>
        </div>
      </section>

      <footer style={{ background: DARK }} className="px-5 py-10">
        <div className="mx-auto flex max-w-5xl justify-center">
          <div className="flex flex-col items-center gap-2 text-center">
            <img src={bendoLogo} alt="Bendo.ca" className="h-8 object-contain brightness-200 opacity-80" />
            <p className="text-center text-xs text-white/40">{copy.footer.copyright}</p>
          </div>
        </div>
      </footer>

      {activePreview && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 px-4 py-8 backdrop-blur-md"
          onClick={() => setActivePreview(null)}
        >
          <div
            className="relative w-full max-w-6xl overflow-hidden rounded-[1.75rem] border border-white/30 bg-white shadow-[0_30px_80px_rgba(13,35,64,0.24)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePreview(null)}
              className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/70 text-lg font-semibold text-white transition-colors hover:bg-slate-900"
              aria-label={copy.preview.closeLabel}
            >
              X
            </button>
            <div className="border-b border-slate-200/80 bg-white/90 px-6 py-4 pr-16 backdrop-blur-sm">
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-slate-400">{copy.preview.eyebrow}</p>
              <h3 className="mt-1 text-xl font-bold text-slate-900">{activePreview.title}</h3>
            </div>
            <div className="bg-slate-50">
              <img src={activePreview.src} alt={activePreview.title} className="max-h-[78vh] w-full object-contain object-top" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
