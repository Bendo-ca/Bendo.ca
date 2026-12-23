"use client";

/**
 * Bendo - Public site overview
 *
 * The module's front door: what is live right now, and a way into every
 * content editor. The switches here are the only controls in the module that
 * save on click rather than through a save bar — a toggle that needed a second
 * confirming click to take effect is the kind of thing that gets left half
 * done, and "is the marketing site up?" has to be answerable at a glance.
 */

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CircleHelp,
  FileText,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Mail,
  Navigation,
  Building2,
  Settings2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { PUBLIC_PAGE_KEYS, type PublicPageKey } from "@/lib/public-site/content";
import { usePublicSiteConfig } from "@/components/public-site/use-public-site-config";
import { useMarketplaceEnabled } from "@/hooks/useMarketplaceEnabled";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface PageRow {
  key: PublicPageKey;
  title: string;
  description: string;
  /** The real public URL, or the closest reachable one. */
  href: string;
  /** Shown under the link when `href` is not literally the gated route. */
  hrefNote?: string;
}

const PAGE_ROWS: PageRow[] = [
  {
    key: "home",
    title: "Home",
    description:
      "The marketing landing page — hero, featured listings, features, how it works and the FAQ.",
    href: "/",
  },
  {
    key: "properties",
    title: "Properties",
    description:
      "The public browse page with the map, filters and the full unit grid.",
    href: "/properties",
  },
  {
    key: "propertyDetail",
    title: "Property & unit detail",
    description:
      "Individual property pages and their unit pages, including the booking card.",
    href: "/properties",
    hrefNote: "Opens the browse page — detail URLs are per property.",
  },
  {
    key: "contact",
    title: "Contact",
    description:
      "The enquiry form plus the phone / email / office contact methods.",
    href: "/contact",
  },
];

interface EditorLink {
  href: string;
  title: string;
  description: string;
  icon: typeof Home;
}

const EDITOR_LINKS: EditorLink[] = [
  {
    href: "/dashboard/public-site/home",
    title: "Home page",
    description:
      "Hero copy and image, the featured listings rail, the three feature cards and the how-it-works steps.",
    icon: Home,
  },
  {
    href: "/dashboard/public-site/properties",
    title: "Properties pages",
    description:
      "Headings, the results sentence, empty states and the property detail page's section titles.",
    icon: Building2,
  },
  {
    href: "/dashboard/public-site/contact",
    title: "Contact page",
    description:
      "Heading and intro, the contact methods, and the form's button and confirmation copy.",
    icon: Mail,
  },
  {
    href: "/dashboard/public-site/company-pages",
    title: "Information pages",
    description: "Company, Resources, and Legal & Trust pages — including text, images, videos, and links.",
    icon: FileText,
  },
  {
    href: "/dashboard/public-site/faq",
    title: "FAQ",
    description:
      "Categories and their questions and answers. The filter chips follow the categories here.",
    icon: CircleHelp,
  },
  {
    href: "/dashboard/public-site/navigation",
    title: "Brand & navigation",
    description:
      "Wordmark and logo, the header links, and every line in the footer.",
    icon: Navigation,
  },
  {
    href: "/dashboard/public-site/settings",
    title: "Module settings",
    description:
      "Where visitors go when a page is off, the homepage listing count, and reset-to-defaults.",
    icon: Settings2,
  },
];

export default function PublicSiteOverviewPage() {
  const { t } = useLocalizationContext();
  const marketplace = useMarketplaceEnabled();
  const { config, setConfig, loading, saving, error, save } =
    usePublicSiteConfig();
  // Which switch is mid-request, so only that row spins while the rest of the
  // page merely locks.
  const [pending, setPending] = useState<string | null>(null);

  const toggleMaster = async (enabled: boolean) => {
    if (!config) return;
    const previous = config;
    setPending("master");
    setConfig({ ...config, enabled });
    const ok = await save(
      { enabled },
      {
        successMessage: enabled
          ? "Public site is live"
          : "Public site is switched off",
      },
    );
    // save() replaces the config with whatever came back, so a rollback is
    // only needed on the failure path.
    if (!ok) setConfig(previous);
    setPending(null);
  };

  const togglePage = async (row: PageRow, enabled: boolean) => {
    if (!config) return;
    const previous = config;
    setPending(row.key);
    setConfig({
      ...config,
      pages: { ...config.pages, [row.key]: { enabled } },
    });
    const ok = await save(
      { pages: { [row.key]: { enabled } } },
      {
        successMessage: `${row.title} is now ${enabled ? "live" : "off"}`,
      },
    );
    if (!ok) setConfig(previous);
    setPending(null);
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("nav.publicSite")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("pages.dash.publicSite.switchThePublicMarketingPages")}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {loading || !config ? (
        <OverviewSkeleton />
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Globe className="h-4 w-4 text-primary" />
                    {t("pages.dash.publicSite.marketingSite")}
                  </CardTitle>
                  <CardDescription>
                    {t("pages.dash.publicSite.theMasterSwitchTurningThis")}
                  </CardDescription>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <StatusBadge live={config.enabled} />
                  {pending === "master" && (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                  <Switch
                    checked={config.enabled}
                    disabled={saving}
                    aria-label={t("pages.dash.publicSite.enableThePublicMarketingSite")}
                    onCheckedChange={toggleMaster}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                {t("pages.dash.publicSite.whenAPageIsOff")}
                <code className="rounded bg-background px-1 py-0.5 text-xs">
                  {config.redirectPath}
                </code>{" "}
                {t("pages.dash.publicSite.signedInGoTo")}{" "}
                <code className="rounded bg-background px-1 py-0.5 text-xs">
                  {config.signedInRedirectPath}
                </code>
                {t("pages.dash.publicSite.targetsRest1")}{" "}
                <Link
                  href="/dashboard/public-site/settings"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("pages.dash.publicSite.moduleSettingsLink")}
                </Link>
                .
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("pages.dash.publicSite.pages")}</CardTitle>
              <CardDescription>
                {t("pages.dash.publicSite.aPageIsLiveOnly")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {PAGE_ROWS.map((row) => {
                const pageEnabled = config.pages[row.key].enabled;
                // La vitrine publique est coupée par MARKETPLACE_ENABLED, quel que soit l'interrupteur ci-dessous.
                const closedByMarketplace =
                  !marketplace &&
                  (row.key === "properties" || row.key === "propertyDetail");
                const live = config.enabled && pageEnabled && !closedByMarketplace;
                return (
                  <div
                    key={row.key}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{row.title}</p>
                        <StatusBadge
                          live={live}
                          // A page whose own switch is on but which the master
                          // switch is hiding needs to say so, or turning it
                          // "on" again looks like it did nothing.
                          mutedByMaster={pageEnabled && !config.enabled}
                        />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {row.description}
                      </p>
                      {closedByMarketplace && (
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                          {t("pages.dash.publicSite.closedThePublicMarketplaceIs")}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
                        <a
                          href={row.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {t("pages.dash.publicSite.openPage")}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        {row.hrefNote && (
                          <span className="text-xs text-muted-foreground">
                            {row.hrefNote}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {pending === row.key && (
                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                      )}
                      <Switch
                        checked={pageEnabled}
                        disabled={saving}
                        aria-label={t("pages.dash.publicSite.enableThePage", { title: row.title })}
                        onCheckedChange={(checked) => togglePage(row, checked)}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Separator />

          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight">
                {t("pages.dash.publicSite.editContent")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("pages.dash.publicSite.everyHeadingParagraphLabelAnd")}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {EDITOR_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <link.icon className="h-4 w-4 text-primary" />
                        {link.title}
                        <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </CardTitle>
                      <CardDescription>{link.description}</CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge({
  live,
  mutedByMaster,
}: {
  live: boolean;
  mutedByMaster?: boolean;
}) {
  const { t } = useLocalizationContext();
  if (live) {
    return (
      <Badge variant="secondary" className="text-xs">
        {t("pages.dash.publicSite.live")}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-xs text-muted-foreground">
      {mutedByMaster ? t("pages.dash.publicSite.hiddenByMasterSwitch") : t("pages.dash.publicSite.off")}
    </Badge>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="space-y-4 rounded-xl border p-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-16 w-full" />
      </div>
      <div className="space-y-3 rounded-xl border p-6">
        <Skeleton className="h-5 w-24" />
        {PUBLIC_PAGE_KEYS.map((key) => (
          <Skeleton key={key} className="h-20 w-full" />
        ))}
      </div>
    </div>
  );
}
