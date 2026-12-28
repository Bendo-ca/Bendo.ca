import { comparisonFeatures } from "@/lib/public-site/comparison-features";
import type { SectionCopy } from "@/lib/public-site/home-sections";
import { Check, ChevronDown } from "lucide-react";
import { type Plan, cad } from "./membershipPlans";

export function MembershipDetails({
  fr,
  plans,
  comparison,
  services,
  sections,
}: {
  fr: boolean;
  plans: Plan[];
  comparison: SectionCopy["comparison"];
  services: SectionCopy["services"];
  sections: Record<"calculator" | "services" | "comparison", boolean>;
}) {
  const levels: Record<string, string | boolean> = {
    y: true,
    n: false,
    b: comparison.basic,
    a: comparison.advanced,
    s: "Standard",
    p: comparison.priority,
    e: "Enterprise",
  };
  const rows: [string, readonly (string | number | boolean)[]][] = [
    [comparison.monthly, plans.map((p) => cad(p.base, fr))],
    [comparison.units, plans.map((p) => p.units)],
    [comparison.extra, plans.map((p) => cad(p.extra, fr, true))],
    [comparison.staff, plans.map((p) => p.staff ?? comparison.unlimited)],
    ...comparisonFeatures.map((feature): [string, (string | boolean)[]] => [
      comparison[feature],
      Array.from(
        comparison[(feature + "Levels") as keyof typeof comparison],
        (code) => levels[code],
      ),
    ]),
  ];
  const serviceRows = [
    [services.flexService, services.flexTerms],
    [services.paymentService, services.paymentTerms],
    [services.esgService, services.esgTerms],
    [services.aiService, services.aiTerms],
    [services.screeningService, services.screeningTerms],
    [services.identityService, services.identityTerms],
    [services.signatureService, services.signatureTerms],
    [services.migrationService, services.migrationTerms],
    [services.customService, services.customTerms],
    [services.dataService, services.dataTerms],
    [services.savingsService, services.savingsTerms],
  ];
  const summary =
    "flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold tracking-tight [&::-webkit-details-marker]:hidden";

  return (
    <div className="mt-9 divide-y divide-slate-200 border-y border-slate-200">
      {sections.comparison && (
        <details className="group">
          <summary className={summary}>
            {comparison.heading}
            <ChevronDown
              aria-hidden
              className="shrink-0 text-blue-600 group-open:rotate-180"
            />
          </summary>
          <div
            role="region"
            aria-label={comparison.heading}
            tabIndex={0}
            className="max-h-[65vh] overflow-auto rounded-xl border border-slate-200 bg-white"
          >
            <table className="w-full min-w-[530px] table-fixed text-center text-xs sm:min-w-[620px] sm:text-sm">
              <thead className="sticky top-0 z-10 bg-blue-50 text-blue-900">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 w-32 bg-blue-50 p-3 text-left sm:w-[28%]"
                  >
                    {comparison.features}
                  </th>
                  {plans.map((plan) => (
                    <th scope="col" className="p-3" key={plan.name}>
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, cells]) => (
                  <tr key={name} className="border-t border-slate-100">
                    <th
                      scope="row"
                      className="sticky left-0 bg-white p-3 text-left font-medium"
                    >
                      {name}
                    </th>
                    {cells.map((value, i) => (
                      <td
                        key={plans[i].name}
                        className="p-3 text-slate-700 even:bg-slate-50"
                      >
                        {typeof value === "boolean" ? (
                          <>
                            <span className="sr-only">
                              {value
                                ? fr
                                  ? "Inclus"
                                  : "Included"
                                : fr
                                  ? "Non inclus"
                                  : "Not included"}
                            </span>
                            {value ? (
                              <Check
                                size={18}
                                aria-hidden
                                className="mx-auto text-green-700"
                              />
                            ) : (
                              <span aria-hidden>—</span>
                            )}
                          </>
                        ) : (
                          value
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="my-4 text-sm text-slate-600">{comparison.note}</p>
        </details>
      )}
      {sections.services && (
        <details className="group">
          <summary className={summary}>
            {services.heading}
            <ChevronDown
              aria-hidden
              className="shrink-0 text-blue-600 group-open:rotate-180"
            />
          </summary>
          <p className="mb-4 text-sm text-slate-600">{services.note}</p>
          <dl className="mb-6 divide-y divide-slate-100 rounded-xl bg-white px-5">
            {serviceRows.map(([service, terms]) => (
              <div
                key={service}
                className="grid gap-1 py-3 text-sm sm:grid-cols-2"
              >
                <dt className="font-semibold">{service}</dt>
                <dd className="text-slate-600">{terms}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
