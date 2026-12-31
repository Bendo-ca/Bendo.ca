"use client";

/**
 * Listes du portefeuille unifié : une seule page par sujet (propriétés, occupants, ententes, finances) qui réunit le
 * résidentiel d'origine et tous les secteurs de la personne. Chaque ligne garde les mots de son secteur (logement,
 * chambre, local, case…). Les chiffres et l'isolation viennent du serveur (/api/portfolio) : ici, seulement l'affichage.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  termsFor,
  type PortfolioAgreement,
  type PortfolioCharge,
  type PortfolioOccupant,
  type PortfolioProperty,
  type PortfolioRowByView,
  type PortfolioWork,
  type PortfolioView,
} from "@/lib/portfolio/model";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";
import { isPropertySector } from "@/lib/platform/catalog";
import { addShortcut } from "@/lib/portfolio/add-shortcut";
import { localizedChargeDescription } from "@/lib/sectors/charge-text";
import { pick, type Label, type Lang } from "@/lib/sectors/types";
import { PaymentDialog } from "@/components/sectors/PaymentDialog";
import { errorText, money, periodLabel, sectorApi, shortDate, t, UI, useLang } from "@/components/sectors/sector-ui";

const PAGE_SIZE = 25;

const L = (fr: string, en: string): Label => ({ fr, en });

type Tone = "good" | "warn" | "bad" | "muted";
const TONE: Record<Tone, string> = {
  good: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  warn: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  bad: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  muted: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

const STATUS: Record<string, { label: Label; tone: Tone }> = {
  active: { label: L("Actif", "Active"), tone: "good" },
  pending: { label: L("En attente", "Pending"), tone: "warn" },
  ended: { label: L("Terminé", "Ended"), tone: "muted" },
  former: { label: L("Ancien", "Former"), tone: "muted" },
  archived: { label: L("Archivé", "Archived"), tone: "muted" },
  open: { label: L("À payer", "Due"), tone: "warn" },
  overdue: { label: L("En retard", "Overdue"), tone: "bad" },
  paid: { label: L("Payé", "Paid"), tone: "good" },
  void: { label: L("Annulé", "Void"), tone: "muted" },
  done: { label: L("Terminé", "Done"), tone: "good" },
  closed: { label: L("Clos", "Closed"), tone: "muted" },
};

/** Un même statut ne veut pas dire la même chose partout : une propriété attend l'approbation, une entente est à venir. */
const VIEW_STATUS_LABEL: Partial<Record<PortfolioView, Record<string, Label>>> = {
  properties: { pending: L("En attente d'approbation", "Awaiting approval") },
  agreements: { pending: L("À venir", "Upcoming") },
  // Même état simplifié, trois sens : « à suivre » pour l'entretien, « à faire ou à corriger » pour une inspection, « en vigueur » pour un document.
  maintenance: { open: L("À suivre", "To follow up"), done: L("Terminé", "Done"), closed: L("Annulé", "Cancelled") },
  inspections: { open: L("À faire ou à corriger", "To do or to fix"), done: L("Terminée", "Completed"), closed: L("Annulée", "Cancelled") },
  documents: { open: L("En vigueur", "In force"), done: L("Signé", "Signed"), closed: L("Expiré ou archivé", "Expired or archived") },
  applications: { open: L("À décider", "To decide"), done: L("Acceptée", "Accepted"), closed: L("Refusée ou retirée", "Declined or withdrawn") },
};

function statusLabel(view: PortfolioView, id: string): Label {
  return VIEW_STATUS_LABEL[view]?.[id] ?? STATUS[id].label;
}

type ViewConfig = {
  title: Label;
  subtitle: Label;
  empty: Label;
  statuses: readonly string[];
};

const VIEWS: Record<PortfolioView, ViewConfig> = {
  properties: {
    title: L("Propriétés", "Properties"),
    subtitle: L(
      "Toutes vos propriétés, tous secteurs confondus. Chaque ligne garde les mots de son secteur (logement, chambre, local, case…).",
      "All your properties across every sector. Each row keeps its sector's words (unit, room, suite, locker…).",
    ),
    empty: L("Aucune propriété pour l'instant. Utilisez « Ajouter une propriété » pour commencer.", "No properties yet. Use “Add a property” to get started."),
    statuses: ["active", "pending", "archived"],
  },
  occupants: {
    title: L("Occupants", "Occupants"),
    subtitle: L(
      "Locataires, résidents, étudiants, clients : toutes les personnes qui occupent vos espaces, avec leur rôle dans chaque secteur.",
      "Tenants, residents, students, customers: everyone who occupies your spaces, with their role in each sector.",
    ),
    empty: L("Aucun occupant pour l'instant. On les ajoute dans la page de votre secteur (menu « Mes propriétés » → « Secteurs d'affaires »).", "No occupants yet. Add them on your sector's page (“Business sectors” menu)."),
    statuses: ["active", "former"],
  },
  agreements: {
    title: L("Ententes", "Agreements"),
    subtitle: L(
      "Baux, contrats d'hébergement, locations : les ententes de tous vos secteurs au même endroit.",
      "Leases, accommodation contracts, rentals: the agreements of all your sectors in one place.",
    ),
    empty: L("Aucune entente pour l'instant. On les crée dans la page de votre secteur (menu « Mes propriétés » → « Secteurs d'affaires »), une fois l'espace et l'occupant ajoutés.", "No agreements yet. Create them on your sector's page (“Business sectors” menu), once the space and occupant exist."),
    statuses: ["active", "pending", "ended"],
  },
  charges: {
    title: L("Finances", "Finances"),
    subtitle: L(
      "Loyers, frais et soldes à recevoir de tous vos secteurs. Les montants en retard passent en premier.",
      "Rents, charges and receivables from all your sectors. Overdue amounts come first.",
    ),
    empty: L("Aucun frais pour l'instant. Ils se génèrent à partir des ententes, dans « Outils et calculs » de votre secteur.", "No charges yet. They are generated from agreements, under “Tools and calculations” in your sector."),
    statuses: ["overdue", "open", "paid", "void"],
  },
  maintenance: {
    title: L("Entretien", "Maintenance"),
    subtitle: L(
      "Demandes d'entretien et bons de travail de tous vos secteurs. Ce qui reste à suivre passe en premier.",
      "Maintenance requests and work orders from all your sectors. Items to follow up come first.",
    ),
    empty: L("Aucune demande d'entretien pour l'instant. On en ajoute dans l'onglet « Opérations » de votre secteur.", "No maintenance items yet. Add them in the “Operations” tab of your sector."),
    statuses: ["open", "done", "closed"],
  },
  inspections: {
    title: L("Inspections", "Inspections"),
    subtitle: L(
      "Inspections d'emménagement, de déménagement et de routine de tous vos secteurs.",
      "Move-in, move-out and routine inspections from all your sectors.",
    ),
    empty: L("Aucune inspection pour l'instant. On en ajoute dans l'onglet « Opérations » de votre secteur.", "No inspections yet. Add them in the “Operations” tab of your sector."),
    statuses: ["open", "done", "closed"],
  },
  documents: {
    title: L("Documents", "Documents"),
    subtitle: L(
      "Documents rattachés à vos propriétés, baux et occupants. Les fichiers eux-mêmes restent dans l'écran où ils ont été déposés.",
      "Documents tied to your properties, agreements and occupants. The files themselves stay in the screen where they were uploaded.",
    ),
    empty: L("Aucun document pour l'instant. On en ajoute dans l'onglet « Opérations » de votre secteur.", "No documents yet. Add them in the “Operations” tab of your sector."),
    statuses: ["open", "done", "closed"],
  },
  applications: {
    title: L("Candidatures", "Applications"),
    subtitle: L(
      "Candidatures, demandes d'admission, listes d'attente et demandes de réservation de tous vos secteurs. Seul un résumé est montré : les dossiers des candidats restent dans leur écran.",
      "Applications, admission requests, waiting lists and booking inquiries from all your sectors. Only a summary is shown: applicants' files stay in their own screen.",
    ),
    empty: L("Aucune candidature pour l'instant. Les demandes reçues et les listes d'attente des secteurs (onglet « Opérations ») apparaissent ici.", "No applications yet. Requests received and sector waiting lists (“Operations” tab) appear here."),
    statuses: ["open", "done", "closed"],
  },
};

type Page = {
  items: PortfolioRowByView[PortfolioView][];
  total: number;
  bySector: Array<{ sector: keyof typeof SECTOR_NAMES; count: number }>;
  truncated: boolean;
  denied: Array<{ sector: string; reason: string }>;
};

function StatusPill({ view, status, detail, lang }: { view: PortfolioView; status: string; detail?: Label | null; lang: Lang }) {
  const known = STATUS[status];
  if (!known) return <span>{status}</span>;
  const label = pick(statusLabel(view, status), lang);
  // L'état d'origine (« Assignée », « À corriger »…) s'affiche sous l'état simplifié quand il apporte quelque chose.
  const more = detail ? pick(detail, lang) : null;
  const stacked = view === "maintenance" || view === "inspections" || view === "documents" || view === "applications";
  if (!stacked) {
    return (
      <span title={more ?? undefined} className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[known.tone]}`}>
        {label}
      </span>
    );
  }
  return (
    <div>
      <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[known.tone]}`}>{label}</span>
      {more && more !== label ? <span data-status-detail className="mt-0.5 block whitespace-nowrap text-xs text-muted-foreground">{more}</span> : null}
    </div>
  );
}

function SectorBadge({ sector, lang }: { sector: string; lang: Lang }) {
  const name = SECTOR_NAMES[sector as keyof typeof SECTOR_NAMES];
  return <span className="inline-block whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs">{name ? pick(name, lang) : sector}</span>;
}

function dash(value: ReactNode): ReactNode {
  return value === null || value === undefined || value === "" ? <span className="text-muted-foreground">—</span> : value;
}

/** Deux lignes dans une cellule : l'information principale, puis un détail discret. */
function Stack({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="font-medium">{main}</div>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

const COLUMNS: { [V in PortfolioView]: Array<{ header: Label; cell: (row: PortfolioRowByView[V], lang: Lang) => ReactNode; className?: string }> } = {
  properties: [
    { header: UI.name, cell: (row) => <span className="font-medium">{row.name}</span> },
    { header: L("Secteur", "Sector"), cell: (row, lang) => <SectorBadge sector={row.sector} lang={lang} /> },
    { header: L("Adresse", "Address"), cell: (row) => dash(row.address) },
    {
      header: L("Occupation", "Occupancy"),
      cell: (row: PortfolioProperty, lang) => `${row.occupiedSpaces} / ${row.spaces} ${pick(termsFor(row.sector).spaces, lang).toLowerCase()}`,
    },
    { header: L("Revenus en place / mois", "In-place revenue / month"), cell: (row: PortfolioProperty, lang) => money(row.inPlaceMonthlyCents, lang), className: "text-right" },
    { header: UI.status, cell: (row: PortfolioProperty, lang) => <StatusPill view="properties" status={row.status} lang={lang} /> },
  ],
  occupants: [
    { header: UI.name, cell: (row: PortfolioOccupant) => <Stack main={row.name} sub={[row.email, row.phone].filter(Boolean).join(" · ")} /> },
    { header: L("Secteur", "Sector"), cell: (row: PortfolioOccupant, lang) => <SectorBadge sector={row.sector} lang={lang} /> },
    { header: L("Rôle", "Role"), cell: (row: PortfolioOccupant, lang) => pick(row.role, lang) },
    {
      header: L("Immeuble et espace", "Building and space"),
      cell: (row: PortfolioOccupant) => dash(row.propertyName ? `${row.propertyName}${row.spaceLabel ? ` — ${row.spaceLabel}` : ""}` : ""),
    },
    { header: UI.status, cell: (row: PortfolioOccupant, lang) => <StatusPill view="occupants" status={row.status} lang={lang} /> },
  ],
  agreements: [
    { header: L("Occupant", "Occupant"), cell: (row: PortfolioAgreement, lang) => <Stack main={row.partyName} sub={pick(row.type, lang)} /> },
    { header: L("Secteur", "Sector"), cell: (row: PortfolioAgreement, lang) => <SectorBadge sector={row.sector} lang={lang} /> },
    { header: L("Immeuble et espace", "Building and space"), cell: (row: PortfolioAgreement) => `${row.propertyName} — ${row.spaceLabel}` },
    {
      header: L("Période", "Period"),
      cell: (row: PortfolioAgreement, lang) => [shortDate(row.startDate, lang), shortDate(row.endDate, lang)].filter(Boolean).join(" → ") || "—",
    },
    {
      header: UI.rate,
      cell: (row: PortfolioAgreement, lang) => `${money(row.rateCents, lang)} / ${periodLabel(row.ratePeriod, lang)}`,
      className: "text-right",
    },
    { header: UI.status, cell: (row: PortfolioAgreement, lang) => <StatusPill view="agreements" status={row.status} detail={row.statusDetail} lang={lang} /> },
  ],
  charges: [
    { header: L("Description", "Description"), cell: (row: PortfolioCharge, lang) => <Stack main={localizedChargeDescription(row.title, row.kind, lang)} sub={pick(row.kind, lang)} /> },
    { header: L("Secteur", "Sector"), cell: (row: PortfolioCharge, lang) => <SectorBadge sector={row.sector} lang={lang} /> },
    { header: L("Occupant", "Occupant"), cell: (row: PortfolioCharge) => <Stack main={row.partyName ?? "—"} sub={row.propertyName} /> },
    { header: UI.charges.due, cell: (row: PortfolioCharge, lang) => dash(shortDate(row.dueDate, lang)) },
    {
      header: UI.charges.amount,
      cell: (row: PortfolioCharge, lang) => (
        <div className="text-right">
          <div>{money(row.amountCents, lang)}</div>
          {row.paidCents > 0 ? <div className="text-xs text-muted-foreground">{lang === "fr" ? "Payé" : "Paid"} {money(row.paidCents, lang)}</div> : null}
        </div>
      ),
      className: "text-right",
    },
    { header: UI.status, cell: (row: PortfolioCharge, lang) => <StatusPill view="charges" status={row.status} lang={lang} /> },
  ],
  maintenance: workColumns("maintenance"),
  inspections: workColumns("inspections"),
  documents: workColumns("documents"),
  applications: workColumns("applications"),
};

const PRIORITY: Record<NonNullable<PortfolioWork["priority"]>, { label: Label; tone: Tone }> = {
  low: { label: L("Basse", "Low"), tone: "muted" },
  normal: { label: L("Normale", "Normal"), tone: "muted" },
  high: { label: L("Haute", "High"), tone: "warn" },
  urgent: { label: L("Urgente", "Urgent"), tone: "bad" },
};

function workColumns<V extends "maintenance" | "inspections" | "documents" | "applications">(view: V): Array<{ header: Label; cell: (row: PortfolioWork, lang: Lang) => ReactNode; className?: string }> {
  const columns: Array<{ header: Label; cell: (row: PortfolioWork, lang: Lang) => ReactNode; className?: string }> = [
    { header: view === "applications" ? L("Candidat", "Applicant") : L("Description", "Description"), cell: (row, lang) => <Stack main={row.title} sub={row.category ? pick(row.category, lang) : null} /> },
    { header: L("Secteur", "Sector"), cell: (row, lang) => <SectorBadge sector={row.sector} lang={lang} /> },
    { header: L("Immeuble et espace", "Building and space"), cell: (row) => dash(row.propertyName ? `${row.propertyName}${row.spaceLabel ? ` — ${row.spaceLabel}` : ""}` : "") },
  ];
  // Un candidat n'est pas encore un occupant : pas de colonne « Occupant » pour les candidatures.
  if (view !== "applications") columns.push({ header: L("Occupant", "Occupant"), cell: (row) => dash(row.partyName) });
  columns.push({ header: view === "documents" ? L("Expiration", "Expires") : view === "applications" ? L("Reçue le", "Received") : L("Date", "Date"), cell: (row, lang) => dash(shortDate(row.date, lang)) });
  if (view === "maintenance") {
    columns.push({
      header: L("Priorité et coût", "Priority and cost"),
      cell: (row, lang) => <Stack main={row.priority ? <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONE[PRIORITY[row.priority].tone]}`}>{pick(PRIORITY[row.priority].label, lang)}</span> : "—"} sub={row.costCents !== null ? money(row.costCents, lang) : null} />,
    });
  }
  columns.push({ header: UI.status, cell: (row, lang) => <StatusPill view={view} status={row.status} detail={row.statusDetail} lang={lang} /> });
  return columns;
}

export function PortfolioList({ view }: { view: PortfolioView }) {
  const lang = useLang();
  const fr = lang === "fr";
  const config = VIEWS[view];

  const [sector, setSector] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  // La recherche part 250 ms après la dernière frappe.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setLoading(true);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE) });
    if (sector) params.set("sector", sector);
    if (status) params.set("status", status);
    if (query) params.set("q", query);
    const result = await sectorApi<Page>("GET", `/api/portfolio/${view}?${params.toString()}`);
    if (ticket !== latest.current) return; // une réponse plus récente est déjà arrivée
    setLoading(false);
    if (!result.ok || !result.data) {
      setError(errorText(result, lang));
      return;
    }
    setError(null);
    setData(result.data);
  }, [view, sector, status, query, page, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Actions rapides sur une ligne du moteur : le serveur applique les mêmes règles et droits que l'écran du secteur. */
  const [paying, setPaying] = useState<PortfolioCharge | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const quickAction = useCallback(
    async (row: { key: string; id: string; sector: string }, path: "records", body: Record<string, unknown>) => {
      setBusyKey(row.key);
      const result = await sectorApi("PUT", `/api/sectors/${row.sector}/${path}/${row.id}`, body);
      setBusyKey(null);
      if (!result.ok) {
        setError(errorText(result, lang));
        return;
      }
      await load();
    },
    [lang, load],
  );

  const columns = COLUMNS[view] as Array<{ header: Label; cell: (row: never, lang: Lang) => ReactNode; className?: string }>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const everything = data ? data.bySector.reduce((total, entry) => total + entry.count, 0) : 0;
  const chosenTerms = sector ? termsFor(sector) : null;
  const addTarget = addShortcut(view, sector && isPropertySector(sector) ? sector : null, data?.bySector ?? []);

  return (
    <div className="space-y-4 p-4 md:p-6" data-portfolio-view={view}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{pick(config.title, lang)}</h1>
          <p className="max-w-3xl text-muted-foreground">{pick(config.subtitle, lang)}</p>
        </div>
        {view === "properties" ? (
          <Button asChild>
            <Link href="/dashboard/properties/new">{fr ? "Ajouter une propriété" : "Add a property"}</Link>
          </Button>
        ) : addTarget ? (
          <Button asChild>
            <Link href={addTarget.href} data-portfolio-add>
              {addTarget.sector
                ? fr
                  ? `Ajouter dans ${SECTOR_NAMES[addTarget.sector].fr}`
                  : `Add in ${SECTOR_NAMES[addTarget.sector].en}`
                : fr
                  ? "Choisir un secteur pour ajouter"
                  : "Pick a sector to add"}
            </Link>
          </Button>
        ) : null}
      </header>

      {data && data.bySector.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={fr ? "Filtrer par secteur" : "Filter by sector"}>
          <button
            type="button"
            data-sector-chip="all"
            aria-pressed={sector === null}
            onClick={() => { setSector(null); setPage(1); }}
            className={`rounded-full border px-3 py-1 text-sm ${sector === null ? "border-blue-600 bg-blue-50 font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-100" : ""}`}
          >
            {fr ? "Tous les secteurs" : "All sectors"} ({sector === null ? data.total : everything})
          </button>
          {data.bySector.map((entry) => (
            <button
              key={entry.sector}
              type="button"
              data-sector-chip={entry.sector}
              aria-pressed={sector === entry.sector}
              onClick={() => { setSector(entry.sector); setPage(1); }}
              className={`rounded-full border px-3 py-1 text-sm ${sector === entry.sector ? "border-blue-600 bg-blue-50 font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-100" : ""}`}
            >
              {pick(SECTOR_NAMES[entry.sector], lang)} ({entry.count})
            </button>
          ))}
        </div>
      ) : null}

      {chosenTerms ? (
        <p className="text-sm text-muted-foreground" data-sector-vocabulary>
          {fr
            ? `Dans ce secteur : ${pick(chosenTerms.property, lang).toLowerCase()} → ${pick(chosenTerms.space, lang).toLowerCase()} → ${pick(chosenTerms.party, lang).toLowerCase()} → ${pick(chosenTerms.agreement, lang).toLowerCase()}.`
            : `In this sector: ${pick(chosenTerms.property, lang).toLowerCase()} → ${pick(chosenTerms.space, lang).toLowerCase()} → ${pick(chosenTerms.party, lang).toLowerCase()} → ${pick(chosenTerms.agreement, lang).toLowerCase()}.`}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="h-10 w-64 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800"
          placeholder={t(UI.search, lang)}
          aria-label={t(UI.search, lang)}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className="h-10 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800"
          aria-label={t(UI.status, lang)}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{fr ? "Tous les statuts" : "All statuses"}</option>
          {config.statuses.map((id) => (
            <option key={id} value={id}>{pick(statusLabel(view, id), lang)}</option>
          ))}
        </select>
      </div>

      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      {data?.truncated ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {fr ? "Cette liste est très longue : seules les 2 000 premières lignes de chaque source sont affichées. Utilisez la recherche pour préciser." : "This list is very long: only the first 2,000 rows of each source are shown. Use search to narrow it down."}
        </p>
      ) : null}
      {data && data.denied.length > 0 ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground" data-denied>
          {fr ? "Non affichés ici (votre rôle, votre abonnement ou vos modules ne donnent pas accès à cette section) : " : "Not shown here (your role, plan or modules do not give access to this section): "}
          {data.denied.map((entry) => { const name = SECTOR_NAMES[entry.sector as keyof typeof SECTOR_NAMES]; return name ? pick(name, lang) : entry.sector; }).join(", ")}.
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              {columns.map((column) => (
                <th key={pick(column.header, "en")} className={`px-3 py-2 font-medium ${column.className ?? ""}`}>{pick(column.header, lang)}</th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading && !data ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={columns.length + 1}>{t(UI.loading, lang)}</td></tr>
            ) : !data || data.items.length === 0 ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={columns.length + 1}>{query || status || sector ? (fr ? "Aucun résultat pour ces filtres." : "No results for these filters.") : pick(config.empty, lang)}</td></tr>
            ) : (
              data.items.map((row) => (
                <tr key={row.key} data-row-sector={row.sector} className="border-t">
                  {columns.map((column) => (
                    <td key={pick(column.header, "en")} className={`px-3 py-2 ${column.className ?? ""}`}>{column.cell(row as never, lang)}</td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      {view === "charges" && row.source === "sector" && row.canAct && (row as PortfolioCharge).amountCents > 0 && ((row as PortfolioCharge).status === "open" || (row as PortfolioCharge).status === "overdue") ? (
                        <Button size="sm" variant="outline" data-quick-action="record-payment" onClick={() => setPaying(row as PortfolioCharge)}>
                          {t(UI.recordPayment, lang)}
                        </Button>
                      ) : null}
                      {view === "maintenance" && row.source === "sector" && row.canAct && (row as PortfolioWork).status === "open" ? (
                        <Button size="sm" variant="outline" data-quick-action="mark-done" disabled={busyKey === row.key} onClick={() => void quickAction(row, "records", { status: "done", data: {} })}>
                          {fr ? "Marquer terminé" : "Mark done"}
                        </Button>
                      ) : null}
                      <Button asChild size="sm" variant="outline">
                        <Link href={row.href}>{fr ? "Ouvrir" : "Open"}</Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t(UI.previous, lang)}</Button>
          <span>{t(UI.pageOf, lang)} {page} / {totalPages} — {data.total}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>{t(UI.next, lang)}</Button>
        </div>
      ) : data ? (
        <p className="text-sm text-muted-foreground">{data.total} {fr ? (data.total > 1 ? "résultats" : "résultat") : data.total === 1 ? "result" : "results"}</p>
      ) : null}
      {paying ? (
        <PaymentDialog
          sector={paying.sector}
          charge={{ id: paying.id, title: localizedChargeDescription(paying.title, paying.kind, lang), amountCents: paying.amountCents, paidCents: paying.paidCents }}
          lang={lang}
          onClose={() => setPaying(null)}
          onSaved={() => {
            setPaying(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
