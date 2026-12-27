import Link from "next/link";
import {
  Building2,
  ChartNoAxesCombined,
  House,
  HardHat,
  LockKeyhole,
  Users,
  History,
  CreditCard,
  Fingerprint,
  DatabaseBackup,
} from "lucide-react";

export function EnterpriseTrust({ fr }: { fr: boolean }) {
  const roles = fr
    ? [
        [
          "Gestionnaires",
          "Gérez les immeubles, les baux, les finances et les interventions quotidiennes.",
        ],
        [
          "Propriétaires",
          "Évaluez le rendement des actifs à partir des rapports de gestion.",
        ],
        [
          "Locataires et résidents",
          "Consultez vos documents, payez le loyer et suivez vos demandes d’entretien.",
        ],
        [
          "Entrepreneurs et fournisseurs",
          "Coordonnez les interventions avec le gestionnaire responsable des travaux.",
        ],
      ]
    : [
        [
          "Property managers",
          "Manage properties, leases, finances and daily work orders.",
        ],
        [
          "Property owners",
          "Review asset performance and financial reports with your management team.",
        ],
        [
          "Tenants & residents",
          "Pay rent, find documents, message your manager and follow maintenance requests.",
        ],
        [
          "Contractors & vendors",
          "Coordinate assigned work orders and service visits with property managers.",
        ],
      ];
  const safeguards = fr
    ? [
        ["Protection des données", "Chiffrement des jetons d’accès Plaid."],
        [
          "Contrôle des accès",
          "Autorisations distinctes pour les fonctions financières et administratives.",
        ],
        [
          "Journal d’audit",
          "Recherche et exportation des événements enregistrés.",
        ],
        ["Paiements", "Vérification des signatures des notifications Stripe."],
        [
          "Confidentialité",
          "Paramètres de confidentialité propres à chaque compte.",
        ],
        [
          "Continuité des activités",
          "Accès aux sauvegardes par autorisation temporaire.",
        ],
      ]
    : [
        ["Data protection", "Bendo encrypts Plaid access tokens."],
        [
          "Access controls",
          "Separate permissions govern financial and administrative actions.",
        ],
        [
          "Audit trails",
          "Authorized users can search and export recorded events.",
        ],
        [
          "Payment security",
          "Bendo checks signatures on Stripe payment notifications.",
        ],
        [
          "Data privacy",
          "Users can manage privacy settings for their own account.",
        ],
        [
          "Business continuity",
          "Backup downloads use time-limited access tickets.",
        ],
      ];
  const steps = fr
    ? [
        [
          "Créer votre espace",
          "Configurez votre compte et ajoutez un premier immeuble.",
        ],
        [
          "Intégrer votre portefeuille",
          "Ajoutez vos logements et vos baux. Discutez de la migration avec notre équipe et importez vos opérations bancaires par CSV.",
        ],
        [
          "Commencer la gestion",
          "Invitez votre équipe de location, vérifiez les soldes et planifiez les interventions.",
        ],
      ]
    : [
        [
          "Create your workspace",
          "Set up your account and add your first property.",
        ],
        [
          "Bring in your portfolio",
          "Add units and leases, discuss migration needs with our team and import bank transactions from CSV.",
        ],
        [
          "Start managing",
          "Invite your leasing team, check opening balances and schedule maintenance.",
        ],
      ];
  return (
    <>
      <section
        id="stakeholders"
        className="mx-auto max-w-[1160px] px-6 py-16 sm:py-20"
      >
        <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {fr
            ? "Un espace pour chaque intervenant."
            : "Built for every stakeholder."}
        </h2>
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {[Building2, ChartNoAxesCombined, House, HardHat].map((Icon, i) => (
            <div key={i}>
              <Icon aria-hidden className="mb-5 text-blue-600" size={28} />
              <h3 className="text-lg font-semibold">{roles[i][0]}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {roles[i][1]}
              </p>
            </div>
          ))}
        </div>
      </section>
      <section id="security" className="bg-[#f3f7fd]">
        <div className="mx-auto max-w-[1160px] px-6 py-16 sm:py-20">
          <p className="text-sm font-semibold text-blue-700">
            {fr ? "Sécurité et confidentialité" : "Security and privacy"}
          </p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            {fr
              ? "Vos activités. Vos données. Protégées."
              : "Your business. Your data. Protected."}
          </h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[
              LockKeyhole,
              Users,
              History,
              CreditCard,
              Fingerprint,
              DatabaseBackup,
            ].map((Icon, i) => (
              <div key={i} className="flex gap-4">
                <Icon
                  className="mt-1 shrink-0 text-blue-600"
                  aria-hidden
                  size={21}
                />
                <div>
                  <h3 className="font-semibold">{safeguards[i][0]}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {safeguards[i][1]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="onboarding" className="mx-auto max-w-[1160px] px-6 pt-20">
        <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {fr ? "Démarrer en trois étapes." : "Getting started is simple."}
        </h2>
        <ol className="mt-10 grid gap-8 border-b border-slate-200 pb-16 md:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title}>
              <div className="flex items-center gap-4">
                <span className="grid size-10 place-items-center rounded-full bg-blue-600 font-semibold text-white">
                  {i + 1}
                </span>
                <span className="h-px flex-1 bg-blue-100" />
              </div>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

export function DemoCTA({ fr }: { fr: boolean }) {
  return (
    <section className="bg-gradient-to-br from-[#0763ce] to-[#0082de] px-6 py-20 text-center text-white">
      <h2 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {fr
          ? "Tout votre portefeuille. Une plateforme intelligente."
          : "Your entire portfolio. One intelligent platform."}
      </h2>
      <p className="mt-5 text-lg">
        {fr
          ? "Découvrez une nouvelle façon de gérer vos immeubles."
          : "Discover a smarter way to manage real estate."}
      </p>
      <Link
        href="/contact"
        className="mt-8 inline-flex rounded-full bg-white px-7 py-3 font-semibold text-blue-800 hover:bg-blue-50"
      >
        {fr ? "Demander une démo" : "Request a demo"}
      </Link>
    </section>
  );
}
