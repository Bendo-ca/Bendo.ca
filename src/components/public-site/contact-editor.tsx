"use client";

/**
 * Bendo - Public site: contact page editor
 *
 * Everything on /contact except the map card, which is a static image rather
 * than content. The draft owns only `contact`, so the PUT from this page can
 * never carry — or clobber — a section someone else has open.
 *
 * The two things worth being loud about in the UI, because both are silent
 * failures on the live page rather than errors here: a contact method whose
 * link is blank renders as plain text (that is how the office address works),
 * and the success message's {name} token is a literal string that will show up
 * verbatim if it is misspelt.
 */

import Link from "next/link";
import { ExternalLink, Globe, Mail, Phone, Send } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  isPublicPageEnabled,
  publicSiteIcon,
  PUBLIC_SITE_LIMITS,
  type ContactMethodContent,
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
/** A blank row an admin fills in — deliberately not a copy of the last one. */
function createMethod(): ContactMethodContent {
  return { icon: "Phone", title: "", value: "", href: "", note: "" };
}

export function ContactEditor() {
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
  } = usePublicSiteDraft(["contact"]);

  const contact = draft?.contact;
  const live = config ? isPublicPageEnabled(config, "contact") : true;

  return (
    <EditorPage
      title={t("pages.comp.publicSite.contactEditor.contactPage")}
      description={t("pages.comp.publicSite.contactEditor.theHeroCopyThePhone")}
      loading={loading || !contact}
      saving={saving}
      dirty={dirty}
      error={error}
      onSave={() => void save()}
      onDiscard={discard}
      headerActions={
        <Button type="button" variant="outline" size="sm" asChild>
          <a href="/contact" target="_blank" rel="noreferrer">
            {t("pages.comp.publicSite.contactEditor.viewLivePage")}
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      }
    >
      {contact && (
        <>
          {!live && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm">
              <Badge
                variant="outline"
                className="text-xs text-muted-foreground"
              >
                {t("pages.comp.publicSite.contactEditor.off")}
              </Badge>
              <span className="min-w-0 flex-1 text-muted-foreground">
                {t("pages.comp.publicSite.contactEditor.theContactPageIsCurrently")}
              </span>
              <Link
                href="/dashboard/public-site"
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("pages.comp.publicSite.contactEditor.switches")}
              </Link>
            </div>
          )}

          <EditorSection
            title={t("pages.comp.publicSite.contactEditor.pageHeader")}
            description={t("pages.comp.publicSite.contactEditor.theCentredBlockAtThe")}
            icon={Mail}
          >
            <TextField
              label={t("pages.comp.publicSite.contactEditor.heading")}
              value={contact.heading}
              onChange={(heading) => patchSection("contact", { heading })}
              help={t("pages.comp.publicSite.contactEditor.theBigLineAtThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.contactEditor.intro")}
              value={contact.subtitle}
              onChange={(subtitle) => patchSection("contact", { subtitle })}
              rows={3}
              help={t("pages.comp.publicSite.contactEditor.theParagraphUnderTheHeading")}
            />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.contactEditor.contactMethods")}
            description={t("pages.comp.publicSite.contactEditor.theRowsInTheCard")}
            icon={Phone}
          >
            <RepeaterField<ContactMethodContent>
              items={contact.methods}
              onChange={(methods) => patchSection("contact", { methods })}
              createItem={createMethod}
              max={PUBLIC_SITE_LIMITS.contactMethods}
              singular={t("pages.comp.invoice.PaymentRecordDialog.method")}
              addLabel={t("pages.comp.publicSite.contactEditor.addContactMethod")}
              emptyMessage={t("pages.comp.publicSite.contactEditor.noContactMethodsTheCard")}
              itemTitle={(method, index) =>
                method.title || `Method ${index + 1}`
              }
              renderItem={({ item, update }) => (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <IconField
                      value={item.icon}
                      onChange={(icon) => update({ icon })}
                      help={t("pages.comp.publicSite.contactEditor.sitsInTheCircleAt")}
                    />
                    <TextField
                      label={t("pages.comp.publicSite.contactEditor.label")}
                      value={item.title}
                      onChange={(title) => update({ title })}
                      placeholder={t("pages.comp.publicSite.contactEditor.callOrText")}
                      help={t("pages.comp.publicSite.contactEditor.whatThisWayOfReaching")}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <TextField
                      label={t("reports.export.value")}
                      value={item.value}
                      onChange={(value) => update({ value })}
                      placeholder="(555) 010-2840"
                      help={t("pages.comp.publicSite.contactEditor.theNumberAddressOrEmail")}
                    />
                    <TextField
                      label={t("pages.comp.publicSite.contactEditor.link")}
                      value={item.href}
                      onChange={(href) => update({ href })}
                      placeholder="tel:+15550102840"
                      help={t("pages.comp.publicSite.contactEditor.whereTappingTheValueGoes")}
                    />
                  </div>
                  <TextField
                    label={t("pages.comp.publicSite.contactEditor.note")}
                    value={item.note}
                    onChange={(note) => update({ note })}
                    placeholder={t("pages.comp.publicSite.contactEditor.monFri9am5pm")}
                    help={t("pages.comp.publicSite.contactEditor.theSmallGreyLineUnder")}
                  />
                  <MethodPreview method={item} />
                </div>
              )}
            />
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.contactEditor.enquiryForm")}
            description={t("pages.comp.publicSite.contactEditor.theCardOnTheLeft")}
            icon={Send}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.contactEditor.formHeading")}
                value={contact.form.heading}
                onChange={(heading) =>
                  patchSection("contact", {
                    form: { ...contact.form, heading },
                  })
                }
                help={t("pages.comp.publicSite.contactEditor.optionalTitleAboveTheFirst")}
              />
              <TextField
                label={t("pages.comp.publicSite.contactEditor.submitButton")}
                value={contact.form.submitLabel}
                onChange={(submitLabel) =>
                  patchSection("contact", {
                    form: { ...contact.form, submitLabel },
                  })
                }
                help={t("pages.comp.publicSite.contactEditor.theButtonAtTheFoot")}
              />
            </div>
            <TextAreaField
              label={t("pages.comp.publicSite.contactEditor.formIntro")}
              value={contact.form.subheading}
              onChange={(subheading) =>
                patchSection("contact", {
                  form: { ...contact.form, subheading },
                })
              }
              rows={2}
              help={t("pages.comp.publicSite.contactEditor.optionalLineUnderTheForm")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.contactEditor.afterSending")}
              value={contact.form.successMessage}
              onChange={(successMessage) =>
                patchSection("contact", {
                  form: { ...contact.form, successMessage },
                })
              }
              rows={3}
              help={
                <>
                  {t("pages.comp.publicSite.contactEditor.replacesTheFormOnceA")}
                  <code>{"{name}"}</code> {t("pages.comp.publicSite.contactEditor.nameBecomes")}
                </>
              }
            />
            <div className="space-y-1 rounded-lg border bg-muted/30 px-4 py-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t("leases.documents.actions.preview")}
              </p>
              <p className="text-sm">
                {contact.form.successMessage.replace(/\{name\}/g, "Alex")}
              </p>
            </div>
          </EditorSection>

          <EditorSection
            title={t("pages.comp.publicSite.contactEditor.searchSharing")}
            description={t("pages.comp.publicSite.contactEditor.whatSearchEnginesListFor")}
            icon={Globe}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={t("pages.comp.publicSite.contactEditor.browserTitle")}
                value={contact.seo.title}
                onChange={(title) =>
                  patchSection("contact", { seo: { ...contact.seo, title } })
                }
                help={t("pages.comp.publicSite.contactEditor.theTabTitleAndThe")}
              />
              <TextField
                label={t("pages.comp.publicSite.contactEditor.shareTitle")}
                value={contact.seo.ogTitle}
                onChange={(ogTitle) =>
                  patchSection("contact", { seo: { ...contact.seo, ogTitle } })
                }
                help={t("pages.comp.publicSite.contactEditor.theHeadlineOnTheLink")}
              />
            </div>
            <TextAreaField
              label={t("pages.comp.publicSite.contactEditor.searchDescription")}
              value={contact.seo.description}
              onChange={(description) =>
                patchSection("contact", {
                  seo: { ...contact.seo, description },
                })
              }
              rows={2}
              help={t("pages.comp.publicSite.contactEditor.theGreyParagraphUnderThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.contactEditor.shareDescription")}
              value={contact.seo.ogDescription}
              onChange={(ogDescription) =>
                patchSection("contact", {
                  seo: { ...contact.seo, ogDescription },
                })
              }
              rows={2}
              help={t("pages.comp.publicSite.contactEditor.theSameIdeaOnThe")}
            />
            <ImageField
              label={t("pages.comp.publicSite.contactEditor.shareImage")}
              value={contact.seo.ogImage}
              onChange={(ogImage) =>
                patchSection("contact", { seo: { ...contact.seo, ogImage } })
              }
              placeholder="/landing/hero.jpg"
              help={t("pages.comp.publicSite.contactEditor.thePictureOnTheLink")}
            />
          </EditorSection>
        </>
      )}
    </EditorPage>
  );
}

/**
 * Mirrors the row as the contact card draws it. The link/plain-text split is
 * the whole point: it is invisible in the form above, and an admin who leaves
 * a mailto: off an email address gets a dead-looking row rather than an error.
 */
function MethodPreview({ method }: { method: ContactMethodContent }) {
  const { t } = useLocalizationContext();
  const Icon = publicSiteIcon(method.icon);
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background">
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-sm font-medium">
          {method.title || t("pages.comp.publicSite.contactEditor.untitledRow")}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {method.value || "—"}
          <span className="ml-2 text-xs">
            {method.href ? t("pages.comp.publicSite.contactEditor.linksTo", { href: method.href }) : t("pages.comp.publicSite.contactEditor.plainTextNotALink")}
          </span>
        </p>
        {method.note && (
          <p className="truncate text-xs text-muted-foreground">
            {method.note}
          </p>
        )}
      </div>
    </div>
  );
}
