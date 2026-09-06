import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";
import { landingFontVariables } from "@/components/landing/fonts-extra";
import { ListingsBrowser } from "@/components/landing/ListingsBrowser";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/landing/site-chrome";
import { getListingFacets } from "@/lib/listings/facets";
import { queryPublicListings } from "@/lib/listings/public-listings";
import {
  LISTINGS_PAGE_SIZE,
  listingFiltersToQuery,
  parseListingFilters,
  type ListingFilters,
  type ListingPage,
  type ListingSearchParams,
} from "@/lib/listings/types";
import { requirePublicPage } from "@/lib/public-site/guard";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";

/**
 * Admin toggles the page off, admin expects it gone — not gone once whatever
 * prerender is currently cached happens to expire.
 */
export const dynamic = "force-dynamic";

/**
 * Metadata reads the config directly instead of going through the guard: a
 * redirect() thrown here aborts the metadata pass rather than the render, and
 * the page component's own requirePublicPage() is what gates the page anyway.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { properties } = await getPublicSiteConfig();
  return {
    title: properties.seo.title,
    description: properties.seo.description,
    openGraph: {
      title: properties.seo.ogTitle,
      description: properties.seo.ogDescription,
      type: "website",
      images: [properties.seo.ogImage],
    },
  };
}

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<ListingSearchParams>;
}) {
  const config = await requirePublicPage("properties");
  const { filters, savedOnly } = parseListingFilters(await searchParams);

  // Unlike the homepage rail, this page is the whole portfolio: a building with
  // every unit let still gets a card, marked occupied. Visitors who only want
  // what they can move into have the "Available now" filter for that.
  //
  // The facets are what the filter bar's pickers offer; they are cached and
  // independent of the search, so they ride along with it rather than after it.
  const [result, facets] = await Promise.all([
    queryPublicListings(filters, { includeOccupied: true }),
    getListingFacets(),
  ]);

  // A hand-edited ?page= past the end would otherwise render an empty grid
  // under a "no homes match your filters" message, which is not what happened.
  if (result.listings.length === 0 && result.total > 0 && filters.page > result.pageCount) {
    const query = listingFiltersToQuery(
      { ...filters, page: result.pageCount },
      savedOnly,
    );
    redirect(query ? `/properties?${query}` : "/properties");
  }

  return (
    <div
      className={cn(
        ...landingFontVariables,
        "min-h-screen w-full bg-mk-canvas text-[#1b1b1b] dark:text-[#e8ecf3]",
      )}
      style={{ fontFamily: "var(--font-inter)" }}
    >
      <MarketingHeader active="Properties" />

      <div className="mx-auto flex max-w-[1440px] flex-col items-center">
        <ListingsBrowser
          result={result}
          filters={filters}
          facets={facets}
          savedOnly={savedOnly}
          copy={config.properties}
        />
        <MarketingFooter />
      </div>
    </div>
  );
}
