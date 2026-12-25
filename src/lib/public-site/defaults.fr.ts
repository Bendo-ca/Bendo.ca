/**
 * Bendo - Contenu par défaut du site public, version française
 *
 * `defaults.ts` porte le texte d'origine (anglais, avec les pages juridiques déjà rédigées en français).
 * Ici : la traduction française de tout le reste. Une personne qui n'a rien enregistré dans
 * Tableau de bord > Site public voit donc, selon sa langue (cookie `bendo-lang`), l'une ou l'autre version.
 *
 * Les tableaux (liens, rubriques de la FAQ, étapes) remplacent ceux de la base en entier ; les objets
 * sont fusionnés champ par champ. Les pages juridiques ne sont pas répétées ici : leur texte de base est
 * déjà en français.
 */

import { DEFAULT_PUBLIC_SITE_CONFIG } from "./defaults";
import type { CompanyPageSlug, PublicSiteConfig } from "./content";

type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Fusion profonde : les objets se fusionnent, tout le reste (tableaux compris) est remplacé. */
export function mergeDefaults<T>(base: T, overrides: DeepPartial<T>): T {
  if (!isPlainObject(base) || !isPlainObject(overrides)) {
    return (overrides === undefined ? base : overrides) as T;
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(overrides)) {
    result[key] = key in base ? mergeDefaults((base as Record<string, unknown>)[key], value as never) : value;
  }
  return result as T;
}

const HERO = "/landing/hero.jpg";

/** [titre SEO, description SEO, titre OG, description OG, surtitre, titre, description] */
const COMPANY_FR: Partial<Record<CompanyPageSlug, [string, string, string, string, string, string, string]>> = {
  about: ["À propos de Bendo", "Découvrez Bendo.", "À propos de Bendo", "Découvrez Bendo.", "À propos de Bendo", "Une meilleure façon de gérer vos locations.", "Bendo réunit au même endroit les logements, les baux, les locataires et le travail qui les entoure."],
  helpCenter: ["Centre d'aide | Bendo", "Trouvez de l'aide pour utiliser Bendo.", "Centre d'aide Bendo", "Trouvez de l'aide pour utiliser Bendo.", "Centre d'aide", "Du soutien quand vous en avez besoin.", "Trouvez des réponses, des conseils et les moyens de joindre l'équipe Bendo."],
  careers: ["Carrières | Bendo", "Carrières chez Bendo.", "Carrières chez Bendo", "Contribuez à l'avenir de la gestion locative.", "Carrières", "Aidez à façonner l'avenir de la location.", "Nous créons des outils qui rendent la gestion locative plus claire, plus rapide et plus humaine."],
  investors: ["Investisseurs | Bendo", "Information pour les investisseurs de Bendo.", "Investisseurs | Bendo", "Découvrez la vision de Bendo pour la gestion locative.", "Investisseurs", "Bâtir l'avenir de la gestion locative.", "Découvrez la mission, la plateforme et l'occasion que représente Bendo pour rendre la gestion locative plus claire et plus connectée."],
  aiData: ["IA et données | Bendo", "Comment Bendo utilise les données et l'IA de façon responsable.", "IA et données | Bendo", "Des pratiques responsables en matière de données et d'IA chez Bendo.", "IA et données", "Une intelligence pratique, conçue avec soin.", "Découvrez comment Bendo utilise les données pour clarifier la gestion locative, en plaçant la vie privée, la révision humaine et l'usage responsable au centre."],
  esgImpact: ["Impact ESG | Bendo", "L'approche de Bendo en matière de gestion locative responsable et d'impact durable.", "Impact ESG | Bendo", "Notre approche d'une gestion locative responsable et résiliente.", "Impact ESG", "Une meilleure gestion locative, pensée pour durer.", "Découvrez comment Bendo soutient une gestion locative plus transparente, plus accessible et plus responsable pour les équipes et les locataires."],
  defiWorld: ["Univers DeFi | Bendo", "Le point de vue de Bendo sur la finance décentralisée et la gestion locative.", "Univers DeFi | Bendo", "Concepts DeFi, réflexion produit et innovation responsable chez Bendo.", "Univers DeFi", "Explorer l'avenir de l'infrastructure financière.", "Découvrez le point de vue de Bendo sur la finance décentralisée, l'innovation pratique et les idées qui façonnent des expériences financières plus connectées."],
  insights: ["Perspectives Bendo", "Idées, analyses et nouvelles de Bendo.", "Perspectives Bendo", "Idées, analyses et nouvelles de Bendo.", "Perspectives Bendo", "Des idées pour une gestion locative plus efficace.", "Lisez les analyses, les nouveautés du produit et les nouvelles de l'équipe Bendo."],
  rentalMarketReports: ["Rapports sur le marché locatif | Bendo", "Les rapports de Bendo sur le marché locatif.", "Rapports sur le marché locatif", "Les rapports de Bendo sur le marché locatif.", "Rapports de marché", "Décidez avec une vue plus claire du marché.", "Consultez des rapports sur le marché locatif et des analyses fondées sur les données pour les gestionnaires de logements canadiens."],
  landlordGuides: ["Guides du propriétaire | Bendo", "Guides pour les propriétaires et les gestionnaires immobiliers.", "Guides du propriétaire", "Guides pour les propriétaires et les gestionnaires immobiliers.", "Guides du propriétaire", "Des conseils pour chaque étape de la gestion locative.", "Des guides pratiques pour les propriétaires et les gestionnaires qui utilisent Bendo."],
  tenantGuides: ["Guides du locataire | Bendo", "Guides pour les locataires.", "Guides du locataire", "Guides pour les locataires.", "Guides du locataire", "Des explications claires pour les locataires.", "Trouvez des ressources pratiques pour chercher, postuler et louer en toute confiance."],
  leasingAgentGuides: ["Guides de l'agent de location | Bendo", "Guides pour les agents de location Bendo.", "Guides de l'agent de location", "Des ressources pour une location efficace et sécuritaire.", "Guides de l'agent de location", "Des conseils pour chaque étape de la location.", "Apprenez à gérer les visites, le suivi des candidats, les demandes de documents et les transferts au gestionnaire dans votre espace Bendo."],
  systemStatus: ["État du système | Bendo", "L'état actuel des services Bendo.", "État du système Bendo", "L'état actuel des services Bendo.", "État du système", "État des services et mises à jour.", "Consultez la disponibilité actuelle des services Bendo et les travaux d'entretien prévus."],
};

function companyPagesFr(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [slug, v] of Object.entries(COMPANY_FR)) {
    if (!v) continue;
    out[slug] = {
      seo: { title: v[0], description: v[1], ogTitle: v[2], ogDescription: v[3], ogImage: HERO },
      eyebrow: v[4],
      heading: v[5],
      description: v[6],
      blocks: [],
    };
  }
  return out;
}

const FR_OVERRIDES: DeepPartial<PublicSiteConfig> = {
  brand: {
    tagline: "Logiciel de gestion locative pour les propriétaires du Québec",
  },

  nav: {
    links: [
      { label: "Types de propriétés", href: "/#how-it-works" },
      { label: "Fonctionnalités", href: "/#features" },
      { label: "Tarifs", href: "/contact" },
      { label: "Clients", href: "/contact" },
      { label: "Intégrations", href: "/contact" },
    ],
    signInLabel: "Connexion",
    signInLabelShort: "Connexion",
    dashboardLabel: "Tableau de bord",
  },

  footer: {
    tagline:
      "Logiciel de gestion locative pour les propriétaires du Québec : baux, loyers, entretien et locataires au même endroit.",
    navHeading: "Navigation",
    legalHeading: "Juridique",
    legalLinks: [
      { label: "Politique de confidentialité", href: "/privacy-policy" },
      { label: "Conditions d'utilisation", href: "/terms-of-service" },
      { label: "Conditions de paiement", href: "/payment-terms" },
      { label: "Politique sur les témoins", href: "/cookie-policy" },
      { label: "Centre de sécurité et de confiance", href: "/security-trust-centre" },
      { label: "Accessibilité", href: "/accessibility" },
      { label: "Information juridique : Québec et TAL", href: "/quebec-tal-legal-information" },
    ],
    copyright: "© {year} Bendo. Tous droits réservés.",
  },

  home: {
    seo: {
      title: "Logiciel de gestion locative pour les propriétaires du Québec",
      description:
        "Gérez vos immeubles, vos baux, vos loyers et l'entretien au même endroit, avec les règles du logement locatif du Québec intégrées. Gratuit pour commencer.",
      ogTitle: "Bendo — logiciel de gestion locative pour les propriétaires du Québec",
      ogDescription:
        "Gérez vos immeubles, vos baux, vos loyers et l'entretien au même endroit, avec les règles du logement locatif du Québec intégrées.",
    },
    hero: {
      title: "Une gestion locative qui va à votre rythme.",
      subtitle:
        "Un seul endroit pour gérer vos immeubles, vos baux, vos loyers et l'entretien, avec les règles du logement locatif du Québec intégrées.",
      locationLabel: "Lieu",
      locationPlaceholder: "Ville, province ou code postal",
      priceLabel: "Prix maximum",
      anyPriceLabel: "Tous les prix",
      bedsLabel: "Chambres",
      anyBedsLabel: "Toutes les chambres",
      searchLabel: "Rechercher",
    },
    listings: {
      heading: "Logements disponibles",
      ctaLabel: "Voir tous les logements",
    },
    features: {
      items: [
        {
          icon: "UserCheck",
          title: "Conçu pour le Québec",
          body: "Aucun dépôt ni frais de retard, ce que la loi québécoise n'autorise pas, et le formulaire de bail officiel du TAL reste la référence.",
        },
        {
          icon: "Wrench",
          title: "Entretien rapide",
          body: "Une communication directe, c'est des réparations plus rapides. Nos propriétaires s'engagent à offrir des soins de qualité.",
        },
        {
          icon: "SquarePen",
          title: "Invitez vos locataires",
          body: "Invitez chaque locataire par courriel. Il obtient son propre espace pour son bail, ses factures et ses demandes.",
        },
      ],
    },
    integrations: { eyebrow: "Intégrations", heading: "Connectez tout votre écosystème immobilier.", description: "Réunissez la comptabilité, les paiements, les documents et les opérations dans Bendo.", buttonLabel: "En savoir plus", note: "Illustration conceptuelle : la disponibilité des intégrations varie." },
    howItWorks: {
      heading: "Façonner l’avenir de la gestion immobilière",
      eyebrow: "Créé à Montréal. Conçu pour un marché mondial.",
      description: "Bendo est une entreprise canadienne de technologie immobilière qui développe des logiciels intelligents pour simplifier, automatiser et moderniser la gestion immobilière dans plusieurs secteurs.",
      buttonLabel: "Apprenez à nous connaître",
      buttonHref: "/contact",
      steps: [
        {
          eyebrow: "ÉTAPE // 01",
          num: "01",
          title: "Notre mission",
          body: "Donner aux propriétaires et aux gestionnaires les outils technologiques nécessaires pour gérer leurs portefeuilles plus efficacement.",
          image: "/landing/montreal-skyline.webp",
        },
        {
          eyebrow: "ÉTAPE // 02",
          num: "02",
          title: "Notre technologie",
          body: "Réunir les opérations immobilières, la gestion financière, l’automatisation et l’intelligence artificielle sur une plateforme connectée.",
          image: "/landing/leases.png",
        },
        {
          eyebrow: "ÉTAPE // 03",
          num: "03",
          title: "Notre vision",
          body: "Devenir un partenaire technologique mondial pour l’industrie immobilière en reliant tous les types de propriétés dans un écosystème logiciel unifié.",
          image: "/landing/maintenance-requests.png",
        },
      ],
    },
    faq: {
      heading: "Aide et FAQ",
      eyebrow: "Tout sur les baux, le paiement du loyer, l'entretien et vos données.",
      categories: [
        {
          id: "leasing",
          label: "Location",
          items: [
            {
              q: "Bendo remplace-t-il le formulaire de bail officiel du TAL?",
              a: "Non. Au Québec, le formulaire de bail obligatoire du Tribunal administratif du logement est la référence, et le locateur doit en remettre un exemplaire au locataire dans les 10 jours suivant la signature. Bendo vous aide à suivre vos baux et leurs dates de renouvellement; il ne remplace pas ce formulaire.",
            },
            {
              q: "Puis-je renouveler mon bail ou passer au mois à mois?",
              a: "Cela dépend du bail et des règles québécoises sur la reconduction et l'augmentation de loyer. Votre propriétaire vous présentera les options avant la fin de votre bail, et le site du TAL explique chacune d'elles.",
            },
            {
              q: "Qu'est-ce qui est inclus dans le loyer?",
              a: "Ce que dit votre bail. Le chauffage, l'électricité et les autres services sont indiqués dans le bail lui-même.",
            },
          ],
        },
        {
          id: "payments",
          label: "Paiements",
          items: [
            {
              q: "Un dépôt de garantie est-il exigé?",
              a: "Non. Au Québec, un locateur ne peut exiger ni dépôt de garantie, ni dépôt pour animaux, ni dépôt pour les clés. La seule somme qui peut être demandée d'avance est le premier terme de loyer (article 1904 du Code civil du Québec). Bendo ne crée pas de factures de dépôt.",
            },
            {
              q: "Comment payer mon loyer chaque mois?",
              a: "Les modes de paiement dépendent de votre propriétaire. Votre espace locataire indique ce qui est dû, et votre propriétaire inscrit les paiements reçus pour que vous obteniez un reçu.",
            },
            {
              q: "Y a-t-il des frais de retard?",
              a: "Non. Les frais de retard et les clauses pénales ne sont pas applicables au Québec, et Bendo ne les applique pas. Si le loyer n'est pas payé, le recours du propriétaire passe par le Tribunal administratif du logement.",
            },
          ],
        },
        {
          id: "accounts",
          label: "Comptes et vie privée",
          items: [
            {
              q: "Comment obtenir un compte?",
              a: "Les propriétaires et les gestionnaires immobiliers créent un compte propriétaire, qu'un administrateur approuve. Les locataires sont invités par courriel par leur propriétaire et choisissent eux-mêmes leur mot de passe.",
            },
            {
              q: "Qu'arrive-t-il à mes renseignements personnels?",
              a: "Ils servent à gérer votre location : baux, factures et messages avec votre propriétaire. Vous pouvez demander à les consulter, à les corriger ou à les supprimer, et nous répondons dans les 30 jours. Consultez la politique de confidentialité pour les détails et pour savoir qui est responsable de la vie privée.",
            },
            {
              q: "Bendo détient-il l'argent de mon loyer?",
              a: "Non. Bendo ne perçoit ni ne détient aucun loyer. Le loyer va du locataire au propriétaire, et Bendo ne fait que l'inscrire et le suivre.",
            },
          ],
        },
        {
          id: "maintenance",
          label: "Entretien",
          items: [
            {
              q: "Comment les demandes d'entretien sont-elles traitées?",
              a: "Soumettez une demande depuis votre espace locataire, avec des photos. Votre propriétaire est avisé et vous pouvez suivre la demande jusqu'à ce qu'elle soit réglée.",
            },
            {
              q: "Qui joindre en cas d'urgence?",
              a: "Utilisez le contact d'urgence que votre propriétaire vous a donné. Une situation urgente, comme un incendie, une inondation ou une odeur de gaz, doit d'abord être signalée au 911.",
            },
          ],
        },
      ],
    },
  },

  properties: {
    seo: {
      title: "Logements disponibles",
      description:
        "Parcourez des maisons et des logements gérés par leur propriétaire, offerts en location à long terme. Filtrez par chambres, animaux et disponibilité, puis affichez les résultats sur une carte ou en grille.",
      ogTitle: "Logements disponibles",
      ogDescription:
        "Parcourez des maisons et des logements gérés par leur propriétaire, offerts en location à long terme. Filtrez par chambres, animaux et disponibilité, puis affichez les résultats sur une carte ou en grille.",
    },
    heading: "Logements disponibles",
    subheading: "{count} {logement géré|logements gérés} par leur propriétaire, à louer à long terme",
    emptyHeading: "Aucun logement ne correspond à vos filtres",
    emptyBody: "Essayez un secteur plus large, un budget plus élevé ou retirez un filtre.",
  },

  propertyDetail: {
    seo: {
      title: "Logement introuvable",
      description: "Parcourez tous les logements gérés par leur propriétaire dans le parc immobilier.",
      ogTitle: "Logement introuvable",
      ogDescription: "Parcourez tous les logements gérés par leur propriétaire dans le parc immobilier.",
    },
    unitsHeading: "Logements disponibles",
    nearbyHeading: "Logements disponibles dans le même secteur",
    ctaLabel: "Louer",
  },

  contact: {
    seo: {
      title: "Contact",
      description:
        "Une question sur Bendo, une démonstration ou de l'aide avec votre compte? Écrivez-nous et recevez une réponse en un jour ouvrable.",
      ogTitle: "Contact",
      ogDescription:
        "Une question sur Bendo, une démonstration ou de l'aide avec votre compte? Écrivez-nous et recevez une réponse en un jour ouvrable.",
    },
    heading: "Écrivez-nous!",
    subtitle:
      "Une question sur Bendo, une démonstration ou de l'aide avec votre compte? Envoyez-nous un mot et nous vous répondrons.",
    methods: [
      {
        icon: "Mail",
        title: "Courriel",
        value: "hello@bendo.ca",
        href: "mailto:hello@bendo.ca",
        note: "Réponse en 1 jour ouvrable",
      },
    ],
    form: {
      submitLabel: "Envoyer le message",
      successMessage:
        "Merci, {name} — nous vous répondrons dans un jour ouvrable. Une copie de votre message est en route vers votre boîte de réception.",
    },
  },

  companyPages: companyPagesFr() as never,
};

/** La configuration par défaut en français : le texte d'origine, recouvert par la traduction. */
export const DEFAULT_PUBLIC_SITE_CONFIG_FR: PublicSiteConfig = mergeDefaults<PublicSiteConfig>(
  DEFAULT_PUBLIC_SITE_CONFIG,
  FR_OVERRIDES
);
