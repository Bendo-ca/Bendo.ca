"use client";

/**
 * Bendo - Public site: properties pages editor
 *
 * Two page keys in one screen, because nobody thinks of /properties and
 * /properties/[id] as separate products: the browse grid and the page a card
 * opens are "the properties pages". They stay clearly separated below — a
 * divider, their own heading, their own live/off badge — since they are gated
 * by different switches, and an admin rewriting the detail headings while that
 * page is off deserves to be told before they publish into the void.
 *
 * The draft owns exactly `properties` and `propertyDetail`, so the PUT carries
 * only those two sections and a colleague editing the FAQ in another tab is
 * never rolled back by a save from here.
 */

import Link from "next/link";
import { Building2, ExternalLink, Globe, Home, SearchX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  formatPublicSiteCount,
  isPublicPageEnabled,
  type SeoContent,
} from "@/lib/public-site/content";
import {
  EditorPage,
  EditorSection,
  ImageField,
  TextAreaField,
  TextField,
} from "@/components/public-site/editor-shell";
import { usePublicSiteDraft } from "@/components/public-site/use-public-site-config";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export function PropertiesEditor() {
  const { t } = useLocalizationContext();
  const {
    config,
    draft,
    patchSection,
    dirty,
    loading,
    saving,
    error,
    save,
    discard,
  } = usePublicSiteDraft(["properties", "propertyDetail"]);

  const properties = draft?.properties;
  const propertyDetail = draft?.propertyDetail;

  return (
    <EditorPage
      title={t("pages.comp.publicSite.propertiesEditor.propertiesPages")}
      description={t("pages.comp.publicSite.propertiesEditor.thePublicBrowsePageAt")}
      loading={loading || !properties || !propertyDetail}
      saving={saving}
      dirty={dirty}
      error={error}
      onSave={() => void save()}
      onDiscard={discard}
      headerActions={
        <Button type="button" variant="outline" size="sm" asChild>
          <a href="/properties" target="_blank" rel="noreferrer">
            {t("pages.comp.publicSite.propertiesEditor.viewLivePage")}
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      }
    >
      {properties && propertyDetail && (
        <>
          <PageStateNote
            message={t("pages.comp.publicSite.propertiesEditor.theBrowsePageIsCurrently")}
            enabled={config ? isPublicPageEnabled(config, "properties") : true}
          />

          <EditorSection
            title={t("pages.comp.publicSite.propertiesEditor.browsePage")}
            description={t("pages.comp.publicSite.propertiesEditor.theHeadingBlockAboveThe")}
            icon={Building2}
          >
            <TextField
              label={t("pages.comp.publicSite.propertiesEditor.heading")}
              value={properties.heading}
              onChange={(heading) => patchSection("properties", { heading })}
              help={t("pages.comp.publicSite.propertiesEditor.thePageTitleTopLeft")}
            />
            <TextField
              label={t("pages.comp.publicSite.propertiesEditor.resultsLine")}
              value={properties.subheading}
              onChange={(subheading) =>
                patchSection("properties", { subheading })
              }
              help={
                <>
                  {t("pages.comp.publicSite.propertiesEditor.theSentenceUnderTheHeading")}{" "} <code>{"{count}"}</code>{" "}
                  {t("pages.comp.publicSite.propertiesEditor.countBecomes")}{" "}
                  <code>{"{home|homes}"}</code>{" "}
                  {t("pages.comp.publicSite.propertiesEditor.pluralPicks")}
                </>
              }
            />
            <SubheadingPreview template={properties.subheading} />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.propertiesEditor.noResults")}
            description={t("pages.comp.publicSite.propertiesEditor.whatAVisitorSeesWhen")}
            icon={SearchX}
          >
            <TextField
              label={t("pages.comp.publicSite.propertiesEditor.emptyStateHeading")}
              value={properties.emptyHeading}
              onChange={(emptyHeading) =>
                patchSection("properties", { emptyHeading })
              }
              help={t("pages.comp.publicSite.propertiesEditor.shownInPlaceOfThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.propertiesEditor.emptyStateMessage")}
              value={properties.emptyBody}
              onChange={(emptyBody) =>
                patchSection("properties", { emptyBody })
              }
              rows={2}
              help={t("pages.comp.publicSite.propertiesEditor.emptyBodyHelp")}
            />
            <p className="rounded-lg border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              {t("pages.comp.publicSite.propertiesEditor.savedNotePre")} <span className="font-medium">{t("pages.comp.publicSite.propertiesEditor.savedHomes")}</span>{" "}
              {t("pages.comp.publicSite.propertiesEditor.savedNotePost")}
            </p>
          </EditorSection>

          <SeoSection
            title={t("pages.comp.publicSite.propertiesEditor.browsePageSearchSharing")}
            description={t("pages.comp.publicSite.propertiesEditor.whatSearchEnginesListAnd")}
            value={properties.seo}
            onChange={(seo) => patchSection("properties", { seo })}
          />

          <Separator />

          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {t("pages.comp.publicSite.propertiesEditor.propertyUnitDetailPages")}
            </h2>
            <p className="max-w-3xl text-sm text-muted-foreground">
              {t("pages.comp.publicSite.propertiesEditor.aSeparatePublicPageAnd")}
            </p>
          </div>

          <PageStateNote
            message={t("pages.comp.publicSite.propertiesEditor.thePropertyAndUnitDetail")}
            enabled={
              config ? isPublicPageEnabled(config, "propertyDetail") : true
            }
          />

          <EditorSection
            title={t("pages.comp.publicSite.propertiesEditor.detailPageCopy")}
            description={t("pages.comp.publicSite.propertiesEditor.sectionTitlesAndTheBooking")}
            icon={Home}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.propertiesEditor.unitsHeading")}
                value={propertyDetail.unitsHeading}
                onChange={(unitsHeading) =>
                  patchSection("propertyDetail", { unitsHeading })
                }
                help={t("pages.comp.publicSite.propertiesEditor.aboveTheListOfUnits")}
              />
              <TextField
                label={t("pages.comp.publicSite.propertiesEditor.nearbyHeading")}
                value={propertyDetail.nearbyHeading}
                onChange={(nearbyHeading) =>
                  patchSection("propertyDetail", { nearbyHeading })
                }
                help={t("pages.comp.publicSite.propertiesEditor.aboveTheStripOfOther")}
              />
            </div>
            <TextField
              label={t("pages.comp.publicSite.propertiesEditor.bookingCardButton")}
              value={propertyDetail.ctaLabel}
              onChange={(ctaLabel) =>
                patchSection("propertyDetail", { ctaLabel })
              }
              className="sm:max-w-sm"
              help={t("pages.comp.publicSite.propertiesEditor.primaryActionHelp")}
            />
            <p className="rounded-lg border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              {t("pages.comp.publicSite.propertiesEditor.fixedButtonsPre")}{" "}
              <span className="font-medium">{t("pages.comp.publicSite.propertiesEditor.askAboutAvailability")}</span>{" "}
              {t("pages.comp.publicSite.propertiesEditor.fixedButtonsMid")}{" "}
              <span className="font-medium">{t("pages.comp.publicSite.propertiesEditor.leaseThisUnit")}</span>.{" "}
              {t("pages.comp.publicSite.propertiesEditor.fixedButtonsPost")}
            </p>
          </EditorSection>

          <SeoSection
            title={t("pages.comp.publicSite.propertiesEditor.detailPagesSearchSharing")}
            description={t("pages.comp.publicSite.propertiesEditor.aFallbackOnlyAProperty")}
            value={propertyDetail.seo}
            onChange={(seo) => patchSection("propertyDetail", { seo })}
          />
        </>
      )}
    </EditorPage>
  );
}

/**
 * Editing copy for a page that is currently switched off is legitimate — you
 * write the page, then turn it on — but silently is how an admin ends up
 * reloading the public site wondering why nothing changed.
 */
function PageStateNote({
  message,
  enabled,
}: {
  message: string;
  enabled: boolean;
}) {
  const { t } = useLocalizationContext();
  if (enabled) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm">
      <Badge variant="outline" className="text-xs text-muted-foreground">
        {t("pages.comp.publicSite.propertiesEditor.off")}
      </Badge>
      <span className="min-w-0 flex-1 text-muted-foreground">
        {t("pages.comp.publicSite.propertiesEditor.nothingYouWriteHereIs", { message })}
      </span>
      <Link
        href="/dashboard/public-site"
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("pages.comp.publicSite.propertiesEditor.switches")}
      </Link>
    </div>
  );
}

/**
 * The tokens are the one thing here that can be typed wrong in a way the
 * editor cannot reject — a stray "{homes}" is a valid string that renders
 * literally on the live page. Showing both branches makes that obvious while
 * the sentence is still being written.
 */
function SubheadingPreview({ template }: { template: string }) {
  const { t } = useLocalizationContext();
  return (
    <div className="space-y-1 rounded-lg border bg-muted/30 px-4 py-3">
      <p className="text-xs font-medium text-muted-foreground">{t("leases.documents.actions.preview")}</p>
      <p className="text-sm">{t("pages.comp.publicSite.propertiesEditor.1Result", { formatPublicSiteCount: formatPublicSiteCount(template, 1) })}</p>
      <p className="text-sm">
        {t("pages.comp.publicSite.propertiesEditor.24Results", { formatPublicSiteCount: formatPublicSiteCount(template, 24) })}
      </p>
    </div>
  );
}

/**
 * Both page keys carry the same five SEO fields, so the block is written once
 * and told which one it is editing. Kept local to this editor rather than
 * shared: the guidance text differs per page, and that is most of the value.
 */
function SeoSection({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: SeoContent;
  onChange: (seo: SeoContent) => void;
}) {
  const { t } = useLocalizationContext();
  return (
    <EditorSection title={title} description={description} icon={Globe}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("pages.comp.publicSite.propertiesEditor.browserTitle")}
          value={value.title}
          onChange={(next) => onChange({ ...value, title: next })}
          help={t("pages.comp.publicSite.propertiesEditor.theTabTitleAndThe")}
        />
        <TextField
          label={t("pages.comp.publicSite.propertiesEditor.shareTitle")}
          value={value.ogTitle}
          onChange={(next) => onChange({ ...value, ogTitle: next })}
          help={t("pages.comp.publicSite.propertiesEditor.theHeadlineOnTheLink")}
        />
      </div>
      <TextAreaField
        label={t("pages.comp.publicSite.propertiesEditor.searchDescription")}
        value={value.description}
        onChange={(next) => onChange({ ...value, description: next })}
        rows={2}
        help={t("pages.comp.publicSite.propertiesEditor.theGreyParagraphUnderThe")}
      />
      <TextAreaField
        label={t("pages.comp.publicSite.propertiesEditor.shareDescription")}
        value={value.ogDescription}
        onChange={(next) => onChange({ ...value, ogDescription: next })}
        rows={2}
        help={t("pages.comp.publicSite.propertiesEditor.theSameIdeaOnThe")}
      />
      <ImageField
        label={t("pages.comp.publicSite.propertiesEditor.shareImage")}
        value={value.ogImage}
        onChange={(next) => onChange({ ...value, ogImage: next })}
        placeholder="/landing/hero.jpg"
        help={t("pages.comp.publicSite.propertiesEditor.thePictureOnTheLink")}
      />
    </EditorSection>
  );
}
