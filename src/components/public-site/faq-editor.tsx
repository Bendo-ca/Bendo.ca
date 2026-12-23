"use client";

/**
 * Bendo - Public site FAQ editor
 *
 * The FAQ band lives on the home page, so the draft this editor holds is the
 * whole `home` section even though it only ever writes `home.faq`. The save
 * posts `home.faq` alone: the hero / how-it-works copy the draft carries is a
 * load-time snapshot, and posting it back would replay it over a newer save
 * made from the home editor in another tab (arrays replace wholesale).
 *
 * Two things the public renderer does that this screen has to make visible:
 *   - The filter chips are DERIVED from the categories. There is no second
 *     list to keep in sync, which is why adding a category is all it takes to
 *     get a chip, and why deleting the last one hides the whole section.
 *   - A category's id is the chip's identity AND half of the key the accordion
 *     tracks open state with (`${id}-${index}`). Two categories sharing one id
 *     filter and expand as a single group. The resolver does de-duplicate on
 *     the way in, but silently, by appending -2 — so the clash is surfaced
 *     here with the same fix offered as a button, rather than being something
 *     the admin discovers from a field that changed itself after a save.
 */

import { useMemo } from "react";
import { CircleHelp, ExternalLink, ListTree, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  PUBLIC_SITE_LIMITS,
  type FaqCategoryContent,
  type FaqItemContent,
  type PublicSiteConfig,
} from "@/lib/public-site/content";
import {
  EditorPage,
  EditorSection,
  RepeaterField,
  TextAreaField,
  TextField,
} from "@/components/public-site/editor-shell";
import { usePublicSiteDraft } from "@/components/public-site/use-public-site-config";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
type FaqContent = PublicSiteConfig["home"]["faq"];

/**
 * The resolver's slug rule, repeated because it is private to content.ts.
 * The editor has to show the id the site will actually use: an admin who types
 * "Maintenance & Pets" and is shown that back verbatim would never guess the
 * chips and the accordion key off "maintenance-pets".
 */
function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "category"
  );
}

/**
 * The id each row will end up with, in order. A blank id follows the label —
 * the same fallback resolvePublicSiteConfig() applies — and a row with no
 * label at all resolves to null because the resolver drops it before it ever
 * gets an id.
 */
function effectiveIds(categories: FaqCategoryContent[]): (string | null)[] {
  return categories.map((category) =>
    category.label.trim()
      ? slugify(category.id.trim() || category.label)
      : null,
  );
}

/**
 * The first free variant of `base`, ignoring the row asking for it. Same -2,
 * -3 suffixing the resolver would apply on the server — done here so the
 * rename is a choice the admin made and can see, rather than something they
 * discover after a save.
 */
function nextFreeId(
  base: string,
  ids: (string | null)[],
  selfIndex: number,
): string {
  const taken = new Set(
    ids.filter((id, index): id is string => !!id && index !== selfIndex),
  );
  let candidate = base;
  let suffix = 2;
  while (taken.has(candidate)) candidate = `${base}-${suffix++}`;
  return candidate;
}

export function FaqEditor() {
  const { t } = useLocalizationContext();
  const { draft, setSection, dirty, loading, saving, error, save, discard } =
    usePublicSiteDraft(["home"], (current) => ({
      home: { faq: current.home.faq },
    }));

  const faq = draft?.home.faq ?? null;

  // Merges into `home.faq` rather than replacing `home`, so the sibling hero /
  // listings / features copy the draft is carrying survives untouched.
  const setFaq = (patch: Partial<FaqContent>) =>
    setSection("home", (home) => ({ ...home, faq: { ...home.faq, ...patch } }));

  const categories = useMemo(() => faq?.categories ?? [], [faq]);
  const ids = useMemo(() => effectiveIds(categories), [categories]);

  const duplicateIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of ids) {
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([id]) => id),
    );
  }, [ids]);

  return (
    <EditorPage
      title="FAQ"
      description={t("pages.comp.publicSite.faqEditor.theQuestionsBandNearThe")}
      loading={loading || !faq}
      saving={saving}
      dirty={dirty}
      error={error}
      onSave={() => void save()}
      onDiscard={discard}
      headerActions={
        <Button variant="outline" size="sm" asChild>
          <a href="/#faq" target="_blank" rel="noreferrer">
            {t("pages.comp.publicSite.faqEditor.viewFaq")}
            <ExternalLink className="ml-1.5 h-4 w-4" />
          </a>
        </Button>
      }
    >
      {faq && (
        <>
          <EditorSection
            title={t("pages.comp.publicSite.faqEditor.sectionHeader")}
            description={t("pages.comp.publicSite.faqEditor.theCentredHeadingAndThe")}
            icon={CircleHelp}
          >
            <TextField
              label={t("pages.comp.publicSite.faqEditor.heading")}
              value={faq.heading}
              onChange={(heading) => setFaq({ heading })}
              help={t("pages.comp.publicSite.faqEditor.theLargeHeadingForThe")}
            />
            <TextAreaField
              label={t("pages.comp.publicSite.faqEditor.introLine")}
              value={faq.eyebrow}
              onChange={(eyebrow) => setFaq({ eyebrow })}
              rows={2}
              help={t("pages.comp.publicSite.faqEditor.oneSentenceUnderTheHeading")}
            />
          </EditorSection>

          <EditorSection
            title={t("leases.documents.summary.categories")}
            description={t("pages.comp.publicSite.faqEditor.eachCategoryBecomesAFilter")}
            icon={ListTree}
          >
            <RepeaterField<FaqCategoryContent>
              items={categories}
              onChange={(next) => setFaq({ categories: next })}
              createItem={() => ({ id: "", label: "", items: [] })}
              max={PUBLIC_SITE_LIMITS.faqCategories}
              singular={t("expenses.table.category")}
              addLabel={t("pages.comp.publicSite.faqEditor.addCategory")}
              emptyMessage={t("pages.comp.publicSite.faqEditor.noCategoriesYetTheFaq")}
              description={t("pages.comp.publicSite.faqEditor.aCategoryWithNoLabel")}
              itemTitle={(category, index) =>
                category.label || `Category ${index + 1}`
              }
              renderItem={({ item, index, replace, disabled }) => {
                const id = ids[index] ?? "";
                const duplicate = !!id && duplicateIds.has(id);
                return (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField
                        label={t("pages.comp.publicSite.faqEditor.label")}
                        value={item.label}
                        onChange={(label) => replace({ ...item, label })}
                        help={t("pages.comp.publicSite.faqEditor.shownOnTheFilterChip")}
                      />
                      <TextField
                        label={t("pages.comp.publicSite.faqEditor.id")}
                        value={item.id}
                        onChange={(next) => replace({ ...item, id: next })}
                        placeholder={item.label ? slugify(item.label) : "leasing"}
                        help={
                          <>
                            {t("pages.comp.publicSite.faqEditor.lowerCaseSlugTheChip")}
                            {id && (
                              <>
                                {" "}
                                {t("pages.comp.publicSite.faqEditor.savedAs")}
                                <code className="rounded bg-muted px-1 py-0.5">
                                  {id}
                                </code>
                                .
                              </>
                            )}
                          </>
                        }
                      />
                    </div>

                    {duplicate && (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center gap-2 text-xs text-destructive"
                      >
                        <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          {t("pages.comp.publicSite.faqEditor.anotherCategoryAlreadyUsesThis")}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={disabled}
                          onClick={() =>
                            replace({
                              ...item,
                              id: nextFreeId(id, ids, index),
                            })
                          }
                        >
                          {t("pages.comp.publicSite.faqEditor.makeUnique")}
                        </Button>
                      </div>
                    )}

                    {!item.label.trim() && (
                      <p className="text-xs text-amber-600 dark:text-amber-500">
                        {t("pages.comp.publicSite.faqEditor.aCategoryWithNoLabel2")}
                      </p>
                    )}

                    {/* Nested through `replace` rather than `update`: the row
                        carries its own array, and a shallow merge of a partial
                        row is exactly the case update() cannot express. */}
                    <RepeaterField<FaqItemContent>
                      label={t("pages.comp.publicSite.faqEditor.questions")}
                      description={t("pages.comp.publicSite.faqEditor.shownInOrderUnderThis")}
                      items={item.items}
                      onChange={(items) => replace({ ...item, items })}
                      createItem={() => ({ q: "", a: "" })}
                      max={PUBLIC_SITE_LIMITS.faqItemsPerCategory}
                      singular={t("pages.comp.publicSite.faqEditor.question")}
                      addLabel={t("pages.comp.publicSite.faqEditor.addQuestion")}
                      emptyMessage={t("pages.comp.publicSite.faqEditor.noQuestionsInThisCategory")}
                      itemTitle={(entry, entryIndex) =>
                        entry.q || `Question ${entryIndex + 1}`
                      }
                      renderItem={({ item: entry, update }) => (
                        <div className="space-y-3">
                          <TextField
                            label={t("pages.comp.publicSite.faqEditor.question")}
                            value={entry.q}
                            onChange={(q) => update({ q })}
                            help={t("pages.comp.publicSite.faqEditor.theRowAVisitorTaps")}
                          />
                          <TextAreaField
                            label={t("pages.comp.publicSite.faqEditor.answer")}
                            value={entry.a}
                            onChange={(a) => update({ a })}
                            rows={4}
                            help={t("pages.comp.publicSite.faqEditor.plainTextTheAnswerRenders")}
                          />
                        </div>
                      )}
                    />
                  </div>
                );
              }}
            />
          </EditorSection>
        </>
      )}
    </EditorPage>
  );
}
