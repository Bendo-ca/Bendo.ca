"use client";

/**
 * Bendo - Public site home page editor
 *
 * Every band of src/app/page.tsx that carries copy, in the order a visitor
 * scrolls past them: hero, featured listings, feature cards, how it works. The
 * form follows the page rather than the storage shape so "the third card from
 * the left" is the third row in the repeater, with no translation step for
 * whoever is editing.
 *
 * The FAQ is the one band that is NOT here even though it is stored under
 * `home`: four categories of twelve question/answer pairs is a screen of its
 * own, and folding it in would bury the hero under it. This form never touches
 * `home.faq` — the draft carries it through and /dashboard/public-site/faq
 * owns it.
 *
 * Metadata sits at the bottom for the same reason: it is the only section here
 * that does not change anything a visitor can see on the page.
 */

import Link from "next/link";
import {
  BadgeCheck,
  ExternalLink,
  LayoutGrid,
  Route,
  Search,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  PUBLIC_SITE_LIMITS,
  type IconCardContent,
  type PublicSiteConfig,
  type SeoContent,
  type StepContent,
} from "@/lib/public-site/content";
import {
  EditorPage,
  EditorSection,
  IconField,
  ImageField,
  NumberField,
  RepeaterField,
  TextAreaField,
  TextField,
} from "@/components/public-site/editor-shell";
import { usePublicSiteDraft } from "@/components/public-site/use-public-site-config";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type HomeContent = PublicSiteConfig["home"];

export function PublicSiteHomeEditor() {
  const { t } = useLocalizationContext();
  // The draft carries the whole `home` section — the FAQ band lives on this
  // page too and the editors need it for context — but the save posts only the
  // sub-sections THIS screen writes. The FAQ editor owns `home.faq` on its own
  // screen, and posting it from here would replay whatever copy this page
  // happened to load over a newer save made in another tab.
  const { draft, setSection, dirty, loading, saving, error, save, discard } =
    usePublicSiteDraft(["home"], (current) => ({
      home: {
        seo: current.home.seo,
        hero: current.home.hero,
        listings: current.home.listings,
        features: current.home.features,
        integrations: current.home.integrations,
        howItWorks: current.home.howItWorks,
      },
    }));

  const home = draft?.home ?? null;

  // Every writer goes through setSection's updater form rather than reading
  // `home` from this closure: the updater sees the draft React is about to
  // commit, so two fields edited in the same tick (a repeater row that touches
  // its list and its parent) cannot overwrite each other.
  const updateSeo = (patch: Partial<SeoContent>) =>
    setSection("home", (current) => ({
      ...current,
      seo: { ...current.seo, ...patch },
    }));

  const updateHero = (patch: Partial<HomeContent["hero"]>) =>
    setSection("home", (current) => ({
      ...current,
      hero: { ...current.hero, ...patch },
    }));

  const updateListings = (patch: Partial<HomeContent["listings"]>) =>
    setSection("home", (current) => ({
      ...current,
      listings: { ...current.listings, ...patch },
    }));

  const setFeatures = (items: IconCardContent[]) =>
    setSection("home", (current) => ({ ...current, features: { items } }));

  const updateHowItWorks = (patch: Partial<HomeContent["howItWorks"]>) =>
    setSection("home", (current) => ({
      ...current,
      howItWorks: { ...current.howItWorks, ...patch },
    }));

  return (
    <EditorPage
      title={t("pages.comp.publicSite.homeEditor.homePage")}
      description={
        <>
          {t("pages.comp.publicSite.homeEditor.descriptionPre")}{" "}
          <Link
            href="/dashboard/public-site/faq"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("pages.comp.publicSite.homeEditor.editFaq")}
          </Link>
          {t("pages.comp.publicSite.homeEditor.descriptionPost")}
        </>
      }
      loading={loading || !home}
      saving={saving}
      dirty={dirty}
      error={error}
      onSave={() => {
        void save();
      }}
      onDiscard={discard}
      headerActions={
        <Button asChild variant="outline" size="sm">
          <a href="/" target="_blank" rel="noreferrer">
            {t("pages.comp.publicSite.homeEditor.viewPage")}
            <ExternalLink className="ml-1.5 h-4 w-4" />
          </a>
        </Button>
      }
    >
      {home && (
        <>
          <EditorSection
            title={t("pages.comp.publicSite.homeEditor.hero")}
            description={t("pages.comp.publicSite.homeEditor.theFullWidthPhotoAt")}
            icon={Sparkles}
          >
            <TextField
              label={t("pages.comp.publicSite.homeEditor.headline")}
              value={home.hero.title}
              onChange={(title) => updateHero({ title })}
              maxLength={120}
              help={t("pages.comp.publicSite.homeEditor.theLargestLineOnThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.homeEditor.subHeading")}
              value={home.hero.subtitle}
              onChange={(subtitle) => updateHero({ subtitle })}
              rows={2}
              help={t("pages.comp.publicSite.homeEditor.theSentenceUnderTheHeadline")}
            />
            <ImageField
              label={t("pages.comp.publicSite.homeEditor.backgroundPhoto")}
              value={home.hero.image}
              onChange={(image) => updateHero({ image })}
              placeholder="/landing/hero.jpg"
              help={t("pages.comp.publicSite.homeEditor.fillsTheRoundedFrameBehind")}
            />

            {/* Captions only. The places, price bands and bedroom counts the
                three controls offer are read from the portfolio itself, so
                nothing here can point a visitor at inventory that isn't
                there. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.homeEditor.locationPickerLabel")}
                value={home.hero.locationLabel}
                onChange={(locationLabel) => updateHero({ locationLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.captionAboveThePlaceBox")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.locationPlaceholder")}
                value={home.hero.locationPlaceholder}
                onChange={(locationPlaceholder) =>
                  updateHero({ locationPlaceholder })
                }
                maxLength={60}
                help={t("pages.comp.publicSite.homeEditor.theGreyHintInsideThe")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.pricePickerLabel")}
                value={home.hero.priceLabel}
                onChange={(priceLabel) => updateHero({ priceLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.captionAboveTheBudgetPicker")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.pricePickerNoLimit")}
                value={home.hero.anyPriceLabel}
                onChange={(anyPriceLabel) => updateHero({ anyPriceLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.theFirstOptionInThe")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.bedroomPickerLabel")}
                value={home.hero.bedsLabel}
                onChange={(bedsLabel) => updateHero({ bedsLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.captionAboveTheBedroomPicker")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.bedroomPickerNoLimit")}
                value={home.hero.anyBedsLabel}
                onChange={(anyBedsLabel) => updateHero({ anyBedsLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.theFirstOptionInThe2")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.searchButton")}
                value={home.hero.searchLabel}
                onChange={(searchLabel) => updateHero({ searchLabel })}
                maxLength={40}
                help={t("pages.comp.publicSite.homeEditor.theDarkPillAtThe")}
              />
            </div>
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.homeEditor.featuredListings")}
            description={t("pages.comp.publicSite.homeEditor.theGridOfPropertyCards")}
            icon={LayoutGrid}
          >
            <TextField
              label={t("pages.comp.publicSite.homeEditor.heading")}
              value={home.listings.heading}
              onChange={(heading) => updateListings({ heading })}
              maxLength={120}
              help={t("pages.comp.publicSite.homeEditor.sitsAboveTheGridOf")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                label={t("pages.comp.publicSite.homeEditor.howManyCards")}
                value={home.listings.count}
                onChange={(count) => updateListings({ count })}
                min={PUBLIC_SITE_LIMITS.listingCountMin}
                max={PUBLIC_SITE_LIMITS.listingCountMax}
                help={t("pages.comp.publicSite.homeEditor.availableUnitsToShowThe", { listingCountMin: PUBLIC_SITE_LIMITS.listingCountMin, listingCountMax: PUBLIC_SITE_LIMITS.listingCountMax })}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.buttonUnderTheGrid")}
                value={home.listings.ctaLabel}
                onChange={(ctaLabel) => updateListings({ ctaLabel })}
                maxLength={60}
                help={t("pages.comp.publicSite.homeEditor.theSingleCallToAction")}
              />
            </div>
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.homeEditor.featureCards")}
            description={t("pages.comp.publicSite.homeEditor.theBluePanelBelowThe")}
            icon={BadgeCheck}
          >
            <RepeaterField<IconCardContent>
              items={home.features.items}
              onChange={setFeatures}
              createItem={() => ({ icon: "Sparkles", title: "", body: "" })}
              max={PUBLIC_SITE_LIMITS.features}
              singular={t("pages.comp.publicSite.homeEditor.card")}
              itemTitle={(item, index) => item.title || `Card ${index + 1}`}
              description={t("pages.comp.publicSite.homeEditor.threeAcrossOnAWide")}
              emptyMessage={t("pages.comp.publicSite.homeEditor.noCardsTheBluePanel")}
              renderItem={({ item, update }) => (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <IconField
                      value={item.icon}
                      onChange={(icon) => update({ icon })}
                      help={t("pages.comp.publicSite.homeEditor.drawnInWhiteAboveThe")}
                    />
                    <TextField
                      label={t("maintenance.filters.options.title")}
                      value={item.title}
                      onChange={(title) => update({ title })}
                      maxLength={80}
                      help={t("pages.comp.publicSite.homeEditor.setLargeTwoOrThree")}
                    />
                  </div>
                  <TextAreaField
                    label={t("pages.comp.publicSite.homeEditor.body")}
                    value={item.body}
                    onChange={(body) => update({ body })}
                    rows={2}
                    help={t("pages.comp.publicSite.homeEditor.theSmallerParagraphUnderThe")}
                  />
                </div>
              )}
            />
          </EditorSection>

          <EditorSection title="Integrations" description="Edit the integrations section." icon={LayoutGrid}>
            <ImageField label="Network image" value={home.integrations.networkImage} onChange={(networkImage) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, networkImage } }))} />
            <TextField label="Eyebrow" value={home.integrations.eyebrow} onChange={(eyebrow) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, eyebrow } }))} />
            <TextField label="Heading" value={home.integrations.heading} onChange={(heading) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, heading } }))} />
            <TextAreaField label="Description" value={home.integrations.description} onChange={(description) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, description } }))} rows={3} />
            <TextField label="Button label" value={home.integrations.buttonLabel} onChange={(buttonLabel) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, buttonLabel } }))} />
            <TextField label="Button path" value={home.integrations.buttonHref} onChange={(buttonHref) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, buttonHref } }))} />
            <TextField label="Availability note" value={home.integrations.note} onChange={(note) => setSection("home", (current) => ({ ...current, integrations: { ...current.integrations, note } }))} />
          </EditorSection>
          <EditorSection
            title={t("home.nav.howItWorks")}
            description={t("pages.comp.publicSite.homeEditor.theNumberedWalkthroughFurtherDown")}
            icon={Route}
          >
            <TextField
              label={t("pages.comp.publicSite.homeEditor.heading")}
              value={home.howItWorks.heading}
              onChange={(heading) => updateHowItWorks({ heading })}
              maxLength={120}
              help={t("pages.comp.publicSite.homeEditor.theSectionTitle")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.homeEditor.lineBesideTheHeading")}
              value={home.howItWorks.eyebrow}
              onChange={(eyebrow) => updateHowItWorks({ eyebrow })}
              rows={2}
              help={t("pages.comp.publicSite.homeEditor.renderedInSmallCapsAfter")}
            />

            <TextAreaField label="Description" value={home.howItWorks.description} onChange={(description) => updateHowItWorks({ description })} rows={3} />
            <TextField label="Button label" value={home.howItWorks.buttonLabel} onChange={(buttonLabel) => updateHowItWorks({ buttonLabel })} />
            <TextField label="Button path" value={home.howItWorks.buttonHref} onChange={(buttonHref) => updateHowItWorks({ buttonHref })} />

            <RepeaterField<StepContent>
              label={t("pages.comp.publicSite.homeEditor.steps")}
              description={t("pages.comp.publicSite.homeEditor.threeAcrossOnAWide2")}
              items={home.howItWorks.steps}
              onChange={(steps) => updateHowItWorks({ steps })}
              createItem={() => ({
                eyebrow: "",
                // Pre-filled with the position because that is what the site
                // renders for a blank one; leaving it empty here would look
                // like the numeral is missing from the page.
                num: String(home.howItWorks.steps.length + 1),
                title: "",
                body: "",
                image: "",
              })}
              max={PUBLIC_SITE_LIMITS.steps}
              singular={t("pages.comp.publicSite.homeEditor.step")}
              itemTitle={(item, index) => item.title || `Step ${index + 1}`}
              emptyMessage={t("pages.comp.publicSite.homeEditor.noStepsOnlyTheHeading")}
              renderItem={({ item, index, update }) => (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      label={t("pages.comp.publicSite.homeEditor.eyebrow")}
                      value={item.eyebrow}
                      onChange={(eyebrow) => update({ eyebrow })}
                      maxLength={60}
                      placeholder={t("pages.comp.publicSite.homeEditor.section0", { value: index + 1 })}
                      help={t("pages.comp.publicSite.homeEditor.theMonospacedLineAboveThe")}
                    />
                    <TextField
                      label={t("pages.comp.publicSite.homeEditor.numeral")}
                      value={item.num}
                      onChange={(num) => update({ num })}
                      maxLength={8}
                      help={t("pages.comp.publicSite.homeEditor.shownBesideTheStepTitle")}
                    />
                  </div>
                  <TextField
                    label={t("maintenance.filters.options.title")}
                    value={item.title}
                    onChange={(title) => update({ title })}
                    maxLength={80}
                    help={t("pages.comp.publicSite.homeEditor.theLargeHeadingUnderThe")}
                  />
                  <TextAreaField
                    label={t("pages.comp.publicSite.homeEditor.body")}
                    value={item.body}
                    onChange={(body) => update({ body })}
                    rows={2}
                    help={t("pages.comp.publicSite.homeEditor.oneOrTwoSentencesExplaining")}
                  />
                  <ImageField
                    label={t("pages.comp.publicSite.homeEditor.photo")}
                    value={item.image}
                    onChange={(image) => update({ image })}
                    placeholder="/landing/step-1.jpg"
                    help={t("pages.comp.publicSite.homeEditor.croppedTallOnAWide")}
                  />
                </div>
              )}
            />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.homeEditor.searchEnginesSharing")}
            description={t("pages.comp.publicSite.homeEditor.nothingHereShowsOnThe")}
            icon={Search}
          >
            <TextField
              label={t("pages.comp.publicSite.homeEditor.browserTitle")}
              value={home.seo.title}
              onChange={(title) => updateSeo({ title })}
              maxLength={120}
              help={t("pages.comp.publicSite.homeEditor.theTabTitleAndThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.homeEditor.searchDescription")}
              value={home.seo.description}
              onChange={(description) => updateSeo({ description })}
              rows={3}
              help={t("pages.comp.publicSite.homeEditor.theGreyParagraphUnderThe")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.homeEditor.shareTitle")}
                value={home.seo.ogTitle}
                onChange={(ogTitle) => updateSeo({ ogTitle })}
                maxLength={120}
                help={t("pages.comp.publicSite.homeEditor.theHeadlineOnThePreview")}
              />
              <TextField
                label={t("pages.comp.publicSite.homeEditor.shareDescription")}
                value={home.seo.ogDescription}
                onChange={(ogDescription) => updateSeo({ ogDescription })}
                maxLength={200}
                help={t("pages.comp.publicSite.homeEditor.theLineUnderItOn")}
              />
            </div>
            <ImageField
              label={t("pages.comp.publicSite.homeEditor.shareImage")}
              value={home.seo.ogImage}
              onChange={(ogImage) => updateSeo({ ogImage })}
              placeholder="/landing/hero.jpg"
              help={t("pages.comp.publicSite.homeEditor.thePictureOnThePreview")}
            />
          </EditorSection>
        </>
      )}
    </EditorPage>
  );
}
