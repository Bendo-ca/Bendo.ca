"use client";

import Image from "next/image";
import { useState } from "react";
import { ChartPie, Droplets, Leaf, Zap } from "lucide-react";

export function ESG({ fr }: { fr: boolean }) {
  const [selected, setSelected] = useState(0);
  const metrics = [
    {
      label: fr ? "Énergie" : "Energy",
      unit: "kWh",
      values: [10800, 10150, 10400, 9300, 8950, 8420],
    },
    {
      label: fr ? "Eau" : "Water",
      unit: "m³",
      values: [390, 416, 375, 363, 352, 371],
    },
    {
      label: fr ? "Carbone" : "Carbon",
      unit: "kg CO₂e",
      values: [1480, 1330, 1180, 1230, 1100, 935],
    },
  ];
  const months = fr
    ? ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
  const { values, unit } = metrics[selected];
  const locale = fr ? "fr-CA" : "en-CA";
  const latest = values.length - 1;
  const change = (values[latest] - values[latest - 1]) / values[latest - 1];
  const format = (v: number) => v.toLocaleString(locale) + " " + unit;
  const features = [
    [Zap, fr ? "Gestion de l’énergie" : "Energy management"],
    [Leaf, fr ? "Bilan carbone" : "Carbon intelligence"],
    [Droplets, fr ? "Économie d’eau" : "Water conservation"],
    [ChartPie, fr ? "Rapports de durabilité" : "Sustainability reporting"],
  ] as const;
  return (
    <section
      id="esg"
      aria-labelledby="esg-heading"
      className="mx-auto grid max-w-[1160px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24"
    >
      <div className="lg:col-start-2 lg:row-start-1">
        <p className="flex flex-wrap items-center gap-3 text-sm font-semibold text-green-700">
          Bendo ESG
          <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800">
            {fr ? "En développement" : "In development"}
          </span>
        </p>
        <h2
          id="esg-heading"
          className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-balance sm:text-5xl"
        >
          {fr ? (
            <>
              Bâtir un secteur immobilier{" "}
              <span className="text-green-600">plus durable.</span>
            </>
          ) : (
            <>
              Building a more{" "}
              <span className="text-green-600">sustainable</span> real estate
              industry.
            </>
          )}
        </h2>
        <p className="mt-5 leading-7 text-slate-600">
          {fr
            ? "Bendo ESG vise à relier les factures aux données des immeubles pour repérer le gaspillage, maîtriser les coûts et mesurer les effets des travaux."
            : "Bendo ESG is designed to connect utility bills with building records so operators can spot waste, control expenses and measure the impact of improvements."}
        </p>
        <ul className="mt-7 grid gap-4 text-sm font-semibold sm:grid-cols-2">
          {features.map(([Icon, label]) => (
            <li key={label} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-50 text-green-700">
                <Icon aria-hidden size={20} strokeWidth={1.8} />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </div>
      <figure className="relative isolate overflow-hidden rounded-[28px] bg-[#008452] p-4 pt-36 sm:p-8 sm:pt-48 lg:col-start-1 lg:row-start-1">
        <div className="absolute inset-x-0 top-0 -z-10 h-2/3">
          <Image
            src="/landing/vancouver-skyline.jpg"
            alt=""
            fill
            sizes="(min-width:1024px) 550px, 100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#008452]" />
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-[0_16px_40px_#003c302b] sm:p-6">
          <p className="mb-4 text-sm font-semibold text-slate-700">
            {fr
              ? "Exemple de suivi d’un immeuble"
              : "Sample building performance"}
          </p>
          <div
            role="group"
            aria-label={fr ? "Indicateur" : "Metric"}
            className="grid grid-cols-3 rounded-xl bg-slate-100 p-1"
          >
            {metrics.map(({ label }, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
                className="min-h-10 cursor-pointer rounded-lg text-xs font-semibold text-slate-600 transition-colors hover:text-green-800 focus-visible:outline-green-700 aria-pressed:bg-white aria-pressed:text-green-700 aria-pressed:shadow-sm sm:text-sm"
              >
                {label}
              </button>
            ))}
          </div>
          <div
            aria-live="polite"
            aria-atomic="true"
            className="my-5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1"
          >
            <strong className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
              {format(values[latest])}
            </strong>
            <span className="text-xs font-medium text-slate-600">
              {fr ? "Juin" : "June"}{" "}
              <span
                className={change > 0 ? "text-amber-800" : "text-green-700"}
              >
                {change.toLocaleString(locale, {
                  style: "percent",
                  maximumFractionDigits: 1,
                  signDisplay: "always",
                })}
              </span>{" "}
              {fr ? "par rapport à mai" : "vs. May"}
            </span>
          </div>
          <ol className="grid grid-cols-6 gap-2">
            {values.map((value, i) => (
              <li
                key={i}
                className="text-center text-[10px] text-slate-500 sm:text-xs"
                title={format(value)}
              >
                <div className="mb-2 flex h-20 items-end justify-center">
                  <div
                    className={
                      "w-full max-w-10 rounded-t-md transition-[height] duration-300 motion-reduce:transition-none " +
                      (i === latest ? "bg-green-600" : "bg-emerald-100")
                    }
                    style={{
                      height: (value / Math.max(...values)) * 100 + "%",
                    }}
                  />
                </div>
                {months[i]}
                <span className="sr-only"> {format(value)}</span>
              </li>
            ))}
          </ol>
        </div>
      </figure>
    </section>
  );
}
