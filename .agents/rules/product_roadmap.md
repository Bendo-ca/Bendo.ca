# Bendo.ca Product & Monetization Roadmap

## Core Feature Directives

### 1. Bendo FlexRent (Strategy #1: Zenbase / Flex API OEM Integration)
- **Concept**: Rent-splitting feature allowing tenants to pay 50% on the 1st and 50% mid-month.
- **Provider Strategy**: OEM API partnership with **Zenbase** (Canada / QC & ON) / **Flex** (US).
- **Capital & Risk**: **$0 Balance Sheet Capital required**, **0% Default Risk** (API partner underwrites and absorbs defaults). Landlord paid 100% on the 1st of the month.
- **Monetization**: 30% - 40% monthly recurring rev-share bounty (**~$5.00 - $7.50 / active tenant / month**).
- **Target Schema Fields**: `Tenant.flexRentStatus`, `Tenant.zenbaseCustomerId`, `Tenant.flexRentEnrolledAt`.
- **Target API Routes**: `/api/integrations/zenbase/enroll`, `/api/integrations/zenbase/webhook`.

### 2. High-Margin Monetization Stack
- **Embedded ACH / EFT Fees**: $1.50 - $2.50 flat fee per rent payment (~90% margin).
- **Tenant Background Checks**: $39.99 - $49.99 application fee (~$25+ profit per application).
- **Embedded Renters Insurance**: $5 - $12/mo recurring commission via Lemonade / Cover Genius.
- **PayShield Rent Guarantee**: 2.0% gross monthly rent fee for landlord default protection.
