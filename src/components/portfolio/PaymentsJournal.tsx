"use client";

/** Encaissements de la période, par date de paiement (/api/portfolio/payments). Complète le rapport par secteur, qui suit les échéances. */
import { useEffect, useState } from "react";
import type { PaymentsReport } from "@/lib/portfolio/payments";
import { paymentMethodText } from "@/lib/portfolio/payments";
import type { ReportPeriod } from "@/lib/portfolio/reports";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";
import { localizedChargeDescription } from "@/lib/sectors/charge-text";
import { pick, type Lang } from "@/lib/sectors/types";
import { errorText, money, sectorApi, shortDate, UI } from "@/components/sectors/sector-ui";

type Loaded = PaymentsReport & { count: number; truncated: boolean };

export function PaymentsJournal({ period, lang }: { period: ReportPeriod; lang: Lang }) {
  const fr = lang === "fr";
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void sectorApi<Loaded>("GET", `/api/portfolio/payments?period=${period}`).then((result) => {
      if (!current) return;
      if (result.ok && result.data) {
        setData(result.data);
        setError(null);
      } else {
        setError(errorText(result, lang));
      }
    });
    return () => {
      current = false;
    };
  }, [period, lang]);

  return (
    <section className="space-y-3" data-payments-journal>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{fr ? "Encaissements reçus dans la période" : "Payments received in the period"}</h2>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {fr
              ? "Classés par date de paiement, peu importe l'échéance du frais. Le résidentiel d'origine n'est pas inclus : ses paiements sont dans la Comptabilité."
              : "Sorted by payment date, whatever the charge's due date. Original residential is not included: its payments are in Accounting."}
          </p>
        </div>
        <a
          className="inline-flex h-10 items-center rounded-md border border-gray-300 px-4 text-sm font-medium hover:bg-muted dark:border-gray-700"
          href={`/api/portfolio/payments?period=${period}&format=csv&lang=${lang}`}
          data-payments-csv
        >
          {fr ? "Télécharger les encaissements (CSV)" : "Download payments (CSV)"}
        </a>
      </div>
      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      {data && data.undated.count > 0 ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-payments-undated>
          {fr
            ? `Paiements sans date connue, non inclus ici : ${data.undated.count} (${money(data.undated.totalCents, lang)}). Ils ont été notés avant le journal des paiements.`
            : `Payments without a known date, not included here: ${data.undated.count} (${money(data.undated.totalCents, lang)}). They were recorded before the payment journal.`}
        </p>
      ) : null}
      {data?.truncated ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {fr ? "Liste très longue : les chiffres portent sur une partie des frais seulement." : "Very long list: figures only cover part of the charges."}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">{fr ? "Reçu le" : "Received on"}</th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 font-medium">{fr ? "Occupant" : "Occupant"}</th>
              <th className="px-3 py-2 font-medium">{fr ? "Secteur" : "Sector"}</th>
              <th className="px-3 py-2 font-medium">{fr ? "Mode" : "Method"}</th>
              <th className="px-3 py-2 text-right font-medium">{fr ? "Montant" : "Amount"}</th>
            </tr>
          </thead>
          <tbody>
            {!data || data.rows.length === 0 ? (
              <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={6}>{!data ? (error ? "—" : pick(UI.loading, lang)) : fr ? "Aucun paiement reçu dans cette période." : "No payment received in this period."}</td></tr>
            ) : (
              data.rows.map((row) => (
                <tr key={row.key} className="border-t" data-payment-row={row.sector}>
                  <td className="whitespace-nowrap px-3 py-2">{shortDate(row.day, lang)}</td>
                  <td className="px-3 py-2">{localizedChargeDescription(row.title, row.kind, lang)}</td>
                  <td className="px-3 py-2">{row.partyName ?? "—"}{row.propertyName ? <div className="text-xs text-muted-foreground">{row.propertyName}</div> : null}</td>
                  <td className="px-3 py-2">{pick(SECTOR_NAMES[row.sector], lang)}</td>
                  <td className="px-3 py-2">{paymentMethodText(row, lang)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{money(row.amountCents, lang)}</td>
                </tr>
              ))
            )}
          </tbody>
          {data && data.rows.length > 0 ? (
            <tfoot>
              <tr className="border-t-2 bg-muted/30 font-semibold">
                <td className="px-3 py-2" colSpan={5}>Total ({data.count})</td>
                <td className="whitespace-nowrap px-3 py-2 text-right" data-payments-total>{money(data.totalCents, lang)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {data && data.count > data.rows.length ? (
        <p className="text-sm text-muted-foreground">{fr ? `Les ${data.rows.length} plus récents sont affichés ; le total et le CSV les comptent tous.` : `The ${data.rows.length} most recent are shown; the total and the CSV include all of them.`}</p>
      ) : null}
    </section>
  );
}
