"use client";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
import { useSettings } from "@/components/providers/SettingsProvider";
import {
  LANGUAGES,
  LANGUAGE_LABELS,
  parseLanguage,
  type AppLanguage,
} from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

/**
 * Sélecteur FR / EN.
 *
 * Enregistre le choix dans les préférences locales ; le fournisseur de langue en fait un cookie
 * (`bendo-lang`), puis rafraîchit la page pour que les composants serveur se redessinent dans la
 * nouvelle langue. Visible partout : en-tête du site public, pages de connexion, tableau de bord.
 *
 * - `marketing` : pastille arrondie assortie au bouton de thème du site public.
 * - `app` : petit groupe de boutons pour la barre du tableau de bord.
 */
export function LanguageSwitcher({
  variant = "marketing",
  className,
}: {
  variant?: "marketing" | "app";
  className?: string;
}) {
  const { language: current } = useLocalizationContext();
  const { updateSettings } = useSettings();
  const active = parseLanguage(current) ?? "fr";

  const choose = (language: AppLanguage) => {
    if (language === active) return;
    updateSettings({ language });
  };

  const marketing = variant === "marketing";

  return (
    <div
      role="group"
      aria-label={active === "fr" ? "Langue" : "Language"}
      className={cn(
        "inline-flex shrink-0 items-center overflow-hidden rounded-full border p-0.5 text-[13px] font-semibold",
        marketing
          ? "h-9 border-mk-line-strong bg-mk-surface text-mk-body"
          : "h-8 border-border bg-background text-muted-foreground",
        className,
      )}
    >
      {LANGUAGES.map((language) => {
        const selected = language === active;
        const label = LANGUAGE_LABELS[language];
        return (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={selected}
            aria-label={label.native}
            title={label.native}
            onClick={() => choose(language)}
            className={cn(
              "flex h-full min-w-8 items-center justify-center rounded-full px-2 transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-1",
              marketing
                ? "focus-visible:outline-mk-brand"
                : "focus-visible:outline-ring",
              selected
                ? marketing
                  ? "bg-mk-invert text-mk-invert-fg"
                  : "bg-primary text-primary-foreground"
                : marketing
                  ? "hover:bg-mk-surface-2"
                  : "hover:bg-muted",
            )}
          >
            {label.short}
          </button>
        );
      })}
    </div>
  );
}
