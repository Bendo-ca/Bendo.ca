"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  availableBedOptions,
  BED_OPTIONS,
  CLEARED_FILTERS,
  formatPrice,
  hasActiveListingFilters,
  listingFiltersToQuery,
  MAX_LOCATION_LENGTH,
  priceLadder,
  type BedsFilter,
  type ListingFacets,
  type ListingFilters,
  type ListingPage,
  type ListingSort,
  type PublicListing,
} from "@/lib/listings/types";
import {
  formatPublicSiteCount,
  type PublicSiteConfig,
} from "@/lib/public-site/content";
import { useMapsConfig } from "@/lib/maps/use-maps-config";
import { fontDM, fontInstrument } from "./fonts";
import { ListingCard, ListingRowCard } from "./ListingCard";
import { PropertyMap } from "./PropertyMap";
import { useSavedHomes } from "./use-saved-homes";

/**
 * Public listings browser.
 *
 * Filtering, sorting and pagination all run on the server against the real
 * Property collection — this component only translates clicks into query-string
 * navigations, so results stay correct however many properties exist and the
 * URL is always shareable. The map is always on the left; how the results pane
 * beside it is laid out (cards vs rows) is the one piece of purely visual state
 * that stays local.
 */

type ViewMode = "grid" | "list";

const sortLabels: Record<ListingSort, string> = {
  newest: "Newest",
  "price-asc": "Price: Low to High",
  "price-desc": "Price: High to Low",
};

/**
 * Lights up the matching map pin while the pointer is over a result.
 *
 * The handlers live here rather than on the cards themselves: that is the only
 * interactivity the cards ever needed, and keeping it out of `ListingCard`
 * lets the homepage render its grid as plain server-side HTML.
 */
function HoverTarget({
  id,
  onHover,
  children,
}: {
  id: string;
  onHover: (id: string | null) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="contents"
      onMouseEnter={() => onHover(id)}
      onMouseLeave={() => onHover(null)}
    >
      {children}
    </div>
  );
}

function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        // `shrink-0` is what keeps these chips chips: inside the horizontal
        // strip on a phone, flex would otherwise compress each one until its
        // label wrapped and "2 bed" became a two-line circle.
        "shrink-0 whitespace-nowrap rounded-full border px-[17px] py-[10px] text-[13.5px] font-semibold transition-colors",
        active
          ? "border-mk-brand bg-mk-brand text-white shadow-[0_8px_18px_rgba(31,122,255,0.18)] dark:border-mk-brand dark:bg-mk-brand dark:text-white"
          : "border-mk-line-strong bg-mk-surface text-mk-ink hover:bg-mk-surface-2 dark:border-mk-line-strong dark:bg-mk-surface dark:text-mk-ink dark:hover:bg-mk-surface-2",
      )}
    >
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Filter fields
//
// One connected bar, the same object as the hero's search bar minus its
// button: caption over value, thin rules between the columns, stacked on a
// phone. The fields used to be separate pills, which read as four unrelated
// controls where the homepage reads as one search.
// ---------------------------------------------------------------------------

const BAR_CLASS =
  "flex w-full flex-col rounded-[22px] border border-mk-line-strong bg-mk-surface transition-colors focus-within:border-mk-brand sm:w-auto sm:flex-row sm:items-stretch sm:rounded-full dark:border-mk-line-strong dark:bg-mk-surface dark:focus-within:border-mk-brand";
const SEGMENT_CLASS = "relative flex flex-col gap-[3px] px-[18px] py-2";
const CAPTION_CLASS =
  "text-[10px] font-bold tracking-[0.5px] text-mk-faint dark:text-mk-faint";
const VALUE_CLASS = "text-[13.5px] font-bold text-mk-ink dark:text-mk-ink";

/** Horizontal rule between stacked fields, vertical once they sit in a row. */
function Divider() {
  return (
    <div
      aria-hidden
      className="mx-[18px] h-px shrink-0 bg-mk-line sm:mx-0 sm:my-2.5 sm:h-auto sm:w-px dark:bg-mk-line"
    />
  );
}

/**
 * A column whose value is chosen from a list.
 *
 * The native `<select>` is laid over the column at zero opacity rather than
 * styled: it keeps the platform's own dropdown — which on a phone is a
 * full-height wheel no custom menu matches — while the visible text stays the
 * design's. Same trick the sort control already uses.
 */
function SelectField<T extends string | number>({
  caption,
  value,
  display,
  options,
  onChange,
  className,
}: {
  caption: string;
  value: T | "";
  display: string;
  options: { value: T | ""; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn(fontDM, SEGMENT_CLASS, className)}>
      <span className={CAPTION_CLASS}>{caption}</span>
      {/* The chevron sits at the column's edge rather than trailing the text,
          so all three pickers line their arrows up down the bar. */}
      <span className={cn(VALUE_CLASS, "flex items-center justify-between gap-2")}>
        <span className="truncate">{display}</span>
        <ChevronDown aria-hidden className="size-3.5 shrink-0 text-[#98a2b3]" />
      </span>
      <select
        aria-label={caption}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
      >
        {options.map((option) => (
          <option key={String(option.value)} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The place box.
 *
 * Typing does not navigate on every keystroke — each one is a server render of
 * the whole result set — so edits settle for a moment first, and Enter or
 * picking a suggestion commits immediately. `committed` tracks what the URL was
 * last told, which is what lets the field follow a back-button or a Clear
 * filters press without also fighting the visitor mid-word.
 */
const LOCATION_COMMIT_DELAY_MS = 450;

function LocationField({
  caption,
  value,
  suggestions,
  onCommit,
  className,
}: {
  caption: string;
  value: string | null;
  suggestions: ListingFacets["locations"];
  onCommit: (value: string | null) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const committed = useRef(value ?? "");

  // Keeps the callback out of the debounce's dependencies: it closes over the
  // current filters and so changes identity on every parent render — including
  // the ones a mouse moving across the cards causes — which would otherwise
  // push the pending commit further away the longer someone hovered.
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  // The URL moved on its own (back/forward, or Clear filters): follow it,
  // unless what arrived is simply the echo of the commit we just made.
  useEffect(() => {
    const next = value ?? "";
    if (next !== committed.current) {
      committed.current = next;
      setDraft(next);
    }
  }, [value]);

  useEffect(() => {
    const next = draft.trim().replace(/\s+/g, " ");
    if (next === committed.current) return;
    const timer = setTimeout(() => {
      committed.current = next;
      commitRef.current(next || null);
    }, LOCATION_COMMIT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  const flush = () => {
    const next = draft.trim().replace(/\s+/g, " ");
    if (next === committed.current) return;
    committed.current = next;
    commitRef.current(next || null);
  };

  return (
    <div className={cn(fontDM, SEGMENT_CLASS, className)}>
      <label htmlFor="listing-location" className={CAPTION_CLASS}>
        {caption}
      </label>
      <div className="flex items-center gap-2">
        <input
          id="listing-location"
          type="search"
          list="listing-locations"
          autoComplete="off"
          maxLength={MAX_LOCATION_LENGTH}
          value={draft}
          placeholder="Anywhere"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              flush();
            }
          }}
          onBlur={flush}
          className={cn(
            VALUE_CLASS,
            "w-full min-w-0 bg-transparent outline-none placeholder:font-semibold placeholder:text-[#98a2b3] dark:placeholder:text-[#7d8aa0]",
          )}
        />
        {draft && (
          <button
            type="button"
            aria-label="Clear location"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setDraft("");
              committed.current = "";
              commitRef.current(null);
            }}
            className="text-[#98a2b3] transition-colors hover:text-[#101828] dark:hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {/* Real places from the portfolio, so the commonest search — pick your
          city — never depends on spelling it the way the data does. Anything
          typed is still sent: the server matches ZIP, street and name too. */}
      <datalist id="listing-locations">
        {suggestions.map((location) => (
          <option key={location.label} value={location.label} />
        ))}
      </datalist>
    </div>
  );
}

/** Shared shell so the real and static panes occupy the identical slot. */
const MAP_PANE_CLASS =
  "relative hidden h-[calc(100vh-var(--mk-header-h)-20px)] max-h-[926px] w-[38%] shrink-0 self-start overflow-hidden rounded-[20px] bg-[#eef0ea] dark:bg-[#1a2333] lg:sticky lg:top-[calc(var(--mk-header-h)+20px)] lg:block xl:w-[503px]";

/**
 * Rent pins for the homes on the current page.
 *
 * Real Google map once the install has a Maps key and at least one listing on
 * this page is geocoded; the original static image otherwise. Listings without
 * coordinates are simply absent from the real map rather than pinned at a made
 * up position — a wrong pin is worse than no pin.
 */
function MapPane({
  listings,
  hoveredId,
}: {
  listings: PublicListing[];
  hoveredId: string | null;
}) {
  const pins = useMemo(
    () =>
      listings
        .filter((listing) => listing.coordinates)
        .map((listing) => ({
          id: listing.id,
          coordinates: listing.coordinates!,
          price: listing.rentMin,
          // A span of rents reads as a floor, not a price.
          showFrom: listing.rentMin !== listing.rentMax,
          href: `/properties/${listing.id}`,
          label: listing.name,
        })),
    [listings],
  );

  const config = useMapsConfig();

  // Maps off, config not resolved yet, or nothing on this page is geocoded —
  // the design's static pane covers all three without a layout shift.
  if (!config || config.provider === "disabled" || pins.length === 0) {
    return <StaticMapPane listings={listings} hoveredId={hoveredId} />;
  }

  return (
    <PropertyMap className={MAP_PANE_CLASS} pins={pins} activeId={hoveredId} />
  );
}

/** Pre-geocoding fallback: the design's map image with hash-placed pins. */
function StaticMapPane({
  listings,
  hoveredId,
}: {
  listings: PublicListing[];
  hoveredId: string | null;
}) {
  const [zoom, setZoom] = useState(1);

  return (
    <div className={MAP_PANE_CLASS}>
      <Image
        src="/landing/map.jpg"
        alt="Map of available homes"
        fill
        sizes="503px"
        className="object-cover transition-transform duration-300"
        style={{ transform: `scale(${zoom})` }}
      />
      {/* Decorative park blocks from the design */}
      <div className="absolute left-[6%] top-[17.3%] h-[14%] w-[21.9%] rounded-[26px] bg-[#d8e8d4]/70" />
      <div className="absolute left-[65.6%] top-[67%] h-[10.8%] w-[17.9%] rounded-[26px] bg-[#d8e8d4]/70" />

      <div className="absolute left-4 top-4 rounded-full bg-white px-[15px] py-2 text-[12.5px] font-semibold text-[#475467] shadow-sm dark:bg-[#111826] dark:text-[#9aa7bd]">
        Move the map to search this area
      </div>

      {listings.map((listing) => (
        <div
          key={listing.id}
          style={{ left: `${listing.pin.left}%`, top: `${listing.pin.top}%` }}
          className={cn(
            "absolute rounded-full bg-[#101828] px-[13px] py-[7px] text-[12.5px] font-bold tabular-nums text-white transition-transform",
            hoveredId === listing.id
              ? "z-10 scale-110 border-2 border-white shadow-lg"
              : "hover:z-10 hover:scale-110 hover:border-2 hover:border-white",
          )}
        >
          {/* A span of rents reads as a floor, not a price. Keyed off the
              rollup rather than the free-unit count so a fully let building
              still pins "$1,200+" instead of a single misleading figure. */}
          {listing.rentMin === listing.rentMax
            ? formatPrice(listing.rentMin)
            : `${formatPrice(listing.rentMin)}+`}
        </div>
      ))}

      <div className="absolute bottom-4 right-4 flex w-[38px] flex-col items-center overflow-hidden rounded-[12px] bg-white shadow-sm dark:bg-[#111826]">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
          className="flex size-[38px] items-center justify-center text-[#475467] transition-colors hover:bg-neutral-100 dark:text-[#9aa7bd] dark:hover:bg-[#1a2333]"
        >
          <Plus className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
          className="flex size-[38px] items-center justify-center text-[#475467] transition-colors hover:bg-neutral-100 dark:text-[#9aa7bd] dark:hover:bg-[#1a2333]"
        >
          <Minus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function ListingsBrowser({
  result,
  filters,
  facets,
  savedOnly,
  copy,
}: {
  result: ListingPage;
  filters: ListingFilters;
  /**
   * The options every control offers, resolved from the portfolio server-side.
   * Passed in rather than fetched here so the filter bar renders complete on
   * the first paint, with no request per keystroke behind the place box.
   */
  facets: ListingFacets;
  savedOnly: boolean;
  /**
   * The page's editable copy, resolved server-side. Passed whole rather than
   * field by field so adding a string to the properties section stays a
   * one-file change; `seo` rides along unused, since it is spent in
   * generateMetadata before this ever renders.
   */
  copy: PublicSiteConfig["properties"];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [view, setView] = useState<ViewMode>("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState<Record<string, string[]>>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const listTopRef = useRef<HTMLDivElement>(null);
  const { savedIds } = useSavedHomes();

  const navigate = (
    next: Partial<ListingFilters>,
    nextSavedOnly = savedOnly,
    { keepPage = false }: { keepPage?: boolean } = {},
  ) => {
    const merged: ListingFilters = {
      ...filters,
      ...next,
      page: keepPage ? (next.page ?? filters.page) : (next.page ?? 1),
      ids: nextSavedOnly ? (next.ids ?? savedIds) : null,
    };
    const query = listingFiltersToQuery(merged, nextSavedOnly);
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  };

  // Saved homes live in localStorage, so the ids have to be pushed into the URL
  // for the server to filter on them. While the toggle is active, keep the URL
  // in step with the store — otherwise un-saving a home leaves it on screen.
  useEffect(() => {
    if (!savedOnly) return;
    const current = filters.ids ?? [];
    const changed =
      current.length !== savedIds.length ||
      current.some((id, index) => id !== savedIds[index]);
    if (changed) navigate({ ids: savedIds }, true);
    // `navigate` closes over the current filters; re-running on those is what
    // keeps the comparison above meaningful.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedOnly, savedIds, filters.ids]);

  const goToPage = (page: number) => {
    navigate({ page: Math.min(Math.max(1, page), result.pageCount) }, savedOnly, {
      keepPage: true,
    });
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const clearFilters = () => navigate({ ...CLEARED_FILTERS }, false);

  const toggleAdvanced = (group: string, value: string) => {
    setAdvancedFilters((current) => {
      const values = current[group] ?? [];
      return { ...current, [group]: values.includes(value) ? values.filter((item) => item !== value) : [...values, value] };
    });
  };

  const filtered = hasActiveListingFilters(filters, savedOnly);

  /**
   * The price bands, plus whatever ceiling is actually in the URL when it is
   * not one of them — a link shared before a unit was re-priced, or a
   * hand-typed `?maxRent=`. The control has to be able to show the filter that
   * is running, otherwise it reads as "Any price" over a filtered list.
   */
  const priceOptions = useMemo(() => {
    const values = priceLadder(facets.rentMin, facets.rentMax);
    if (filters.maxRent && !values.includes(filters.maxRent)) {
      values.push(filters.maxRent);
      values.sort((a, b) => a - b);
    }
    return values;
  }, [facets.rentMin, facets.rentMax, filters.maxRent]);

  const bedOptions = useMemo(() => {
    const available = new Set(
      availableBedOptions(facets.bedCounts).map((option) => option.value),
    );
    // Filtered from the full list rather than appended to the available ones,
    // so a chip the URL revives stays in its place in the row.
    return BED_OPTIONS.filter(
      (option) => available.has(option.value) || option.value === filters.beds,
    );
  }, [facets.bedCounts, filters.beds]);

  const homeTypeOptions = useMemo(() => {
    const options = facets.homeTypes.map(({ value, label }) => ({ value, label }));
    if (filters.homeType && !options.some((o) => o.value === filters.homeType)) {
      options.push({ value: filters.homeType, label: filters.homeType });
    }
    return options;
  }, [facets.homeTypes, filters.homeType]);

  const { listings, total, page, pageCount } = result;

  const listHead = (
    <div className="flex w-full items-center justify-between gap-3">
      <p className="text-[14px] tabular-nums text-mk-body dark:text-mk-body">
        {total} {total === 1 ? "home" : "homes"} in view
      </p>
      <div className="relative rounded-full border border-mk-line-strong bg-mk-surface px-4 py-[9px] text-[13.5px] font-semibold text-mk-ink transition-colors hover:bg-mk-surface-2 dark:border-mk-line-strong dark:bg-mk-surface dark:text-mk-ink dark:hover:bg-mk-surface-2">
        Sort: {sortLabels[filters.sort]} ▾
        <select
          aria-label="Sort properties"
          value={filters.sort}
          onChange={(event) =>
            navigate({ sort: event.target.value as ListingSort })
          }
          className="absolute inset-0 w-full cursor-pointer opacity-0"
        >
          {Object.entries(sortLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  const emptyState = (
    <div className="flex w-full flex-col items-center gap-4 rounded-[20px] border border-dashed border-mk-line-strong py-16 text-center dark:border-mk-line-strong">
      {/* Only the unfiltered copy is configurable: "no saved homes" is about
          the visitor's own list, not the portfolio, and an admin editing the
          filter message would otherwise silently rewrite both. */}
      <p className={cn(fontInstrument, "text-[18px] font-semibold text-mk-ink dark:text-mk-ink")}>
        {savedOnly ? "No saved homes yet" : copy.emptyHeading}
      </p>
      <p className="max-w-[380px] text-[13.5px] text-mk-body dark:text-mk-body">
        {savedOnly
          ? "Tap the heart on any property to keep it here."
          : copy.emptyBody}
      </p>
      {/* Nothing to clear when the portfolio itself is empty — the button
          would reload the same empty page and read as broken. */}
      {filtered && (
        <button
          type="button"
          onClick={clearFilters}
          className="rounded-full bg-mk-brand px-5 py-[10px] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0f6ef7] dark:bg-mk-brand dark:text-white dark:hover:bg-[#0f6ef7]"
        >
          Clear filters
        </button>
      )}
    </div>
  );

  const pager = pageCount > 1 && (
    <div className="flex w-full items-center justify-center gap-[10px]">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => goToPage(page - 1)}
        className="flex size-8 items-center justify-center rounded-2xl bg-mk-surface text-mk-ink transition-colors hover:bg-mk-surface-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-mk-surface-2 dark:text-mk-ink dark:hover:bg-mk-surface"
      >
        <ChevronLeft className="size-3.5" />
      </button>
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((num) => (
        <button
          key={num}
          type="button"
          aria-current={num === page ? "page" : undefined}
          onClick={() => goToPage(num)}
          className={cn(
            "flex size-8 items-center justify-center rounded-2xl text-[14px] font-bold tabular-nums transition-colors",
            num === page
              ? "bg-mk-brand text-white dark:bg-mk-brand dark:text-white"
              : "bg-mk-surface text-mk-ink hover:bg-mk-surface-2 dark:bg-mk-surface-2 dark:text-mk-ink dark:hover:bg-mk-surface",
          )}
        >
          {num}
        </button>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page === pageCount}
        onClick={() => goToPage(page + 1)}
        className="flex size-8 items-center justify-center rounded-2xl bg-mk-surface text-mk-ink transition-colors hover:bg-mk-surface-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-mk-surface-2 dark:text-mk-ink dark:hover:bg-mk-surface"
      >
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  );

  return (
    <div className="flex w-full flex-col gap-8 px-6 pb-16 pt-5 md:px-12 lg:px-20">
      {/* Page head */}
      <div className="flex w-full flex-col gap-2">
        <h1 className={cn(fontInstrument, "text-[28px] font-bold text-mk-ink dark:text-mk-ink")}>
          {copy.heading}
        </h1>
        {/* The count and its plural are tokens inside the editable sentence,
            so an admin can rewrite the whole line — or drop the number from
            it — without the pluralisation being welded into this JSX. */}
        <p className="text-[15px] text-mk-body dark:text-mk-body">
          {formatPublicSiteCount(copy.subheading, total)}
        </p>
      </div>

      {/* Filters — one row, and the bar in it is the homepage's search bar:
          same columns, same rules between them, same stacking on a phone. The
          bedroom chips are gone into it as a fourth column; five chips spent a
          whole row saying what one picker says. */}
      <div
        ref={listTopRef}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-2.5 scroll-mt-24"
      >
        <div className={cn(fontDM, BAR_CLASS)}>
          <LocationField
            caption="LOCATION"
            value={filters.location}
            suggestions={facets.locations}
            onCommit={(location) => navigate({ location })}
            className="sm:w-[190px]"
          />

          {/* The two pickers hide themselves when the portfolio cannot fill
              them: a single-type portfolio has nothing to choose between, and
              an empty ladder means there are no rents to band. A control that
              cannot narrow anything is noise, not a feature. */}
          {priceOptions.length > 0 && (
            <>
              <Divider />
              <SelectField<number>
                caption="MAX PRICE"
                value={filters.maxRent ?? ""}
                display={
                  filters.maxRent ? `${formatPrice(filters.maxRent)} / mo` : "Any"
                }
                options={[
                  { value: "", label: "Any price" },
                  ...priceOptions.map((price) => ({
                    value: price,
                    label: `${formatPrice(price)} / mo`,
                  })),
                ]}
                onChange={(value) =>
                  navigate({ maxRent: value ? Number(value) : null })
                }
                className="sm:w-[150px]"
              />
            </>
          )}

          {homeTypeOptions.length > 1 && (
            <>
              <Divider />
              <SelectField<string>
                caption="HOME TYPE"
                value={filters.homeType ?? ""}
                display={
                  homeTypeOptions.find((option) => option.value === filters.homeType)
                    ?.label ?? "Any"
                }
                options={[{ value: "", label: "Any type" }, ...homeTypeOptions]}
                onChange={(value) => navigate({ homeType: value || null })}
                className="sm:w-[140px]"
              />
            </>
          )}

          <Divider />
          {/* Only the counts the portfolio has — no option that lands on an
              empty page. Whatever the URL carries stays listed even if the
              inventory no longer backs it, so the running filter is always
              shown. */}
          <SelectField<number>
            caption="BEDS"
            value={filters.beds ?? ""}
            // "Any", not BED_OPTIONS' chip-era "All", so all four columns say
            // the same thing when nothing is chosen.
            display={
              filters.beds == null
                ? "Any"
                : (bedOptions.find((option) => option.value === filters.beds)
                    ?.short ?? "Any")
            }
            options={bedOptions.map((option) => ({
              value: option.value ?? "",
              label: option.value === null ? "Any bedrooms" : option.label,
            }))}
            onChange={(value) =>
              navigate({ beds: value === "" ? null : (Number(value) as BedsFilter) })
            }
            className="sm:w-[130px]"
          />
        </div>

        <Chip
          label="Pets OK"
          active={filters.petsOnly}
          onClick={() => navigate({ petsOnly: !filters.petsOnly })}
        />
        <Chip
          label="Available now"
          active={filters.availableOnly}
          onClick={() => navigate({ availableOnly: !filters.availableOnly })}
        />
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="listing-expanded-filters"
          onClick={() => setFiltersOpen((open) => !open)}
          className={cn("flex shrink-0 items-center gap-2 rounded-full border px-[17px] py-[10px] text-[13.5px] font-semibold transition-colors", filtersOpen ? "border-mk-brand bg-mk-brand text-white" : "border-mk-line-strong bg-mk-surface text-mk-ink hover:bg-mk-surface-2 dark:border-mk-line-strong dark:bg-mk-surface dark:text-mk-ink")}
        >
          Filters <ChevronDown className={cn("size-3.5 transition-transform", filtersOpen && "rotate-180")} />
        </button>
        {/* Only once something is on: an always-present Clear invites the
            question of what there is to clear. */}
        {filtered && (
          <button
            type="button"
            onClick={clearFilters}
            className="flex shrink-0 items-center gap-1.5 rounded-full px-[13px] py-[10px] text-[13.5px] font-semibold text-mk-body underline-offset-4 transition-colors hover:text-mk-brand hover:underline dark:text-mk-body dark:hover:text-mk-brand"
          >
            <X className="size-3.5" />
            Clear filters
          </button>
        )}

        {/* Layout toggle for the results pane; the map stays put either way.
            Gone below sm, where both layouts are a single column anyway and
            the row card's side-by-side photo has nowhere to go. */}
        <div className="ml-auto hidden shrink-0 overflow-hidden rounded-full border border-mk-line-strong bg-mk-surface sm:flex dark:border-mk-line-strong dark:bg-mk-surface">
          {(
            [
              { label: "Grid", value: "grid" },
              { label: "List", value: "list" },
            ] as const
          ).map((seg) => (
            <button
              key={seg.value}
              type="button"
              aria-pressed={view === seg.value}
              onClick={() => setView(seg.value)}
              className={cn(
                "px-[18px] py-[10px] text-[13.5px] font-semibold transition-colors",
                view === seg.value
                  ? "bg-mk-brand text-white dark:bg-mk-brand dark:text-white"
                  : "bg-mk-surface text-mk-ink hover:bg-mk-surface-2 dark:bg-transparent dark:text-mk-ink dark:hover:bg-mk-surface-2",
              )}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {filtersOpen && (
        <div id="listing-expanded-filters" className="w-full rounded-[22px] border border-mk-line-strong bg-mk-surface p-5 shadow-sm dark:border-mk-line-strong dark:bg-mk-surface">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField<string>
            caption="PROPERTY TYPE"
            value={filters.homeType ?? ""}
            display={homeTypeOptions.find((option) => option.value === filters.homeType)?.label ?? "Any type"}
            options={[{ value: "", label: "Any type" }, ...homeTypeOptions]}
            onChange={(value) => navigate({ homeType: value || null })}
          />
          <SelectField<number>
            caption="MAX PRICE"
            value={filters.maxRent ?? ""}
            display={filters.maxRent ? `${formatPrice(filters.maxRent)} / mo` : "Any price"}
            options={[{ value: "", label: "Any price" }, ...priceOptions.map((price) => ({ value: price, label: `${formatPrice(price)} / mo` }))]}
            onChange={(value) => navigate({ maxRent: value ? Number(value) : null })}
          />
          <Chip label="Pets OK" active={filters.petsOnly} onClick={() => navigate({ petsOnly: !filters.petsOnly })} />
          <Chip label="Available now" active={filters.availableOnly} onClick={() => navigate({ availableOnly: !filters.availableOnly })} />
          </div>
          <div className="mt-6 grid gap-5 border-t border-mk-line pt-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Move-in date", ["Available now", "Choose date"]],
              ["Bathrooms", ["1+", "1.5+", "2+"]],
              ["Parking", ["Included", "Indoor", "EV charging"]],
              ["Laundry", ["In-unit", "In-building"]],
              ["Furnished", ["Furnished", "Unfurnished"]],
              ["Utilities included", ["Heat", "Hydro", "Hot water", "Internet"]],
              ["Lease term", ["Month-to-month", "6 months", "12 months+"]],
              ["Accessibility", ["Elevator", "Wheelchair accessible"]],
            ].map(([label, options]) => <div key={label as string}><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.5px] text-mk-faint">{label}</p><div className="flex flex-wrap gap-2">{(options as string[]).map((option) => { const active = (advancedFilters[label as string] ?? []).includes(option); return <button key={option} type="button" onClick={() => toggleAdvanced(label as string, option)} className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", active ? "border-mk-brand bg-mk-brand text-white" : "border-mk-line-strong text-mk-ink hover:bg-mk-surface-2")}>{option}</button>; })}</div></div>)}
          </div>
        </div>
      )}

      <div
        aria-busy={isPending}
        className={cn("contents", isPending && "opacity-60")}
      >
        {/* The map is the constant; the toggle only reshapes the results pane. */}
        <div className="flex w-full items-start gap-6">
          <MapPane listings={listings} hoveredId={hoveredId} />
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            {listHead}
            {listings.length === 0 ? (
              emptyState
            ) : view === "grid" ? (
              <div className="grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {listings.map((listing) => (
                  <HoverTarget
                    key={listing.id}
                    id={listing.id}
                    onHover={setHoveredId}
                  >
                    <ListingCard listing={listing} />
                  </HoverTarget>
                ))}
              </div>
            ) : (
              <div className="flex w-full flex-col gap-5">
                {listings.map((listing) => (
                  <HoverTarget
                    key={listing.id}
                    id={listing.id}
                    onHover={setHoveredId}
                  >
                    <ListingRowCard listing={listing} />
                  </HoverTarget>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {pager}
    </div>
  );
}
