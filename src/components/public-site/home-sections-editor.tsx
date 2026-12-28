"use client";
import { useState } from "react";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { defaultSections } from "@/lib/public-site/home-defaults";
import {
  sectionIds,
  validField,
  type SectionId,
  type HomeSections,
} from "@/lib/public-site/home-sections";
import { comparisonFeatures } from "@/lib/public-site/comparison-features";
import {
  EditorSection,
  ImageField,
  TextAreaField,
  TextField,
} from "./editor-shell";

const names: Record<SectionId, [string, string]> = {
  hero: ["Hero", "Bannière"],
  carousel: ["Dashboard carousel", "Carrousel"],
  industries: ["Industry icons", "Secteurs"],
  propertyTypes: ["Property types", "Types de propriétés"],
  core: ["Bendo Core", "Bendo Core"],
  portfolio: ["Portfolio performance", "Performance du portefeuille"],
  flexRent: ["Flex Rent", "Flex Rent"],
  ai: ["Bendo AI", "Bendo AI"],
  esg: ["Bendo ESG", "Bendo ESG"],
  integrations: ["Integrations", "Intégrations"],
  stakeholders: ["Stakeholders", "Intervenants"],
  security: ["Security and privacy", "Sécurité et confidentialité"],
  onboarding: ["Getting started", "Démarrage"],
  pricing: ["Memberships and pricing", "Abonnements et tarifs"],
  comparison: ["Plan comparison", "Comparatif"],
  services: ["Additional services", "Services complémentaires"],
  calculator: ["Subscription calculator", "Calculateur"],
  about: ["About Bendo", "À propos"],
  faq: ["FAQ", "FAQ"],
  demo: ["Demo request", "Demande de démo"],
};

const humanize = (key: string) =>
  key
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/^(.)/, (c) => c.toUpperCase());

export function sectionError(sections: HomeSections, fr: boolean) {
  for (const id of sectionIds) {
    for (const group of ["shared", "en", "fr"] as const) {
      for (const [key, value] of Object.entries(sections[id][group]) as [
        string,
        string,
      ][]) {
        if (!validField(key, value.trim(), group === "shared"))
          return [
            names[id][fr ? 1 : 0],
            group.toUpperCase(),
            humanize(key),
            fr ? "valeur invalide" : "invalid value",
          ].join(" · ");
      }
    }
  }
  return null;
}

export function HomeSectionsEditor({
  sections,
  onChange,
}: {
  sections: HomeSections;
  onChange: (next: HomeSections) => void;
}) {
  const { language } = useLocalizationContext();
  const fr = language === "fr";
  const [lang, setLang] = useState<"en" | "fr">(fr ? "fr" : "en");
  const [id, select] = useState<SectionId>("propertyTypes");
  const current = sections[id];
  const update = (patch: Partial<typeof current>) =>
    onChange({ ...sections, [id]: { ...current, ...patch } });
  const change = (group: "shared" | "en" | "fr", key: string, value: string) =>
    update({ [group]: { ...current[group], [key]: value } });
  const fields = (group: "shared" | "en" | "fr") =>
    (Object.entries(current[group]) as [string, string][])
      .filter(([key]) => !key.endsWith("Levels"))
      .map(([key, value]) => {
        const defaults: Record<string, string> = defaultSections[id][group];
        const label = humanize(key);
        const props = {
          label,
          value,
          onChange: (next: string) => change(group, key, next),
        };
        const help = key.endsWith("Series")
          ? fr
            ? "Janvier à juin, six entiers positifs séparés par des virgules."
            : "January to June, six positive whole numbers separated by commas."
          : key.endsWith("Staff")
            ? fr
              ? "0 = illimité"
              : "0 = unlimited"
            : key === "defaultRent"
              ? "400–5000 CAD · 100 CAD"
              : key.endsWith("Percent")
                ? "0–100%"
                : key.endsWith("CAD")
                  ? "CAD · 0.00"
                  : key.endsWith("Path")
                    ? fr
                      ? "Chemin interne commençant par /"
                      : "Internal path starting with /"
                    : undefined;
        return (
          <div key={key} className="min-w-0">
            {key.endsWith("Image") ? (
              <ImageField
                {...props}
                help={
                  fr
                    ? "Chemin local, par exemple /landing/photo.webp"
                    : "Local image path, e.g. /landing/photo.webp"
                }
              />
            ) : defaults[key].length > 75 ? (
              <TextAreaField {...props} rows={3} maxLength={2000} />
            ) : (
              <TextField {...props} help={help} maxLength={2000} />
            )}
            {!validField(key, value.trim(), group === "shared") && (
              <p className="mt-1 text-xs text-destructive">
                {fr ? "Vérifiez cette valeur." : "Check this value."}
              </p>
            )}
          </div>
        );
      });
  const shared = fields("shared");
  const translated = fields(lang);
  const prices = sections.pricing.shared;
  const control = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  return (
    <EditorSection
      icon={LayoutGrid}
      title={fr ? "Sections de la page d’accueil" : "Homepage sections"}
      description={
        fr
          ? "Les textes sont propres à chaque langue. Les images, les chiffres et la visibilité sont communs."
          : "Edit each language separately. Images, numbers and visibility apply to both languages."
      }
    >
      <div className="grid gap-5 md:grid-cols-[210px_minmax(0,1fr)]">
        <div className="flex flex-col gap-1 self-start md:sticky md:top-16 md:max-h-[70vh] md:overflow-y-auto">
          <select
            aria-label="Section"
            className={control + " md:hidden"}
            value={id}
            onChange={(e) => select(e.target.value as SectionId)}
          >
            {sectionIds.map((k) => (
              <option key={k} value={k}>
                {names[k][fr ? 1 : 0]}
              </option>
            ))}
          </select>
          {sectionIds.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => select(k)}
              aria-pressed={id === k}
              className="hidden items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground md:flex"
            >
              {names[k][fr ? 1 : 0]}
              {!sections[k].enabled && (
                <small>{fr ? "Masqué" : "Hidden"}</small>
              )}
            </button>
          ))}
        </div>
        <div key={id} className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <h3 className="font-semibold">{names[id][fr ? 1 : 0]}</h3>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={current.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
              {fr ? "Afficher sur le site" : "Show on homepage"}
            </label>
          </div>
          {id === "faq" ? (
            <Link href="/dashboard/public-site/faq" className="underline">
              {fr ? "Modifier les questions" : "Edit questions and answers"}
            </Link>
          ) : id === "hero" || id === "about" || id === "integrations" ? (
            <p className="text-sm">
              {id === "hero"
                ? fr
                  ? "Modifiez le titre et la première image ci-dessus."
                  : "Edit the headline and first image above."
                : fr
                  ? "Utilisez les champs de cette section plus bas."
                  : "Edit this section in the fields below."}
            </p>
          ) : null}
          {["pricing", "comparison", "services", "calculator"].includes(id) && (
            <p className="text-sm text-muted-foreground">
              {fr
                ? "Ces paramètres concernent uniquement la présentation publique. Ils ne modifient ni la facturation ni les autorisations."
                : "These settings change public marketing content only. Billing and access permissions stay unchanged."}
            </p>
          )}
          {shared.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-2">{shared}</div>
          )}
          {translated.length > 0 && (
            <>
              <div className="flex items-center gap-2 border-b pb-3">
                {(["en", "fr"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={lang === l}
                    onClick={() => setLang(l)}
                    className="rounded-md border px-4 py-1.5 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  >
                    {l === "en" ? "English" : "Français"}
                  </button>
                ))}
              </div>
              {id === "comparison" && (
                <div className="overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>{fr ? "Fonction" : "Feature"}</th>
                        {[
                          prices.essentialName,
                          prices.professionalName,
                          prices.enterpriseName,
                        ].map((p, i) => (
                          <th className="px-1 py-2" key={i}>
                            {p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonFeatures.map((k) => {
                        const key = `${k}Levels` as const;
                        const codes = sections.comparison.shared[key];
                        return (
                          <tr key={k}>
                            <th scope="row" className="min-w-32 font-normal">
                              {sections.comparison[lang][k]}
                            </th>
                            {[...codes].map((code, i) => (
                              <td key={i} className="p-1">
                                <select
                                  aria-label={
                                    sections.comparison[lang][k] +
                                    " " +
                                    [
                                      prices.essentialName,
                                      prices.professionalName,
                                      prices.enterpriseName,
                                    ][i]
                                  }
                                  className={control + " min-w-28"}
                                  value={code}
                                  onChange={(e) =>
                                    change(
                                      "shared",
                                      key,
                                      codes.slice(0, i) +
                                        e.target.value +
                                        codes.slice(i + 1),
                                    )
                                  }
                                >
                                  {Object.entries({
                                    y: fr ? "Inclus" : "Included",
                                    n: "—",
                                    b: fr ? "De base" : "Basic",
                                    a: fr ? "Avancé" : "Advanced",
                                    s: "Standard",
                                    p: fr ? "Prioritaire" : "Priority",
                                    e: "Enterprise",
                                  }).map(([v, label]) => (
                                    <option key={v} value={v}>
                                      {label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div key={lang} className="grid gap-4 xl:grid-cols-2">
                {translated}
              </div>
            </>
          )}
          {(translated.length > 0 || shared.length > 0) && (
            <button
              type="button"
              className="text-sm text-muted-foreground underline"
              onClick={() =>
                onChange({
                  ...sections,
                  [id]: structuredClone(defaultSections[id]),
                })
              }
            >
              {fr
                ? "Rétablir cette section dans les deux langues"
                : "Restore section defaults in both languages"}
            </button>
          )}
        </div>
      </div>
    </EditorSection>
  );
}
