"use client";

import { ThemeProvider } from "next-themes";
import { SessionProvider } from "@/lib/auth-client";
import { LocalizationProvider } from "@/components/providers/LocalizationProvider";
import { SettingsProvider } from "@/components/providers/SettingsProvider";
import { UserAvatarProvider } from "@/components/providers/UserAvatarProvider";

interface ProvidersProps {
  children: React.ReactNode;
  /** Région de la langue choisie (fr-CA ou en-CA), connue du serveur grâce au cookie `bendo-lang`. */
  initialLocale?: string;
}

export function Providers({ children, initialLocale }: ProvidersProps) {
  return (
    <SessionProvider>
      {/*
        Light is the default for a first-time visitor — the marketing site and
        dashboard are designed light-first, so we don't hand the decision to the
        OS. "system" stays selectable (Preferences drawer / Appearance settings)
        and the public header toggle still switches modes; once anyone picks a
        mode, next-themes remembers it and this default no longer applies.
      */}
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem
        disableTransitionOnChange
      >
        <SettingsProvider>
          <LocalizationProvider initialLocale={initialLocale}>
            <UserAvatarProvider>{children}</UserAvatarProvider>
          </LocalizationProvider>
        </SettingsProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
