"use client";

/**
 * Bendo - Public site brand & navigation editor
 *
 * Everything in the chrome that wraps all four public pages: the mark, the
 * header, and the footer. It owns three top-level sections at once because
 * they are one visual system — renaming the brand while the footer still says
 * something else is a state nobody wants to be able to save halfway into.
 *
 * The one link list is worth knowing about while editing: `nav.links` is
 * rendered THREE times by site-chrome — the centred header nav, the phone menu
 * sheet, and the footer's Navigation column. There is no separate footer link
 * list to fall out of step, and emptying it removes the menu button and the
 * footer column along with the header row.
 */

import { useMemo } from "react";
import { ExternalLink, Link2, PanelTop, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  formatCopyright,
  PUBLIC_SITE_LIMITS,
  type LinkContent,
  type PublicSiteConfig,
} from "@/lib/public-site/content";
import {
  EditorPage,
  EditorSection,
  IconField,
  ImageField,
  RepeaterField,
  TextAreaField,
  TextField,
} from "@/components/public-site/editor-shell";
import { usePublicSiteDraft } from "@/components/public-site/use-public-site-config";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type SocialLinkContent = PublicSiteConfig["footer"]["socialLinks"][number];

export function NavigationEditor() {
  const { t } = useLocalizationContext();
  const {
    draft,
    patchSection,
    dirty,
    loading,
    saving,
    error,
    save,
    discard,
  } = usePublicSiteDraft(["brand", "nav", "footer"]);

  // The year the preview renders with. Memoised so a re-render at midnight on
  // 31 December cannot make the preview disagree with itself mid-session; the
  // live footer computes its own year per request either way.
  const year = useMemo(() => new Date().getFullYear(), []);

  const brand = draft?.brand ?? null;
  const nav = draft?.nav ?? null;
  const footer = draft?.footer ?? null;

  return (
    <EditorPage
      title={t("pages.comp.publicSite.navigationEditor.brandNavigation")}
      description={t("pages.comp.publicSite.navigationEditor.theHeaderTheFooterAnd")}
      loading={loading || !brand || !nav || !footer}
      saving={saving}
      dirty={dirty}
      error={error}
      onSave={() => void save()}
      onDiscard={discard}
      headerActions={
        <Button variant="outline" size="sm" asChild>
          <a href="/" target="_blank" rel="noreferrer">
            {t("pages.comp.publicSite.navigationEditor.viewSite")}
            <ExternalLink className="ml-1.5 h-4 w-4" />
          </a>
        </Button>
      }
    >
      {brand && nav && footer && (
        <>
          <EditorSection
            title={t("pages.comp.publicSite.navigationEditor.brand")}
            description={t("pages.comp.publicSite.navigationEditor.theLogoAndNamePair")}
            icon={Sparkles}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.wordmark")}
                value={brand.wordmark}
                onChange={(wordmark) => patchSection("brand", { wordmark })}
                help={t("pages.comp.publicSite.navigationEditor.theNameBesideTheLogo")}
              />
              <ImageField
                label={t("pages.comp.publicSite.navigationEditor.logo")}
                value={brand.logo}
                onChange={(logo) => patchSection("brand", { logo })}
                placeholder="/landing/logo.svg"
                help={t("pages.comp.publicSite.navigationEditor.pathToAFileIn")}
              />
            </div>
            <TextAreaField
              label={t("pages.comp.publicSite.navigationEditor.tagline")}
              value={brand.tagline}
              onChange={(tagline) => patchSection("brand", { tagline })}
              rows={2}
              help={t("pages.comp.publicSite.navigationEditor.aOneLineDescriptionOf")}
            />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.navigationEditor.header")}
            description={t("pages.comp.publicSite.navigationEditor.theBarPinnedToThe")}
            icon={PanelTop}
          >
            <RepeaterField<LinkContent>
              label={t("pages.comp.publicSite.navigationEditor.navigationLinks")}
              description={t("pages.comp.publicSite.navigationEditor.oneListThreePlacesThe")}
              items={nav.links}
              onChange={(links) => patchSection("nav", { links })}
              createItem={() => ({ label: "", href: "" })}
              max={PUBLIC_SITE_LIMITS.navLinks}
              singular={t("pages.comp.publicSite.contactEditor.link")}
              addLabel={t("pages.comp.publicSite.navigationEditor.addLink")}
              emptyMessage={t("pages.comp.publicSite.navigationEditor.noNavigationLinksTheHeader")}
              itemTitle={(link, index) => link.label || `Link ${index + 1}`}
              renderItem={({ item, update }) => (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label={t("pages.comp.publicSite.navigationEditor.label")}
                    value={item.label}
                    onChange={(label) => update({ label })}
                    help={t("pages.comp.publicSite.navigationEditor.keepItToOneWord")}
                  />
                  <TextField
                    label={t("calendar.eventForm.address")}
                    value={item.href}
                    onChange={(href) => update({ href })}
                    placeholder="/properties"
                    help={t("pages.comp.publicSite.navigationEditor.aPathInsideTheApp")}
                  />
                </div>
              )}
            />

            <Separator />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.signInButton")}
                value={nav.signInLabel}
                onChange={(signInLabel) =>
                  patchSection("nav", { signInLabel })
                }
                help={t("pages.comp.publicSite.navigationEditor.theDarkPillAtThe")}
              />
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.signInButtonPhone")}
                value={nav.signInLabelShort}
                onChange={(signInLabelShort) =>
                  patchSection("nav", { signInLabelShort })
                }
                help={t("pages.comp.publicSite.navigationEditor.theSameButtonBelow640px")}
              />
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.signedInButton")}
                value={nav.dashboardLabel}
                onChange={(dashboardLabel) =>
                  patchSection("nav", { dashboardLabel })
                }
                help={t("pages.comp.publicSite.navigationEditor.whatTheSameButtonSays")}
              />
            </div>
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.navigationEditor.footer")}
            description={t("pages.comp.publicSite.navigationEditor.theBlueBlockThatCloses")}
            icon={Link2}
          >
            <TextAreaField
              label={t("pages.comp.publicSite.navigationEditor.tagline")}
              value={footer.tagline}
              onChange={(tagline) => patchSection("footer", { tagline })}
              rows={3}
              help={t("pages.comp.publicSite.navigationEditor.theParagraphUnderTheLogo")}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.navigationColumnHeading")}
                value={footer.navHeading}
                onChange={(navHeading) => patchSection("footer", { navHeading })}
                help={t("pages.comp.publicSite.navigationEditor.sitsAboveTheHeaderLinks")}
              />
              <TextField
                label={t("pages.comp.publicSite.navigationEditor.legalColumnHeading")}
                value={footer.legalHeading}
                onChange={(legalHeading) =>
                  patchSection("footer", { legalHeading })
                }
                help={t("pages.comp.publicSite.navigationEditor.sitsAboveTheLabelsBelow")}
              />
            </div>

            <RepeaterField<LinkContent>
              label={t("pages.comp.publicSite.navigationEditor.legalLinks")}
              description={t("pages.comp.publicSite.navigationEditor.theLinksBesideTheFooter")}
              items={footer.legalLinks}
              onChange={(legalLinks) => patchSection("footer", { legalLinks })}
              createItem={() => ({ label: "", href: "" })}
              max={PUBLIC_SITE_LIMITS.legalLinks}
              singular={t("pages.comp.publicSite.contactEditor.label")}
              addLabel={t("pages.comp.publicSite.navigationEditor.addLabel")}
              emptyMessage={t("pages.comp.publicSite.navigationEditor.noLegalLabelsTheLegal")}
              itemTitle={(item, index) => item.label || `Link ${index + 1}`}
              renderItem={({ item, update }) => (
                <div className="grid gap-4 sm:grid-cols-2"><TextField label={t("pages.comp.publicSite.navigationEditor.label")} value={item.label} onChange={(label) => update({ label })} /><TextField label={t("calendar.eventForm.address")} value={item.href} onChange={(href) => update({ href })} placeholder="/privacy" /></div>
              )}
            />

            <Separator />

            <TextField
              label={t("pages.comp.publicSite.navigationEditor.copyrightLine")}
              value={footer.copyright}
              onChange={(copyright) => patchSection("footer", { copyright })}
              help={t("pages.comp.publicSite.navigationEditor.bottomLeftOfTheFooter")}
            />
            <div className="rounded-lg border bg-muted/30 px-3 py-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t("leases.documents.actions.preview")}
              </p>
              <p className="text-sm">
                {formatCopyright(footer.copyright, year)}
              </p>
            </div>

            <Separator />

            <RepeaterField<SocialLinkContent>
              label={t("pages.comp.publicSite.navigationEditor.socialIcons")}
              description={t("pages.comp.publicSite.navigationEditor.theIconRowAtThe")}
              items={footer.socialLinks}
              onChange={(socialLinks) =>
                patchSection("footer", { socialLinks })
              }
              createItem={() => ({ icon: "Instagram", label: "", href: "" })}
              max={PUBLIC_SITE_LIMITS.socialLinks}
              singular={t("pages.comp.publicSite.navigationEditor.socialLink")}
              addLabel={t("pages.comp.publicSite.navigationEditor.addSocialLink")}
              emptyMessage={t("pages.comp.publicSite.navigationEditor.noSocialIconsTheRow")}
              itemTitle={(item, index) =>
                item.label || `Social link ${index + 1}`
              }
              renderItem={({ item, update }) => (
                <div className="grid gap-4 sm:grid-cols-3">
                  <IconField
                    value={item.icon}
                    onChange={(icon) => update({ icon })}
                    help={t("pages.comp.publicSite.navigationEditor.theGlyphItself")}
                  />
                  <TextField
                    label={t("pages.comp.publicSite.navigationEditor.label")}
                    value={item.label}
                    onChange={(label) => update({ label })}
                    help={t("pages.comp.publicSite.navigationEditor.neverShownItIsThe")}
                  />
                  <TextField
                    label={t("calendar.eventForm.address")}
                    value={item.href}
                    onChange={(href) => update({ href })}
                    placeholder="https://instagram.com/…"
                    help={t("pages.comp.publicSite.navigationEditor.leaveItBlankAndThe")}
                  />
                </div>
              )}
            />
          </EditorSection>
        </>
      )}
    </EditorPage>
  );
}
