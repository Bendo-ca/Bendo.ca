import Image from "next/image";
import Link from "next/link";
import {
  Building2,
  Check,
  FileSpreadsheet,
  ShieldCheck,
  Plus,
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
  const heading =
    "text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl";
  const portraits = ["manager", "owner", "resident", "contractor"];
  return (
    <div className="mx-auto max-w-[1160px] px-6">
      <section id="stakeholders" className="py-16 sm:py-24">
        <h2 className={heading + " text-center"}>
          {fr
            ? "Un espace pour chaque intervenant."
            : "Built for every stakeholder."}
        </h2>
        <ul className="mt-10 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4">
          {roles.map(([title, body], i) => (
            <li key={title}>
              <Image
                src={"/landing/role-" + portraits[i] + ".webp"}
                width={764}
                height={508}
                sizes="(min-width:1160px) 263px, (min-width:1024px) 24vw, (min-width:640px) 48vw, 95vw"
                alt=""
                className="aspect-[3/2] w-full rounded-2xl object-cover lg:aspect-[6/5]"
              />
              <h3 className="mt-5 text-xl font-semibold tracking-tight">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="security"
        className="relative isolate grid items-center gap-10 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0754ca] via-[#0778e6] to-[#009ff5] px-6 py-10 text-white sm:p-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12 lg:p-16"
      >
        <div
          aria-hidden
          className="absolute -bottom-72 -left-48 -z-10 aspect-square w-[min(560px,100%)] rounded-full border border-white/15 shadow-[0_0_0_52px_#ffffff0a,0_0_0_112px_#ffffff0a,0_0_0_182px_#ffffff0a]"
        />
        <div>
          <div className="mb-7 grid size-16 place-items-center rounded-2xl border border-white/35 bg-white/15">
            <ShieldCheck aria-hidden size={37} strokeWidth={1.6} />
          </div>
          <p className="mb-3 text-sm font-semibold">
            {fr ? "Sécurité et confidentialité" : "Security and privacy"}
          </p>
          <h2 className={heading}>
            {fr
              ? "Vos activités. Vos données. Protégées."
              : "Your business. Your data. Protected."}
          </h2>
        </div>
        <ul className="grid gap-x-7 gap-y-6 rounded-2xl bg-white p-6 text-slate-950 shadow-[0_16px_40px_#00327422] sm:grid-cols-2 sm:p-8">
          {[
            LockKeyhole,
            Users,
            History,
            CreditCard,
            Fingerprint,
            DatabaseBackup,
          ].map((Icon, i) => (
            <li key={safeguards[i][0]}>
              <Icon
                aria-hidden
                className="mb-2.5 text-blue-600"
                size={22}
                strokeWidth={1.75}
              />
              <h3 className="font-semibold tracking-tight">
                {safeguards[i][0]}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {safeguards[i][1]}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="onboarding"
        className="border-b border-slate-200 py-16 sm:py-24"
      >
        <h2 className={heading + " text-center"}>
          {fr ? "Démarrer en trois étapes." : "Getting started is simple."}
        </h2>
        <ol className="mt-10 grid gap-9 md:grid-cols-3 md:gap-5 lg:mt-12 lg:gap-7">
          {steps.map(([title, body], i) => (
            <li key={title}>
              <div
                aria-hidden
                className="relative grid h-48 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#f2f7ff] to-[#d7e9ff] px-4"
              >
                <div className="absolute inset-0 bg-[radial-gradient(#86b6f9_0.8px,transparent_1px)] bg-size-[14px_14px] opacity-50" />
                <div className="relative w-full max-w-60 rounded-xl border border-blue-100 bg-white p-4 text-xs shadow-[0_10px_24px_#275fbb20]">
                  {i === 0 ? (
                    <>
                      <div className="flex items-center gap-2 font-semibold">
                        <Building2 className="text-blue-600" size={18} />
                        {fr ? "Nouvel espace" : "New workspace"}
                      </div>
                      <div className="mt-3 rounded-md border border-slate-200 px-3 py-2 text-slate-600">
                        Maison Laurent
                        <span className="ml-0.5 border-l border-blue-500" />
                      </div>
                      <div className="mt-2 flex items-center justify-center gap-1 rounded-md bg-blue-600 py-1.5 font-medium text-white">
                        <Plus size={14} />
                        {fr ? "Créer" : "Create"}
                      </div>
                    </>
                  ) : i === 1 ? (
                    <>
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet
                          className="shrink-0 text-green-600"
                          size={26}
                        />
                        <span className="min-w-0 truncate font-semibold">
                          transactions.csv
                        </span>
                        <Check
                          size={17}
                          className="ml-auto shrink-0 text-green-600"
                        />
                      </div>
                      <div className="mt-4 h-1.5 rounded-full bg-green-500" />
                      <div className="mt-2 flex justify-between text-slate-600">
                        <span>{fr ? "Import terminé" : "Import complete"}</span>
                        100%
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mb-2 font-semibold">
                        {fr ? "Mon équipe" : "My team"}
                      </div>
                      {["Alex Martin", "Sam Roy"].map((name, j) => (
                        <div
                          key={name}
                          className="flex items-center gap-2 border-t border-slate-100 py-1.5"
                        >
                          <span
                            className={
                              "grid size-6 place-items-center rounded-full text-[10px] font-semibold " +
                              (j
                                ? "bg-green-100 text-green-800"
                                : "bg-blue-100 text-blue-800")
                            }
                          >
                            {j ? "SR" : "AM"}
                          </span>
                          {name}
                          <Check size={15} className="ml-auto text-green-600" />
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
              <div className="mt-5 flex items-start gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-blue-600 text-sm font-semibold text-white"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-xl font-semibold tracking-tight">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {body}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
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
