"use client";

/**
 * « Mes espaces » : l'espace de l'occupant (locataire, résident, étudiant, client…) pour les secteurs du moteur.
 * Il y voit ses ententes et ses frais sous les mots de son secteur, et peut payer en SIMULATION (aucun argent réel).
 * Les données et l'isolation viennent du serveur (/api/tenant/portal) : ici, seulement l'affichage.
 * Un lien « ?link=… » reçu par courriel relie un compte existant à une fiche d'occupant.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PortalAgreement, PortalCharge, PortalPayload } from "@/lib/portal/model";
import { SECTOR_NAMES } from "@/lib/sectors/profiles";
import { termsFor } from "@/lib/portfolio/model";
import { pick, type Label } from "@/lib/sectors/types";
import { errorText, money, periodLabel, sectorApi, shortDate, t, useLang } from "@/components/sectors/sector-ui";

const L = (fr: string, en: string): Label => ({ fr, en });

const TEXT = {
  title: L("Mes espaces", "My spaces"),
  subtitle: L(
    "Vos ententes et vos paiements dans les secteurs où une fiche est rattachée à votre compte (résidence, chambre, local, case…).",
    "Your agreements and payments in the sectors where a record is linked to your account (residence, room, suite, locker…).",
  ),
  simulated: L(
    "Paiement simulé : aucun argent réel n'est prélevé. Le paiement en ligne réel viendra plus tard.",
    "Simulated payment: no real money is charged. Real online payment will come later.",
  ),
  unavailable: L(
    "Le paiement en ligne n'est pas encore disponible. Contactez votre gestionnaire pour payer.",
    "Online payment is not available yet. Contact your manager to pay.",
  ),
  agreements: L("Mes ententes", "My agreements"),
  charges: L("Mes frais", "My charges"),
  noAgreements: L("Aucune entente pour l'instant.", "No agreements yet."),
  noCharges: L("Aucun frais pour l'instant.", "No charges yet."),
  empty: L(
    "Aucun espace n'est rattaché à votre compte pour l'instant. Votre gestionnaire peut vous inviter : vous recevrez un courriel.",
    "No space is linked to your account yet. Your manager can invite you: you will receive an email.",
  ),
  due: L("À payer", "Due"),
  overdue: L("dont en retard", "of which overdue"),
  pay: L("Payer (simulation)", "Pay (simulation)"),
  paying: L("Paiement…", "Paying…"),
  paidOk: L("Paiement simulé enregistré : aucun argent réel n'a été prélevé.", "Simulated payment recorded: no real money was charged."),
  linkedOk: L("Votre compte est relié à votre espace.", "Your account is linked to your space."),
  dueDate: L("Échéance", "Due"),
  from: L("Du", "From"),
  to: L("au", "to"),
  truncated: L("La liste est tronquée : seuls les plus récents éléments sont affichés.", "The list is truncated: only the most recent items are shown."),
  loading: L("Chargement…", "Loading…"),
};

const STATUS: Record<string, { label: Label; tone: string }> = {
  active: { label: L("En cours", "Active"), tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  pending: { label: L("À venir", "Upcoming"), tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  ended: { label: L("Terminée", "Ended"), tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  open: { label: L("À payer", "Due"), tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  overdue: { label: L("En retard", "Overdue"), tone: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  paid: { label: L("Payé", "Paid"), tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  void: { label: L("Annulé", "Void"), tone: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
};

export default function PortalPage() {
  const lang = useLang();
  const [data, setData] = useState<PortalPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await sectorApi<PortalPayload>("GET", "/api/tenant/portal");
    if (!result.ok || !result.data) {
      setError(errorText(result, lang));
      return;
    }
    setError(null);
    setData(result.data);
  }, [lang]);

  useEffect(() => {
    // Lien de rattachement reçu par courriel : on l'accepte d'abord, puis on charge l'espace.
    const token = new URLSearchParams(window.location.search).get("link");
    const run = async () => {
      if (token) {
        window.history.replaceState(null, "", window.location.pathname);
        const linked = await sectorApi("POST", "/api/tenant/portal/link", { token });
        if (linked.ok) setNotice(t(TEXT.linkedOk, lang));
        else setError(linked.error === "email_mismatch"
          ? (lang === "fr" ? "Ce lien est destiné à un autre compte : connectez-vous avec l'adresse courriel qui l'a reçu." : "This link is for another account: sign in with the email address that received it.")
          : (lang === "fr" ? "Ce lien est invalide ou expiré." : "This link is invalid or has expired."));
      }
      await load();
    };
    void run();
  }, [load, lang]);

  const pay = async (charge: PortalCharge) => {
    setPaying(charge.id);
    setNotice(null);
    const result = await sectorApi("POST", `/api/tenant/portal/charges/${charge.id}/pay`, {});
    setPaying(null);
    if (!result.ok) {
      setError(result.error === "payments_unavailable" ? t(TEXT.unavailable, lang) : errorText(result, lang));
      return;
    }
    setError(null);
    setNotice(t(TEXT.paidOk, lang));
    await load();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t(TEXT.title, lang)}</h1>
        <p className="text-sm text-muted-foreground">{t(TEXT.subtitle, lang)}</p>
      </header>

      {error ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
      {notice ? <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{notice}</p> : null}

      {!data ? (
        <p className="text-sm text-muted-foreground">{t(TEXT.loading, lang)}</p>
      ) : data.agreements.length === 0 && data.charges.length === 0 ? (
        <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">{t(TEXT.empty, lang)}</p>
      ) : (
        <>
          <p className="rounded-md bg-muted/50 p-3 text-sm">{data.paymentsSimulated ? t(TEXT.simulated, lang) : t(TEXT.unavailable, lang)}</p>

          <section aria-labelledby="portal-agreements" className="space-y-3">
            <h2 id="portal-agreements" className="text-lg font-medium">{t(TEXT.agreements, lang)}</h2>
            {data.agreements.length === 0 ? <p className="text-sm text-muted-foreground">{t(TEXT.noAgreements, lang)}</p> : (
              <ul className="grid gap-3 md:grid-cols-2">
                {data.agreements.map((agreement) => <AgreementCard key={`${agreement.organizationId}:${agreement.id}`} agreement={agreement} lang={lang} />)}
              </ul>
            )}
          </section>

          <section aria-labelledby="portal-charges" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="portal-charges" className="text-lg font-medium">{t(TEXT.charges, lang)}</h2>
              <p className="text-sm" data-testid="portal-total">
                {t(TEXT.due, lang)} : <strong>{money(data.totals.dueCents, lang)}</strong>
                {data.totals.overdueCents > 0 ? <span className="text-red-700 dark:text-red-300"> ({t(TEXT.overdue, lang)} : {money(data.totals.overdueCents, lang)})</span> : null}
              </p>
            </div>
            {data.charges.length === 0 ? <p className="text-sm text-muted-foreground">{t(TEXT.noCharges, lang)}</p> : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">{lang === "fr" ? "Frais" : "Charge"}</th>
                      <th className="px-3 py-2 font-medium">{lang === "fr" ? "Secteur" : "Sector"}</th>
                      <th className="px-3 py-2 font-medium">{t(TEXT.dueDate, lang)}</th>
                      <th className="px-3 py-2 text-right font-medium">{lang === "fr" ? "Montant" : "Amount"}</th>
                      <th className="px-3 py-2 font-medium">{lang === "fr" ? "Statut" : "Status"}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.charges.map((charge) => (
                      <tr key={`${charge.organizationId}:${charge.id}`} className="border-t" data-testid="portal-charge">
                        <td className="px-3 py-2"><div>{charge.title}</div><div className="text-xs text-muted-foreground">{pick(charge.kind, lang)}{charge.propertyName ? ` · ${charge.propertyName}` : ""}</div></td>
                        <td className="px-3 py-2">{pick(SECTOR_NAMES[charge.sector], lang)}</td>
                        <td className="px-3 py-2">{shortDate(charge.dueDate, lang)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(charge.amountCents, lang)}</td>
                        <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS[charge.status].tone}`}>{pick(STATUS[charge.status].label, lang)}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {charge.canPay ? <Button size="sm" disabled={paying === charge.id} onClick={() => void pay(charge)}>{paying === charge.id ? t(TEXT.paying, lang) : t(TEXT.pay, lang)}</Button> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.truncated ? <p className="text-xs text-muted-foreground">{t(TEXT.truncated, lang)}</p> : null}
          </section>
        </>
      )}
    </div>
  );
}

function AgreementCard({ agreement, lang }: { agreement: PortalAgreement; lang: "fr" | "en" }) {
  const terms = termsFor(agreement.sector);
  const status = STATUS[agreement.status];
  return (
    <li className="space-y-1 rounded-lg border p-4" data-testid="portal-agreement">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{pick(SECTOR_NAMES[agreement.sector], lang)} · {agreement.organizationName}</div>
          <div className="font-medium">{pick(terms.agreement, lang)} — {agreement.propertyName}</div>
        </div>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${status.tone}`}>{pick(status.label, lang)}</span>
      </div>
      <div className="text-sm text-muted-foreground">{pick(terms.space, lang)} {agreement.spaceLabel}{agreement.address ? ` · ${agreement.address}` : ""}</div>
      <div className="text-sm">{agreement.startDate ? `${t(TEXT.from, lang)} ${shortDate(agreement.startDate, lang)}` : ""}{agreement.endDate ? ` ${t(TEXT.to, lang)} ${shortDate(agreement.endDate, lang)}` : ""}</div>
      <div className="text-sm font-medium tabular-nums">{money(agreement.rateCents, lang)} {periodLabel(agreement.ratePeriod, lang)}</div>
    </li>
  );
}
