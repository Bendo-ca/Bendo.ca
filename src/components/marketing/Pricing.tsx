"use client";
import type { SectionCopy } from "@/lib/public-site/home-sections";

import { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { membershipPlans, cad, estimate } from "./membershipPlans";
import { MembershipDetails } from "./MembershipDetails";

export function Pricing({
  fr,
  copy,
  calculator,
  comparison,
  services,
  sections,
}: {
  fr: boolean;
  copy: SectionCopy["pricing"];
  calculator: SectionCopy["calculator"];
  comparison: SectionCopy["comparison"];
  services: SectionCopy["services"];
  sections: Record<"calculator" | "services" | "comparison", boolean>;
}) {
  const plans = membershipPlans(copy);
  const [index, setIndex] = useState(1);
  const [input, setInput] = useState(calculator.defaultUnits);
  const [annual, setAnnual] = useState(false);
  const plan = plans[index];
  const units = Number(input);
  const valid = Number.isSafeInteger(units) && units > 0 && units <= 99999999;
  const result = valid
    ? estimate(plan, units, annual, Number(calculator.discountPercent))
    : null;
  const money = (n: number) => cad(n, fr, true);
  const audiences = [
    copy.essentialAudience,
    copy.professionalAudience,
    copy.enterpriseAudience,
  ];
  const benefits = [
    [
      copy.essentialBenefit1,
      copy.essentialBenefit2,
      copy.essentialBenefit3,
      copy.essentialBenefit4,
      copy.essentialBenefit5,
      copy.essentialBenefit6,
      copy.essentialBenefit7,
      copy.essentialBenefit8,
      copy.essentialBenefit9,
    ],
    [
      copy.professionalBenefit1,
      copy.professionalBenefit2,
      copy.professionalBenefit3,
      copy.professionalBenefit4,
      copy.professionalBenefit5,
      copy.professionalBenefit6,
      copy.professionalBenefit7,
      copy.professionalBenefit8,
      copy.professionalBenefit9,
      copy.professionalBenefit10,
    ],
    [
      copy.enterpriseBenefit1,
      copy.enterpriseBenefit2,
      copy.enterpriseBenefit3,
      copy.enterpriseBenefit4,
      copy.enterpriseBenefit5,
      copy.enterpriseBenefit6,
      copy.enterpriseBenefit7,
      copy.enterpriseBenefit8,
      copy.enterpriseBenefit9,
      copy.enterpriseBenefit10,
      copy.enterpriseBenefit11,
    ],
  ];
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="mx-auto max-w-[1160px] px-6 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-semibold text-blue-600">{copy.eyebrow}</p>
        <h2
          id="pricing-heading"
          className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl"
        >
          {copy.heading}
        </h2>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">
          {copy.description}
        </p>
        <p className="mt-3 text-sm font-medium text-slate-600">
          {copy.disclaimer}
        </p>
      </div>
      <div className="mt-12 grid gap-7 lg:grid-cols-3 lg:gap-5">
        {plans.map((p, i) => (
          <article
            key={p.name}
            className={
              "relative flex flex-col rounded-[24px] border bg-white p-6 xl:p-8 " +
              (i === 1
                ? "border-blue-600 shadow-[0_14px_46px_#075ad818] ring-1 ring-blue-600"
                : "border-slate-200")
            }
          >
            {i === 1 && (
              <span className="absolute -top-3.5 left-6 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white">
                {copy.badge}
              </span>
            )}
            <h3 className="text-2xl font-semibold tracking-tight">{p.name}</h3>
            <p className="mt-2 text-sm leading-5 text-slate-600 lg:min-h-10">
              {audiences[i]}
            </p>
            <p className="mt-5 flex items-baseline gap-1">
              <strong className="text-5xl font-semibold tracking-tight">
                {cad(p.base, fr)}
              </strong>
              <span className="text-sm text-slate-600">
                {fr ? "/mois" : "/month"}
              </span>
            </p>
            <p className="mt-4 font-semibold">
              {p.units} {copy.includedUnits}
            </p>
            <p className="mt-1 text-sm text-slate-600 lg:min-h-10">
              {money(p.extra)} {copy.extraUnit}
            </p>
            {sections.calculator && (
              <a
                href="#subscription-calculator"
                onClick={() => setIndex(i)}
                aria-label={(fr ? "Calculer le tarif " : "Estimate ") + p.name}
                className={
                  "mt-5 flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold " +
                  (i === 1
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "bg-blue-50 text-blue-700 hover:bg-blue-100")
                }
              >
                {copy.button}
                <ArrowRight size={16} aria-hidden />
              </a>
            )}
            <p className="mt-6 border-t border-slate-200 pt-6 text-sm font-semibold">
              {i === 0
                ? copy.benefitsHeading
                : fr
                  ? "Tout le forfait " + plans[i - 1].name + ", plus"
                  : "Everything in " + plans[i - 1].name + ", plus"}
            </p>
            <ul className="mt-4 space-y-3 text-sm">
              {benefits[i].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check
                    aria-hidden
                    size={16}
                    className="mt-0.5 shrink-0 text-green-600"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
      <p className="mx-auto mt-7 max-w-3xl text-center text-sm leading-6 text-slate-600">
        {copy.disclosure}
      </p>
      <MembershipDetails
        fr={fr}
        plans={plans}
        comparison={comparison}
        services={services}
        sections={sections}
      />
      {sections.calculator && (
        <div
          id="subscription-calculator"
          className="mt-12 grid scroll-mt-6 items-center gap-8 rounded-[28px] bg-gradient-to-br from-[#0754ca] to-[#0087ec] p-5 text-white sm:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14"
        >
          <div className="min-w-0">
            <h3 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {calculator.calculatorTitle}
            </h3>
            <div
              role="group"
              aria-label={fr ? "Abonnement" : "Membership"}
              className="mt-7 flex flex-wrap gap-1 rounded-2xl bg-blue-950/25 p-1"
            >
              {plans.map((p, i) => (
                <button
                  type="button"
                  key={p.name}
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                  className="min-h-11 flex-1 cursor-pointer rounded-xl px-2 text-sm font-semibold hover:bg-white/10 aria-pressed:bg-white aria-pressed:text-blue-700"
                >
                  {p.name}
                </button>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="managed-units" className="font-semibold">
                {calculator.managedUnits}
              </label>
              <input
                id="managed-units"
                type="number"
                inputMode="numeric"
                min={1}
                max={99999999}
                step={1}
                value={input}
                aria-invalid={!valid}
                onChange={(e) => setInput(e.target.value)}
                className="w-32 rounded-xl bg-white px-3 py-2 text-right text-lg font-semibold text-slate-950"
              />
            </div>
            {!valid && (
              <p role="alert" className="mt-2 text-sm">
                {fr
                  ? "Saisissez un nombre entier de 1 à 99 999 999."
                  : "Enter a whole number from 1 to 99,999,999."}
              </p>
            )}
            <label className="mt-6 flex cursor-pointer items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={annual}
                onChange={(e) => setAnnual(e.target.checked)}
                className="size-5 shrink-0 accent-green-600"
              />
              {fr
                ? "Facturation annuelle — économisez " +
                  calculator.discountPercent +
                  " %"
                : "Annual billing — save " + calculator.discountPercent + "%"}
            </label>
            <p className="mt-5 text-sm leading-6">
              {calculator.unitDefinition.trim()}{" "}
              <Link
                className="font-semibold underline underline-offset-4"
                href={calculator.contactPath}
              >
                {calculator.contactLabel}
              </Link>
            </p>
          </div>
          <div
            aria-live="polite"
            aria-atomic="true"
            className="min-w-0 rounded-2xl bg-white p-5 text-slate-950 shadow-xl sm:p-8"
          >
            <p className="text-lg font-semibold text-blue-700">{plan.name}</p>
            <dl className="mt-5 space-y-3 text-sm text-slate-600">
              {[
                [calculator.baseLabel, money(plan.base)],
                [
                  calculator.additionalLabel +
                    " (" +
                    (result?.additional ?? "—") +
                    ")",
                  result ? money(result.overage) : "—",
                ],
                ...(annual
                  ? [
                      [
                        calculator.discountLabel,
                        result ? "−" + money(result.discount / 12) : "—",
                      ],
                    ]
                  : []),
              ].map(([k, v]) => (
                <div key={k} className="flex flex-wrap justify-between gap-2">
                  <dt>{k}</dt>
                  <dd className="font-semibold text-slate-950 tabular-nums">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 border-t border-slate-200 pt-5 text-sm font-medium">
              {calculator.monthlyLabel}
            </p>
            <strong className="mt-2 block text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">
              {result ? money(result.monthly) : "—"}
            </strong>
            <p className="mt-3 text-sm text-slate-600">
              {calculator.annualLabel}: {result ? money(result.year) : "—"}
            </p>
            <p className="mt-5 text-xs leading-5 text-slate-500">
              {calculator.estimateNote}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
