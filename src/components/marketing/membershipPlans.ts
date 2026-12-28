// Proposed CAD prices in cents. This catalog does not grant account permissions.
import type { SectionCopy } from "@/lib/public-site/home-sections";

export function membershipPlans(copy: SectionCopy["pricing"]) {
  return (["essential", "professional", "enterprise"] as const).map((tier) => ({
    name: copy[`${tier}Name`],
    base: Math.round(Number(copy[`${tier}MonthlyCAD`]) * 100),
    units: Number(copy[`${tier}IncludedUnits`]),
    extra: Math.round(Number(copy[`${tier}ExtraCAD`]) * 100),
    staff: Number(copy[`${tier}Staff`]) || null,
  }));
}
export type Plan = ReturnType<typeof membershipPlans>[number];

export function cad(cents: number, fr: boolean, precision = false) {
  return (cents / 100).toLocaleString(fr ? "fr-CA" : "en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: precision || cents % 100 !== 0 ? 2 : 0,
  });
}

export function estimate(
  plan: Plan,
  units: number,
  annual: boolean,
  discountPercent: number,
) {
  const additional = Math.max(0, units - plan.units);
  const overage = additional * plan.extra;
  const fullYear = (plan.base + overage) * 12;
  const discount = annual ? Math.round((fullYear * discountPercent) / 100) : 0;
  const year = fullYear - discount;
  return {
    additional,
    overage,
    discount,
    year,
    monthly: Math.round(year / 12),
  };
}
