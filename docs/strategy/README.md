# Bendo product strategy

Recorded December 27, 2026 from two founder-provided briefs. Use this guide to interpret the originals. Check the current code and approved requirements for what actually ships.

1. [ESG blueprint](esg-blueprint.txt) covers the enterprise sales strategy, pilots, pricing, product roadmap, benchmarking, founder responsibilities, and investment milestones.
2. [Flex Rent blueprint](flex-rent-blueprint.txt) adds a flagship Finance product and revises the revenue mix and priorities. It preserves the standalone ESG strategy.

The originals include internal commercial assumptions, names, and unverified regulatory references. Keep them out of public assets, customer copy, demo data, and application defaults.

## How the products fit together

| Product | Role | Engineering implications |
| --- | --- | --- |
| Core | Property management, accounting, maintenance and operations | Share organization and property records, permissions, documents, ledgers and workflows across modules. |
| AI | Premium automation, forecasts, document extraction and operational insights | Respect the caller’s data access. Make extracted values reviewable and traceable to their source. |
| ESG | Enterprise entry point for operators with existing systems | Support standalone onboarding and imports alongside integrated Core workflows. Customers can keep their current ERP. |
| Finance | Embedded payments, financial integrations and Flex Rent | Distinguish rent obligations, partner funding, landlord settlements, tenant repayments, fees and adjustments. |

The ESG brief mentions Laravel. This checkout uses Next.js and TypeScript. Inspect the current authentication, database and accounting paths before choosing an implementation. Reuse existing infrastructure where appropriate.

## ESG workflow and sequencing

Start with paid pilots for commercial and multi-residential operators managing roughly 5–50 buildings. Validate pricing, historical data availability, onboarding effort and measurable savings. Core, payments and AI are immediate priorities. Develop ESG and sandbox Flex Rent in parallel as demand and resources allow.

1. Collect utility invoices, meter readings and property data. Preserve source records, units, dates and validation history.
2. Calculate consumption, cost and estimated emissions. Explain calculation factors and distinguish estimates from verified results.
3. Identify anomalies and potential savings. Turn findings into maintenance tasks or improvement projects.
4. Compare outcomes against a documented baseline and report financial and environmental results with an audit trail.

The initial scope is upload, extraction, manual entry, monthly trends, expense classification, historical comparisons, PDF/CSV exports and audit logs. Later phases add ENERGY STAR Portfolio Manager integration, forecasting, payback analysis, multilingual reporting, auditor access, equipment planning and normalization for weather and occupancy. Expand when customers and revenue justify it.

Keep organization data isolated. Cross-customer benchmarking requires voluntary participation, authorized aggregation, comparable cohorts and privacy safeguards. Start with centralized processing. Federated architecture is a later option. Verify current jurisdictional rules and exceptions before encoding reporting obligations or promising compliance.

## Flex Rent boundaries

Eligible tenants may choose installments. In the preferred model a financing partner advances full rent to the landlord on the contractual due date and manages credit exposure as agreed. Bendo handles applications, partner decisions, scheduling, consent, reconciliation and customer experience. The lower-exposure alternative collects installments before rent is due. Keep these flows distinct.

- Use sandbox decisions and simulated funds during development. The briefs do not authorize live transfers, direct lending, or credit decisions by Bendo.
- Before funded launch, confirm partner agreements, capital, risk allocation, flow of funds, specialized legal review, and applicable registrations or permits. Third-party funding alone does not settle Bendo’s obligations.
- Support identity and affordability checks, clear total costs and due dates before acceptance, recorded payment mandates, audit history, missed payments, hardship support and reconciliation.
- Measure repayment completion, repeat borrowing, borrowing costs, late payments, financial stress and housing stability before claiming social benefits.

## Financial assumptions

All figures are illustrative CAD scenarios. Keep them separate from production prices, underwriting rules, customer fees, actual revenue and investor claims.

| Scenario | Annual amount | Interpretation |
| --- | ---: | --- |
| Original ESG-only target | $1,007,280 | 60 companies at $149/month plus 600 buildings at $125/month, annualized |
| Revised software mix | $684,000 | Core $360,000 + ESG $240,000 + AI $84,000 in modeled ARR |
| Revised Flex Rent | $576,000 | 4,000 active tenants × $1,600/month × 12 × 0.75% hypothetical retained share |
| Revised combined model | $1,260,000 | Software ARR plus annualized transaction revenue |

The two scenarios are alternatives. Do not add the original ESG target to the revised mix. The 0.75% represents a hypothetical partner revenue share. It is not a tenant borrowing rate. Payment volume, transaction revenue, contracted ARR, cash collected and profit are separate metrics.
