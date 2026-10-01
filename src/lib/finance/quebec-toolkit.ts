export const QUEBEC_TAX_CLASSES = [
  "residential_exempt_review",
  "commercial_taxable_review",
  "mixed_use_review",
  "needs_review",
] as const;

export type QuebecTaxClass = (typeof QUEBEC_TAX_CLASSES)[number];

export function inferQuebecTaxClass(propertyType?: string, unitTypes: string[] = []): QuebecTaxClass {
  const text = `${propertyType || ""} ${unitTypes.join(" ")}`.toLowerCase();
  const residential = ["apartment", "condo", "house", "duplex", "triplex", "residential", "studio"].some((word) => text.includes(word));
  const commercial = ["commercial", "office", "retail", "industrial", "warehouse"].some((word) => text.includes(word));
  if (residential && commercial) return "mixed_use_review";
  if (commercial) return "commercial_taxable_review";
  if (residential) return "residential_exempt_review";
  return "needs_review";
}

export function rl31Readiness(input: {
  dwellingNumber?: string;
  civicAddress?: string;
  tenantName?: string;
  occupancyStart?: string;
  occupancyEnd?: string;
}) {
  const missing = [
    ["dwelling number", input.dwellingNumber],
    ["civic address", input.civicAddress],
    ["tenant name", input.tenantName],
    ["occupancy start", input.occupancyStart],
    ["occupancy end", input.occupancyEnd],
  ].filter(([, value]) => !String(value || "").trim()).map(([label]) => label);
  return {
    status: missing.length ? "missing_information" : "ready_for_review",
    missing,
  };
}

export function sanitizeSpreadsheetText(value: unknown) {
  const text = String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}
