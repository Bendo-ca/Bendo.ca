# Financial Performance

## Architecture

Financial Performance is a reporting and control layer over Bendo's operational records. It does not copy rent charges, rent receipts or existing expenses into a second ledger.

| Source | Financial use |
| --- | --- |
| `Invoice` | Scheduled rent and other tenant charges on the accrual basis |
| `Payment` | Collected rent and other cash receipts on the cash basis |
| `Expense` | Operating expenses or capital expenditures after classification |
| `MortgagePayment` | Actual or projected principal, interest, fees and escrow |
| `FinancialEntry` | Supplemental entries not already represented by an operational record |
| `FinancialBudget` | Versioned monthly plans |
| `UnitFinancialPeriod` | Dated unit rent and rentable-status history used for gross potential rent |
| `CashAccount` / `BankTransaction` | Opening balances, bank movements and reconciliation state |
| `ExchangeRate` | Immutable dated conversion rates captured with each foreign-currency entry |
| `Vendor` | Organization-scoped vendor directory |
| `RecurringFinancialEntry` | Idempotent templates for regular financial entries |

Properties are the authorization boundary in the current single-company architecture. Every API resolves the authenticated user's property scope on the server. Admins can report across the portfolio; other finance users only receive properties they own or manage. A future organization table can replace the current `organizationKey` without changing the calculation context.

New monetary fields use integer minor units (`12345` = CAD 123.45). Conversion rounds half-up at the API boundary. Calculations use `bigint`, and JSON responses expose amounts as decimal strings. Legacy monetary fields are converted to minor units once when read or migrated.

## Calculation layers

1. Effective gross income = scheduled rent + other property income - vacancy - concessions - credits - bad debt.
2. NOI = effective gross income - property operating expenses.
3. Debt service = mortgage principal + mortgage interest + other required loan payments.
4. Cash flow before tax = NOI - debt service - capital expenditures paid.
5. Cash flow after tax = cash flow before tax - actual or estimated tax.
6. Net change in property cash = cash flow after tax + owner contributions - owner distributions.

Mortgage principal, mortgage interest, financing costs, capital expenditures, depreciation, tax, owner activity and corporate overhead never enter NOI. NOI is described as a Bendo property-operating metric, not a standardized GAAP subtotal.

Cash reports use payment dates and received/paid amounts. Accrual reports use charge, invoice or service dates and incurred totals. Actual, imported and user-entered values are kept separate from projected, estimated and budgeted values. Actual mortgage payments replace projected lines with the same scheduled date when a schedule is displayed.

## Mortgage conventions

Each loan stores its compounding convention. Canadian residential mortgages can select `semi_annual_not_in_advance`; Bendo never infers that convention from the property country. The amortization service produces a deterministic payment schedule and adjusts the final payment for rounding so its closing balance is exactly zero. Historical reporting uses confirmed payment splits when available.

## Capital expenditures

Capital projects group long-lived improvements and may link back to maintenance requests and work orders. Routine repairs stay in operating expenses. A description may support a suggestion in the UI, but Bendo never makes a final capitalization decision. Depreciation metadata is stored independently and depreciation is excluded from NOI and property cash flow.

## Categories and audit

Run the migration to seed protected system categories:

```sh
npm run db:migrate-financial-performance
MIGRATE_APPLY=1 npm run db:migrate-financial-performance
```

The first command is a dry run. The applied migration is idempotent and marks unclassified legacy expenses for review rather than guessing. Add a custom category through the category API with a unique code and one of the classifications in `src/lib/finance/types.ts`. System categories are never deleted; custom categories with activity should be deactivated.

The migration also creates an opening rent snapshot for every existing unit. Earlier periods still warn when Bendo must fall back to the current unit rent because the application cannot reconstruct changes that were never recorded. New changes should add non-overlapping `UnitFinancialPeriod` records.

Financial create, approve, post, classify, void and reverse actions write to the existing append-only audit log. Posted entries are not silently edited. Correct them with a void or reversal that records the reason and previous values.

## Reports and exports

The overview and report APIs receive an explicit context: authorized properties, exact start/end dates, cash or accrual basis, actual/projected selection, currency and timezone. Accountant CSV export combines authorized source records and neutralizes cells beginning with `=`, `+`, `-` or `@`. Exports are management records, not completed GAAP financial statements.

To add a KPI, implement it in `src/lib/finance/calculations.ts`, return `null` for an unavailable denominator, add a focused algorithm test, and then expose it through the overview service. Do not calculate formulas in React components or route handlers.

## Quebec and Canadian guardrails

- Security deposits remain liabilities and are excluded from revenue. In Quebec, Civil Code article 1904 restricts advance rent and additional deposits; the UI must not encourage an ordinary residential security-deposit charge.
- Bendo does not automatically impose late fees or determine their enforceability. The Tribunal administratif du logement guidance governs rent due dates and landlord remedies.
- Long-term residential rent defaults to GST/QST-exempt treatment. Commercial and short-term supplies require their own tax treatment.
- Current versus capital treatment and mortgage-interest deductibility remain subject to CRA and Revenu Québec rules and professional judgment.

Primary references:

- Québec Civil Code, article 1904: https://www.legisquebec.gouv.qc.ca/fr/showversion/cs/CCQ-1991?code=se%3A1904
- Tribunal administratif du logement, Paying the rent: https://www.tal.gouv.qc.ca/en/being-a-lessee/paying-the-rent
- CRA T4036 Rental Income: https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/t4036/rental-income.html
- Revenu Québec, Income and expenses: https://www.revenuquebec.ca/en/citizens/your-situation/landlord/income-and-expenses/

## Tests

```sh
npm run test:domain-algorithms
npx tsc --noEmit
npm run lint
npm run build
```

## Operational integrations

Cash accounts support both manual and connected operation. Users can enter signed bank movements directly or import a batch; both remain visible until reconciled. Plaid Link connects Canadian deposit accounts, stores its access token encrypted, imports transaction changes through `/transactions/sync`, and updates current balances. Plaid webhooks are signature-verified before they can trigger a synchronization. Provider transaction IDs make every retry idempotent.

Foreign transactions capture the exact dated exchange rate and base-currency amounts at creation. The sync endpoint imports CAD reference rates from the Bank of Canada Valet API; an existing rate is never overwritten. The Bank of Canada describes these as indicative daily averages, so reports retain the source and date.

Recurring generation uses a deterministic key made from the template and due date. Re-running a job is safe. Templates may create drafts or posted entries, and the generator advances the next date only after processing the due item. A distributed database lease allows Bendo's built-in Node worker to run recurring generation, Plaid synchronization and exchange-rate synchronization every 15 minutes without duplicate work across application processes. The protected cron endpoint remains available as a manual recovery trigger.

Tax values remain actual, user-entered or estimated management values. Estimated tax applies the configured rate only when no tax entry exists for the report context. It is never presented as tax advice or a completed return.

## Known limitations

- Rent changes before the migration snapshot cannot be reconstructed automatically; enter known historical periods to remove the warning.
- Live Plaid synchronization requires `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` and a stable `DATA_ENCRYPTION_KEY` in the deployment environment. Set `PLAID_REDIRECT_URI` when a bank uses Plaid's OAuth flow.
- Cash is labelled unreconciled while imported movements remain unmatched.
- Bank of Canada exchange-rate coverage is limited to the currencies and publication dates offered by its Valet service.
