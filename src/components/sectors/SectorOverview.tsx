"use client";

import type { Lang, Label } from "@/lib/sectors/types";
import { pick } from "@/lib/sectors/types";
import { UI, money, t, type Row } from "./sector-ui";

type Kpi = { id: string; label: Label; value: number; unit: string; breakdown?: { key: string; value: number }[] };
type Alert = { id: string; level: "info" | "warning" | "critical"; label: Label; count: number };

export function formatKpi(kpi: Kpi, lang: Lang): string {
  const number = (value: number) => new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 2 }).format(value);
  switch (kpi.unit) {
    case "cents": return money(kpi.value, lang);
    case "pct": return `${number(kpi.value)} %`;
    case "years": return `${number(kpi.value)} ${lang === "fr" ? "an(s)" : "yr"}`;
    case "months": return `${number(kpi.value)} ${lang === "fr" ? "mois" : "mo"}`;
    case "days": return `${number(kpi.value)} ${lang === "fr" ? "j" : "d"}`;
    case "hours": return `${number(kpi.value)} h`;
    case "nights": return `${number(kpi.value)} ${lang === "fr" ? "nuits" : "nights"}`;
    case "cents_per_sqft_year": return `${money(kpi.value, lang)} / ${lang === "fr" ? "pi²/an" : "sq ft/yr"}`;
    case "kwh_per_sqft_year": return `${number(kpi.value)} kWh / ${lang === "fr" ? "pi²/an" : "sq ft/yr"}`;
    default: return number(kpi.value);
  }
}

const ALERT_STYLE: Record<Alert["level"], string> = {
  info: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100",
  warning: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
  critical: "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100",
};

export function SectorOverview({ dashboard, lang }: { dashboard: Row; lang: Lang }) {
  const kpis: Kpi[] = dashboard.kpis ?? [];
  const alerts: Alert[] = dashboard.alerts ?? [];
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <div key={kpi.id} className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{pick(kpi.label, lang)}</p>
            <p className="mt-1 text-2xl font-semibold">{formatKpi(kpi, lang)}</p>
            {kpi.breakdown && kpi.breakdown.length > 0 ? (
              <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                {kpi.breakdown.slice(0, 6).map((item) => (
                  <li key={item.key} className="flex justify-between gap-2"><span>{item.key}</span><span>{new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { maximumFractionDigits: 2 }).format(item.value)}</span></li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
      <section>
        <h2 className="mb-2 text-lg font-semibold">{t(UI.alerts, lang)}</h2>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t(UI.noAlerts, lang)}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {alerts.map((alert) => (
              <li key={alert.id} className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${ALERT_STYLE[alert.level]}`}>
                <span>{pick(alert.label, lang)}</span>
                <span className="font-semibold">{alert.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dashboard.truncated ? <p className="text-xs text-muted-foreground">{t(UI.truncated, lang)}</p> : null}
    </div>
  );
}
