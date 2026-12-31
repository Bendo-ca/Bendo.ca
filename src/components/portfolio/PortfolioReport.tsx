"use client";

/**
 * Rapport financier de tous les secteurs : une ligne par secteur, une ligne de total, une période au choix.
 * Les chiffres, les définitions et l'isolation viennent du serveur (/api/portfolio/reports) : ici, seulement l'affichage.
 * Un montant « — » veut dire « non connu ici », jamais zéro (voir lib/portfolio/reports.ts).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { REPORT_PERIODS, type PortfolioReport as Report, type ReportPeriod } from "@/lib/portfolio/reports";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";
import { pick, type Label } from "@/lib/sectors/types";
import { errorText, money, sectorApi, UI, useLang } from "@/components/sectors/sector-ui";
import { PaymentsJournal } from "./PaymentsJournal";

const L = (fr: string, en: string): Label => ({ fr, en });

const PERIOD_TEXT: Record<ReportPeriod, Label> = {
  month: L("Mois en cours", "Current month"),
  quarter: L("Trimestre en cours", "Current quarter"),
  year: L("Année en cours", "Current year"),
  last12: L("12 derniers mois", "Last 12 months"),
};

type Loaded = Report & { truncated: boolean; denied: Array<{ sector: string; reason: string }> };

function dayLabel(value: string, lang: "fr" | "en"): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

/** La fin du rapport est exclusive : on affiche le dernier jour inclus. */
function lastDay(exclusiveEnd: string): string {
  const date = new Date(`${exclusiveEnd}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** « 66,7 % » en français, « 66.7 % » en anglais (une décimale, supprimée si elle est nulle). */
const percent = (value: number | null, lang: "fr" | "en") =>
  value === null ? "—" : `${new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 1 }).format(value * 100)} %`;

export function PortfolioReportPage() {
  const lang = useLang();
  const fr = lang === "fr";
  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setLoading(true);
    const result = await sectorApi<Loaded>("GET", `/api/portfolio/reports?period=${period}`);
    if (ticket !== latest.current) return;
    setLoading(false);
    if (result.ok && result.data) {
      setData(result.data);
      setError(null);
    } else {
      setError(errorText(result, lang));
    }
  }, [period, lang]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dash = <span className="text-muted-foreground">—</span>;
  const amount = (cents: number | null) => (cents === null ? dash : money(cents, lang));
  const header = (frText: string, enText: string) => <th className="px-3 py-2 text-right font-medium">{fr ? frText : enText}</th>;

  return (
    <div className="space-y-4 p-4 md:p-6" data-portfolio-report>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{fr ? "Rapports financiers" : "Financial reports"}</h1>
          <p className="max-w-3xl text-muted-foreground">
            {fr
              ? "Facturation, encaissements, retards et occupation de tous vos secteurs, sur la période de votre choix."
              : "Billing, collections, arrears and occupancy across all your sectors, over the period you choose."}
          </p>
        </div>
        <a
          className="inline-flex h-10 items-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-muted dark:border-gray-700"
          href={`/api/portfolio/reports?period=${period}&format=csv&lang=${lang}`}
          data-report-csv
        >
          {fr ? "Télécharger (CSV)" : "Download (CSV)"}
        </a>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="h-10 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800"
          aria-label={pick(UI.period, lang)}
          value={period}
          onChange={(event) => setPeriod(event.target.value as ReportPeriod)}
        >
          {REPORT_PERIODS.map((id) => (
            <option key={id} value={id}>{pick(PERIOD_TEXT[id], lang)}</option>
          ))}
        </select>
        {data ? (
          <p className="text-sm text-muted-foreground" data-report-range>
            {fr ? "Du" : "From"} {dayLabel(data.range.from, lang)} {fr ? "au" : "to"} {dayLabel(lastDay(data.range.to), lang)}
          </p>
        ) : null}
      </div>

      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      {data?.truncated ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {fr ? "Certaines listes sont très longues : les chiffres portent sur les premières lignes de chaque source seulement." : "Some lists are very long: figures only cover the first rows of each source."}
        </p>
      ) : null}
      {data && data.denied.length > 0 ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground" data-denied>
          {fr ? "Non inclus (votre rôle, votre abonnement ou vos modules ne donnent pas accès aux finances) : " : "Not included (your role, plan or modules do not give access to finances): "}
          {data.denied.map((entry) => { const name = SECTOR_NAMES[entry.sector as keyof typeof SECTOR_NAMES]; return name ? pick(name, lang) : entry.sector; }).join(", ")}.
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">{fr ? "Secteur" : "Sector"}</th>
              {header("Facturé", "Billed")}
              {header("Encaissé", "Collected")}
              {header("À recevoir", "Receivable")}
              {header("En retard", "Overdue")}
              {header("Dépenses", "Expenses")}
              {header("Encaissé − dépenses", "Collected − expenses")}
              {header("Occupation", "Occupancy")}
            </tr>
          </thead>
          <tbody>
            {loading && !data ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={8}>{pick(UI.loading, lang)}</td></tr>
            ) : null}
            {data && data.lines.length === 0 ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={8}>{fr ? "Aucune donnée pour l'instant." : "No data yet."}</td></tr>
            ) : null}
            {data?.lines.map((line) => (
              <tr key={line.sector} className="border-t" data-report-line={line.sector}>
                <td className="px-3 py-2 font-medium">{pick(SECTOR_NAMES[line.sector], lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="billed">{money(line.billedCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="collected">{money(line.collectedCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="outstanding">{money(line.outstandingCents, lang)}</td>
                <td className={`px-3 py-2 text-right ${line.overdueCents > 0 ? "font-medium text-red-700 dark:text-red-300" : ""}`} data-cell="overdue">{money(line.overdueCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="expenses">{amount(line.expensesCents)}</td>
                <td className="px-3 py-2 text-right" data-cell="net">{amount(line.netCents)}</td>
                <td className="px-3 py-2 text-right" data-cell="occupancy">
                  {percent(line.occupancyRate, lang)}
                  <div className="text-xs text-muted-foreground">{line.occupiedSpaces} / {line.spaces}</div>
                </td>
              </tr>
            ))}
          </tbody>
          {data && data.lines.length > 0 ? (
            <tfoot>
              <tr className="border-t-2 bg-muted/30 font-semibold" data-report-total>
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right" data-cell="billed">{money(data.total.billedCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="collected">{money(data.total.collectedCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="outstanding">{money(data.total.outstandingCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="overdue">{money(data.total.overdueCents, lang)}</td>
                <td className="px-3 py-2 text-right" data-cell="expenses">{data.total.expensesComplete ? money(data.total.expensesCents, lang) : dash}</td>
                <td className="px-3 py-2 text-right" data-cell="net">{amount(data.total.netCents)}</td>
                <td className="px-3 py-2 text-right" data-cell="occupancy">
                  {percent(data.total.occupancyRate, lang)}
                  <div className="text-xs font-normal text-muted-foreground">{data.total.occupiedSpaces} / {data.total.spaces}</div>
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      {data && data.lines.some((line) => line.expensesCents === null) ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground" data-expenses-note>
          {fr
            ? "« — » veut dire « non connu ici », pas zéro. Les dépenses du résidentiel d'origine restent dans la Comptabilité (elles ne sont pas encore reprises dans ce rapport), et un secteur sans suivi des dépenses n'en a pas non plus."
            : "\"—\" means \"not known here\", not zero. Original residential expenses stay in Accounting (they are not yet part of this report), and a sector without expense tracking has none either."}
        </p>
      ) : null}

      <PaymentsJournal period={period} lang={lang} />

      <section className="rounded-lg border p-4 text-sm" data-report-help>
        <h2 className="mb-2 font-semibold">{fr ? "Comment lire ce rapport" : "How to read this report"}</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>{fr ? "Facturé : les frais dont l'échéance tombe dans la période, sans les frais annulés." : "Billed: charges due within the period, excluding void charges."}</li>
          <li>{fr ? "Encaissé : la part déjà payée de ces mêmes frais, même si elle a été reçue un autre mois. Pour l'argent reçu dans la période, voyez « Encaissements reçus »." : "Collected: the part already paid on those same charges, even if received in another month. For money received in the period, see \"Payments received\"."}</li>
          <li>{fr ? "À recevoir : facturé moins encaissé, pour les frais ouverts ou en retard. En retard : la part dont l'échéance est passée." : "Receivable: billed minus collected, for open or overdue charges. Overdue: the part past its due date."}</li>
          <li>{fr ? "Dépenses : dépenses d'exploitation inscrites dans les secteurs du moteur, datées dans la période." : "Expenses: operating expenses posted in the engine sectors, dated within the period."}</li>
          <li>{fr ? "Occupation : espaces occupés sur espaces des immeubles gérés (archivés exclus), à la date du jour (pas sur la période)." : "Occupancy: occupied spaces over spaces of managed buildings (archived excluded), as of today (not over the period)."}</li>
          <li>{fr ? "Ce rapport est un outil de suivi : ce n'est ni une déclaration de revenus ni un état financier." : "This report is a tracking tool: it is neither a tax filing nor a financial statement."}</li>
        </ul>
      </section>
    </div>
  );
}
