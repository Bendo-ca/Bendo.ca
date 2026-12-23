"use client";

/**
 * Bendo - Public site module settings
 *
 * The module keeps its own settings screen instead of adding a page under
 * /dashboard/settings: everything about the marketing site — the switches, the
 * copy, the redirect targets — is reachable from one place, and an install
 * that never turns the public site on never sees any of it.
 *
 * The save posts a hand-built minimal patch rather than the sections these
 * fields live in. The listing count sits inside `home`, and posting the whole
 * `home` section from here would quietly overwrite hero and FAQ copy with
 * whatever this page happened to load.
 */

import { useEffect, useMemo, useState } from "react";
import {
  CircleAlert,
  Link2,
  ListOrdered,
  Map,
  RotateCcw,
  Loader2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PUBLIC_SITE_LIMITS } from "@/lib/public-site/content";
import {
  EditorPage,
  EditorSection,
  NumberField,
  TextField,
} from "@/components/public-site/editor-shell";
import {
  usePublicSiteConfig,
  type PublicSiteSection,
} from "@/components/public-site/use-public-site-config";
import { MapsSettingsForm } from "@/components/settings/maps/maps-settings-form";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
interface SettingsForm {
  redirectPath: string;
  signedInRedirectPath: string;
  listingCount: number;
}

/**
 * The same rule the resolver applies, backslash rejection included. Enforcing
 * it here too is not belt and braces — the resolver silently swaps an off-site
 * target for the default, so without this the admin would type
 * "https://example.com", save successfully, and watch the field snap back with
 * no explanation.
 */
function isInternalPath(value: string): boolean {
  return (
    value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")
  );
}

interface ResetTarget {
  /** Omitted means "the whole configuration". */
  section?: PublicSiteSection;
  title: string;
  description: string;
}

const RESET_TARGETS: ResetTarget[] = [
  {
    section: "home",
    title: "Home page",
    description:
      "Hero, featured listings rail, feature cards, how-it-works steps and the FAQ.",
  },
  {
    section: "properties",
    title: "Properties page",
    description: "Headings, the results sentence and the empty state.",
  },
  {
    section: "propertyDetail",
    title: "Property detail",
    description: "Section headings and the booking card's button label.",
  },
  {
    section: "contact",
    title: "Contact page",
    description: "Heading, intro, contact methods and the form copy.",
  },
  {
    section: "brand",
    title: "Brand",
    description: "Wordmark, logo path and tagline.",
  },
  {
    section: "nav",
    title: "Header navigation",
    description: "Header links and the sign-in button labels.",
  },
  {
    section: "footer",
    title: "Footer",
    description:
      "Tagline, column headings, legal labels, copyright and social row.",
  },
  {
    section: "pages",
    title: "Page switches",
    description: "Puts all four public pages back on.",
  },
  {
    title: "Everything",
    description:
      "Clears every customisation in this module and returns the public site to exactly what the app ships with.",
  },
];

export default function PublicSiteSettingsPage() {
  const { t } = useLocalizationContext();
  const { config, loading, saving, error, save, resetSection } =
    usePublicSiteConfig();

  const [form, setForm] = useState<SettingsForm | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState("");

  useEffect(() => {
    if (!config) return;
    const next: SettingsForm = {
      redirectPath: config.redirectPath,
      signedInRedirectPath: config.signedInRedirectPath,
      listingCount: config.home.listings.count,
    };
    setForm(next);
    setSavedSnapshot(JSON.stringify(next));
  }, [config]);

  const dirty = useMemo(
    () => form !== null && JSON.stringify(form) !== savedSnapshot,
    [form, savedSnapshot],
  );

  const pathError =
    form &&
    !isInternalPath(form.redirectPath) &&
    "Signed-out redirect must be a path inside the app, starting with a single /";
  const signedInPathError =
    form &&
    !isInternalPath(form.signedInRedirectPath) &&
    "Signed-in redirect must be a path inside the app, starting with a single /";

  const handleSave = async () => {
    if (!form || pathError || signedInPathError) return;
    await save({
      redirectPath: form.redirectPath,
      signedInRedirectPath: form.signedInRedirectPath,
      home: { listings: { count: form.listingCount } },
    });
  };

  const handleDiscard = () => {
    if (savedSnapshot) setForm(JSON.parse(savedSnapshot) as SettingsForm);
  };

  return (
    <EditorPage
      title={t("pages.dash.publicSite.settings.moduleSettings")}
      description={t("pages.dash.publicSite.settings.settingsForThePublicSite")}
      loading={loading || !form}
      saving={saving}
      dirty={dirty && !pathError && !signedInPathError}
      error={error}
      onSave={handleSave}
      onDiscard={handleDiscard}
    >
      {form && (
        <>
          <EditorSection
            title={t("pages.dash.publicSite.settings.redirectsWhenAPageIs")}
            description={t("pages.dash.publicSite.settings.aSwitchedOffPageBehaves")}
            icon={Link2}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.dash.publicSite.settings.signedOutVisitors")}
                value={form.redirectPath}
                onChange={(redirectPath) => setForm({ ...form, redirectPath })}
                placeholder="/auth/signin"
                help="Where someone who is not logged in lands. Default /auth/signin."
              />
              <TextField
                label={t("pages.dash.publicSite.settings.signedInUsers")}
                value={form.signedInRedirectPath}
                onChange={(signedInRedirectPath) =>
                  setForm({ ...form, signedInRedirectPath })
                }
                placeholder="/dashboard"
                help="Where a logged-in user lands instead. Default /dashboard."
              />
            </div>
            {(pathError || signedInPathError) && (
              <p
                role="alert"
                className="flex items-start gap-2 text-sm text-destructive"
              >
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{pathError || signedInPathError}</span>
              </p>
            )}
          </EditorSection>

          <EditorSection
            title={t("pages.dash.publicSite.settings.homePageListings")}
            description={t("pages.dash.publicSite.settings.howManyAvailableUnitsThe")}
            icon={ListOrdered}
          >
            <NumberField
              label={t("pages.dash.publicSite.settings.listingsOnTheHomePage")}
              value={form.listingCount}
              onChange={(listingCount) => setForm({ ...form, listingCount })}
              min={PUBLIC_SITE_LIMITS.listingCountMin}
              max={PUBLIC_SITE_LIMITS.listingCountMax}
              className="max-w-xs"
              help={`Between ${PUBLIC_SITE_LIMITS.listingCountMin} and ${PUBLIC_SITE_LIMITS.listingCountMax}. Also editable on the home page editor.`}
            />
          </EditorSection>

          {/* The same form as Settings -> Maps, mounted here too. Maps are
              not public-site-only config — the provider also drives the
              address search in the property form — so it is reachable from
              both modules. It saves to its own endpoint, which is why it
              carries its own button rather than joining this page's save. */}
          <EditorSection
            title={t("nav.settings.maps")}
            description={t("pages.dash.publicSite.settings.whichProviderRendersTheMaps")}
            icon={Map}
          >
            <MapsSettingsForm />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.layout.preferences.preferencesDrawer.resetToDefaults")}
            description={t("pages.dash.publicSite.settings.clearsWhatIsStoredFor")}
            icon={RotateCcw}
          >
            <div className="space-y-2">
              {RESET_TARGETS.map((target) => (
                <div
                  key={target.section ?? "all"}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-medium">{target.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {target.description}
                    </p>
                  </div>
                  <ResetButton
                    target={target}
                    busy={saving}
                    onConfirm={() => resetSection(target.section)}
                  />
                </div>
              ))}
            </div>
          </EditorSection>
        </>
      )}
    </EditorPage>
  );
}

function ResetButton({
  target,
  busy,
  onConfirm,
}: {
  target: ResetTarget;
  busy: boolean;
  onConfirm: () => Promise<boolean>;
}) {
  const { t } = useLocalizationContext();
  const [open, setOpen] = useState(false);
  const destructive = !target.section;

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={destructive ? "destructive" : "outline"}
          size="sm"
          disabled={busy}
        >
          {busy ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <RotateCcw className="mr-1 h-4 w-4" />
          )}
          {t("settings.display.branding.resetButton")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("pages.dash.publicSite.settings.resetToDefaults", { value: target.title.toLowerCase() })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("pages.dash.publicSite.settings.everyCustomisationYouHaveMade", { description: target.description })}
            {target.section ? t("pages.dash.publicSite.settings.toThisSection") : ""} {t("pages.dash.publicSite.settings.discardTail")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={async (event) => {
              // The dialog closes itself on action; the await below outlives
              // that, so nothing here may touch its state afterwards.
              event.preventDefault();
              await onConfirm();
              setOpen(false);
            }}
          >
            {t("settings.display.branding.resetButton")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
