"use client";

import { useState } from "react";
import { CalendarDays, House, Wallet, SlidersHorizontal } from "lucide-react";

export function FlexRent({ fr }: { fr: boolean }) {
  const [weekly, setWeekly] = useState(true);
  const [rent, setRent] = useState(1600);
  const dates = weekly ? [1, 8, 15, 22] : [1, 15];
  const currency = new Intl.NumberFormat(fr ? "fr-CA" : "en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  });
  const amount = currency.format(rent / dates.length);
  const features = [
    [
      CalendarDays,
      fr
        ? "Versements chaque semaine ou aux deux semaines"
        : "Weekly or biweekly payments",
    ],
    [
      House,
      fr
        ? "Loyer intégral au propriétaire à l’échéance"
        : "Full rent to the owner on the due date",
    ],
    [
      Wallet,
      fr ? "Suivi des versements et du solde" : "Payment and balance tracking",
    ],
  ] as const;

  return (
    <section
      id="flex-rent"
      aria-labelledby="flex-heading"
      className="mx-auto grid max-w-[1160px] items-center gap-10 px-6 py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:py-24"
    >
      <div>
        <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-blue-600">
          Bendo Flex Rent
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
            {fr ? "En développement" : "In development"}
          </span>
        </p>
        <h2
          id="flex-heading"
          className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl"
        >
          {fr ? "Votre loyer." : "Your rent."}
          <span className="block text-blue-600">
            {fr ? "À votre rythme." : "Your schedule."}
          </span>
        </h2>
        <p className="mt-5 max-w-lg leading-7 text-slate-600">
          {fr
            ? "Les locataires admissibles pourraient fractionner leur loyer selon leurs jours de paie. Un partenaire financier verserait le loyer au propriétaire à la date prévue au bail."
            : "Eligible tenants could split rent to match their paydays. A financing partner would pay the property owner on the date set by the lease."}
        </p>
        <ul className="mt-7 space-y-4">
          {features.map(([Icon, label]) => (
            <li
              key={label}
              className="flex items-center gap-3 text-sm font-semibold sm:text-base"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <Icon size={20} strokeWidth={1.8} aria-hidden />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0754ca] via-[#0879e9] to-[#009ff5] p-4 sm:p-9">
        <div
          aria-hidden
          className="absolute -right-1/4 -bottom-1/2 -z-10 aspect-square w-full rounded-full border border-white/20 shadow-[0_0_0_52px_#ffffff0d,0_0_0_110px_#ffffff0d,0_0_0_180px_#ffffff0d]"
        />
        <h3 className="mb-5 flex items-center gap-3 px-1 pt-2 text-xl font-semibold tracking-tight text-white sm:pt-0 sm:text-2xl">
          <SlidersHorizontal size={21} aria-hidden className="shrink-0" />
          {fr ? "Simulez vos versements" : "Try a payment schedule"}
        </h3>
        <div className="rounded-2xl bg-white p-4 shadow-[0_16px_40px_#00327433] sm:p-7">
          <label
            htmlFor="flex-amount"
            className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-600"
          >
            {fr ? "Loyer mensuel" : "Monthly rent"}
            <strong className="text-2xl font-semibold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
              {currency.format(rent)}
            </strong>
          </label>
          <input
            type="range"
            id="flex-amount"
            min={400}
            max={5000}
            step={100}
            value={rent}
            aria-valuetext={currency.format(rent)}
            onChange={(event) => setRent(event.currentTarget.valueAsNumber)}
            className="my-2 block h-9 w-full cursor-pointer accent-blue-600"
          />
          <div
            role="group"
            aria-label={fr ? "Fréquence des versements" : "Payment frequency"}
            className="grid grid-cols-2 rounded-xl bg-slate-100 p-1"
          >
            {[true, false].map((w) => (
              <button
                key={String(w)}
                type="button"
                aria-pressed={weekly === w}
                onClick={() => setWeekly(w)}
                className="min-h-11 cursor-pointer rounded-lg px-1 py-2 text-xs font-semibold text-slate-600 transition-colors hover:text-blue-700 focus-visible:outline-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm sm:text-sm"
              >
                {w
                  ? fr
                    ? "Chaque semaine"
                    : "Weekly"
                  : fr
                    ? "Aux deux semaines"
                    : "Biweekly"}
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" className="mt-6">
            <p className="text-center text-lg font-semibold tracking-tight sm:text-xl">
              {dates.length} {fr ? "versements de" : "payments of"}{" "}
              <span className="text-blue-600">{amount}</span>
            </p>
            <ol
              className="relative mt-5 flex before:absolute before:inset-x-[12.5%] has-[li:nth-child(2):last-child]:before:inset-x-1/4 before:top-2 before:h-0.5 before:bg-blue-100"
              style={{ marginInline: weekly ? 0 : "16.6667%" }}
            >
              {dates.map((day) => (
                <li
                  key={day}
                  className="relative flex flex-1 flex-col items-center gap-2 text-xs font-medium text-slate-600 sm:text-sm"
                >
                  <span
                    aria-hidden
                    className="size-4 rounded-full border-[3px] border-blue-600 bg-white ring-4 ring-white"
                  />
                  {fr
                    ? day === 1
                      ? "1er janv."
                      : day + " janv."
                    : "Jan " + day}
                </li>
              ))}
            </ol>
          </div>
          <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">
            {fr
              ? "Exemple en dollars canadiens. Sous réserve d’admissibilité et d’une entente de financement. Les frais éventuels sont exclus et seraient communiqués avant acceptation."
              : "Illustrative plan in CAD, subject to eligibility and financing arrangements. Any applicable costs are excluded and would be disclosed before acceptance."}
          </p>
        </div>
      </div>
    </section>
  );
}
