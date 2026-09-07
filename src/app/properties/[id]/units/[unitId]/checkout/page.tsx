import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/landing/site-chrome";
import { landingFontVariables } from "@/components/landing/fonts-extra";
import { CheckoutClient } from "@/components/landing/checkout/CheckoutClient";
import {
  demoListings,
  demoToPublicListing,
} from "@/components/landing/listings-data";
import { getPublicUnit } from "@/lib/listings/public-listings";
import type { PublicListing, PublicUnit } from "@/lib/listings/types";
import {
  emptyCheckoutDraft,
  leaseTermsFromQuery,
} from "@/lib/checkout/checkout-algorithms";
import type { CheckoutContext } from "@/lib/checkout/types";
import { auth } from "@/lib/auth";
import { requirePublicPage } from "@/lib/public-site/guard";

/**
 * The rental checkout — "apply for this unit".
 *
 * Gated by `propertyDetail` rather than a key of its own: a checkout is the
 * unit page's call to action, and an install that has switched the unit pages
 * off must not leave a way to apply for what it stopped advertising.
 *
 * The server's job here is to establish three things the client cannot be
 * trusted to decide — which unit this is, who is asking, and what lease terms
 * the query string legitimately describes — and hand them over as a draft.
 */

type Resolved = { listing: PublicListing; unit: PublicUnit };

async function resolveUnit(
  propertyId: string,
  unitId: string,
): Promise<Resolved | null> {
  // Demo homes stay applicable so a fresh install can walk the whole flow.
  const demo = demoListings.find((entry) => entry.id === propertyId);
  if (demo) {
    const listing = demoToPublicListing(demo);
    const unit = listing.units.find((candidate) => candidate.id === unitId);
    return unit ? { listing, unit } : null;
  }

  return getPublicUnit(propertyId, unitId);
}

/** `unitNumber` is free text an owner typed, and may already read "Unit 2". */
function unitHeading(unitNumber: string): string {
  return /^unit\b/i.test(unitNumber) ? unitNumber : `Unit ${unitNumber}`;
}

/**
 * Applying is a private act between one visitor and one manager — there is
 * nothing here for a search engine, and a checkout URL carrying someone's
 * chosen move-in date is not a page anyone should land on cold.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; unitId: string }>;
}): Promise<Metadata> {
  const { id, unitId } = await params;
  const resolved = await resolveUnit(id, unitId);

  return {
    title: resolved
      ? `Apply for ${unitHeading(resolved.unit.unitNumber)} — ${resolved.listing.name}`
      : "Apply for a home",
    robots: { index: false, follow: false },
  };
}

export default async function UnitCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; unitId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePublicPage("propertyDetail");

  const { id, unitId } = await params;
  const resolved = await resolveUnit(id, unitId);
  // `getPublicUnit` only surfaces AVAILABLE units, so a unit taken while this
  // link sat in someone's inbox 404s rather than accepting an application for
  // a home nobody can rent.
  if (!resolved) notFound();

  const { listing, unit } = resolved;
  const query = await searchParams;
  const session = await auth();
  const signedIn = Boolean(session?.user?.isActive);

  const context: CheckoutContext = {
    propertyId: listing.id,
    unitId: unit.id,
    propertyName: listing.name,
    unitLabel: unitHeading(unit.unitNumber),
    address: listing.address,
    image: unit.images[0] ?? listing.image,
    beds: unit.beds,
    baths: unit.baths,
    sqft: unit.sqft,
    rent: unit.rent,
    deposit: unit.deposit,
    availableFrom: unit.availableFrom,
    petsOk: listing.petsOk,
  };

  // Whatever the booking card put in the URL, clamped to what this unit can
  // actually honour — the picker's own bounds are a hint, not a guarantee.
  const leaseTerms = leaseTermsFromQuery(
    {
      moveIn: query.moveIn,
      term: query.term,
      adults: query.adults,
      children: query.children,
      pets: query.pets,
    },
    context,
  );

  let initialProfile: any = {};
  let dateOfBirth = "";

  if (signedIn && session?.user?.id) {
    try {
      const { mysqlQuery } = await import("@/lib/mysql");
      const userRows = await mysqlQuery<any[]>(
        "SELECT id, firstName, lastName, email, phone, address, kycJson FROM users WHERE id = ? LIMIT 1",
        [session.user.id]
      );
      if (userRows && userRows.length > 0) {
        const u = userRows[0];
        let kyc: any = {};
        if (u.kycJson) {
          try {
            kyc = typeof u.kycJson === "string" ? JSON.parse(u.kycJson) : u.kycJson;
          } catch {}
        }

        dateOfBirth = kyc.dateOfBirth || "";
        const emp = kyc.employmentInfo || {};
        const emergency =
          kyc.emergencyContact ||
          (Array.isArray(kyc.emergencyContacts) ? kyc.emergencyContacts[0] : {});

        initialProfile = {
          employer: emp.employer || "",
          position: emp.position || "",
          annualIncome: emp.income ? String(emp.income) : "",
          employmentStartDate: emp.startDate ? emp.startDate.substring(0, 10) : "",
          employerContact: emp.contact || emp.employerContact || "",
          currentAddress: u.address || kyc.currentAddress || "",
          emergencyContactName: emergency?.name || "",
          emergencyContactRelationship: emergency?.relationship || "",
          emergencyContactPhone: emergency?.phone || "",
          emergencyContactEmail: emergency?.email || "",
        };
      }

      // If user already applied previously, pre-fill with their latest application details
      const appRows = await mysqlQuery<any[]>(
        "SELECT monthlyIncome, employer, jobTitle, detailsJson FROM applications WHERE applicantId = ? ORDER BY createdAt DESC LIMIT 1",
        [session.user.id]
      );
      if (appRows && appRows.length > 0) {
        const app = appRows[0];
        let details: any = {};
        if (app.detailsJson) {
          try {
            details =
              typeof app.detailsJson === "string"
                ? JSON.parse(app.detailsJson)
                : app.detailsJson;
          } catch {}
        }
        const appProf = details.profile || {};
        initialProfile = {
          ...initialProfile,
          employer: app.employer || appProf.employer || initialProfile.employer || "",
          position: app.jobTitle || appProf.position || initialProfile.position || "",
          annualIncome: app.monthlyIncome
            ? String(Math.round(Number(app.monthlyIncome) * 12))
            : (appProf.annualIncome || initialProfile.annualIncome || ""),
          employmentStartDate:
            appProf.employmentStartDate || initialProfile.employmentStartDate || "",
          employerContact:
            appProf.employerContact || initialProfile.employerContact || "",
          currentAddress:
            appProf.currentAddress || initialProfile.currentAddress || "",
          currentLandlordName: appProf.currentLandlordName || "",
          currentLandlordContact: appProf.currentLandlordContact || "",
          reasonForMoving: appProf.reasonForMoving || "",
          emergencyContactName:
            appProf.emergencyContactName || initialProfile.emergencyContactName || "",
          emergencyContactRelationship:
            appProf.emergencyContactRelationship ||
            initialProfile.emergencyContactRelationship ||
            "",
          emergencyContactPhone:
            appProf.emergencyContactPhone || initialProfile.emergencyContactPhone || "",
          emergencyContactEmail:
            appProf.emergencyContactEmail || initialProfile.emergencyContactEmail || "",
          additionalNotes: appProf.additionalNotes || "",
        };
      }
    } catch (profileErr) {
      console.error("Failed to load applicant profile for checkout prefill:", profileErr);
    }
  }

  const draft = emptyCheckoutDraft(
    leaseTerms,
    signedIn
      ? {
          mode: "existing",
          firstName: session!.user.firstName ?? "",
          lastName: session!.user.lastName ?? "",
          email: session!.user.email,
          phone: session!.user.phone ?? "",
          dateOfBirth,
        }
      : {},
    initialProfile,
  );

  const unitHref = `/properties/${listing.id}/units/${unit.id}`;
  // Sign-in returns to this checkout with the terms intact, so a visitor who
  // realises mid-form that they already have an account loses nothing.
  const checkoutHref = `${unitHref}/checkout?${new URLSearchParams({
    moveIn: leaseTerms.moveInDate,
    term: String(leaseTerms.termMonths),
    adults: String(leaseTerms.occupants.adults),
    children: String(leaseTerms.occupants.children),
    pets: String(leaseTerms.occupants.pets),
  }).toString()}`;

  return (
    <div
      className={cn(
        ...landingFontVariables,
        "min-h-screen w-full bg-mk-canvas text-[#0f172a] dark:text-[#e8ecf3]",
      )}
      style={{ fontFamily: "var(--font-inter)" }}
    >
      <MarketingHeader active="Properties" />

      <div className="mx-auto flex max-w-[1440px] flex-col items-center">
        <div className="flex w-full flex-col gap-12 px-6 py-12 md:px-12 lg:px-20">
          <CheckoutClient
            context={context}
            initialDraft={draft}
            signInHref={`/auth/signin?callbackUrl=${encodeURIComponent(checkoutHref)}`}
            backHref={unitHref}
          />
        </div>

        <MarketingFooter />
      </div>
    </div>
  );
}
