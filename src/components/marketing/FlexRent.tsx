"use client";

import { useState } from "react";
import { CalendarDays, Check } from "lucide-react";

export function FlexRent({ fr }: { fr: boolean }) {
  const [weekly, setWeekly] = useState(true);
  const dates = weekly ? [1, 8, 15, 22] : [1, 15];
  const money = (amount: number) =>
    amount.toLocaleString(fr ? "fr-CA" : "en-CA", {
      style: "currency",
      currency: "CAD",
      maximumFractionDigits: amount === 1600 ? 2 : 0,
    });
  return (
    <section
      id="flex-rent"
      className="mx-auto grid max-w-[1160px] items-center gap-10 px-6 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24"
    >
      <div>
        <p className="text-sm font-semibold text-blue-700">
          Bendo Flex Rent · {fr ? "En développement" : "In development"}
        </p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {fr ? "Votre loyer. À votre rythme." : "Your rent. Your schedule."}
        </h2>
        <p className="mt-5 leading-7 text-slate-600">
          {fr
            ? "Le modèle envisagé permettrait aux locataires admissibles de fractionner leur loyer. Un partenaire financier verserait le montant intégral au propriétaire à la date prévue au bail."
            : "Eligible tenants could split rent into smaller payments. Under the proposed plan, a financing partner would pay the owner in full on the lease due date."}
        </p>
        <ul className="mt-6 space-y-3">
          {(fr
            ? [
                "Versements hebdomadaires",
                "Versements aux deux semaines",
                "Suivi intégré des paiements et des soldes",
              ]
            : [
                "Weekly payments",
                "Biweekly payments",
                "Integrated payment and balance tracking",
              ]
          ).map((item) => (
            <li key={item} className="flex items-center gap-3 font-medium">
              <Check size={18} className="text-green-600" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-[28px] bg-blue-50 p-4 sm:p-8">
        <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-600">
              {fr ? "Loyer mensuel" : "Monthly rent"}
            </span>
            <strong className="text-xl tracking-tight">{money(1600)}</strong>
          </div>
          <div className="my-6 grid grid-cols-2 gap-2">
            {[true, false].map((w) => (
              <button
                key={String(w)}
                type="button"
                aria-pressed={weekly === w}
                onClick={() => setWeekly(w)}
                className="cursor-pointer rounded-xl border border-slate-200 px-1 py-3 text-xs text-slate-600 aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-800"
              >
                {w
                  ? fr
                    ? "Chaque semaine"
                    : "Weekly"
                  : fr
                    ? "Aux deux semaines"
                    : "Biweekly"}
                <span className="mt-1 block text-base font-semibold">
                  {w ? 4 : 2} × {money(w ? 400 : 800)}
                </span>
              </button>
            ))}
          </div>
          <ol aria-live="polite" className="min-h-48 divide-y divide-slate-100">
            {dates.map((day) => (
              <li key={day} className="flex h-12 items-center gap-3 text-sm">
                <CalendarDays size={17} aria-hidden className="text-blue-600" />
                {fr ? (day === 1 ? "1er janv." : day + " janv.") : "Jan " + day}
                <strong className="ml-auto tabular-nums">
                  {money(1600 / dates.length)}
                </strong>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-600">
          {fr
            ? "Exemple en dollars canadiens. Sous réserve d’admissibilité et d’une entente de financement. Les frais éventuels sont exclus et seraient communiqués avant acceptation."
            : "Illustrative plan in CAD, subject to eligibility and financing arrangements. Any applicable costs are excluded and would be disclosed before acceptance."}
        </p>
      </div>
    </section>
  );
}
