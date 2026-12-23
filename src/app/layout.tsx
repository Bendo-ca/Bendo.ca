import "./globals.css";
import { Inter } from "next/font/google";
import Script from "next/script";
import type { Metadata, Viewport } from "next";
import PlausibleProvider from "next-plausible";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";
import { ServiceWorkerProvider } from "@/components/providers/ServiceWorkerProvider";
import { getPublicBranding } from "@/lib/utils/public-branding";
import { getPwaIconUrl } from "@/lib/utils/branding-icons";
import { getServerT } from "@/lib/i18n/server";
import { localeForLanguage } from "@/lib/i18n/config";

const inter = Inter({ subsets: ["latin"] });

function getMetadataBase(): URL {
  const baseUrl =
    process.env.APP_URL ||
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  try {
    return new URL(baseUrl);
  } catch {
    return new URL("http://localhost:3000");
  }
}

// Applies this browser's saved appearance prefs (nav color, compact density,
// high contrast, RTL) to <html> before first paint — same approach next-themes
// uses for dark mode. Reads the key written by SettingsProvider
// (LOCAL_PREFS_KEY, "bendo:appearance"); keep key + shape in sync.
const appearanceBootScript = `(function(){try{var p=JSON.parse(localStorage.getItem("bendo:appearance")||"{}");var d=document.documentElement;if(p.navColor==="apparent")d.setAttribute("data-nav-color","apparent");if(p.compact)d.classList.add("compact");if(p.contrast)d.classList.add("high-contrast");var l=(p.language||"").split("-")[0].toLowerCase();if(p.rtl||["ar","he","fa","ur"].indexOf(l)>-1)d.setAttribute("dir","rtl");}catch(e){}})()`;

// Read branding per request so the document title, app name, and apple-touch
// icon track the configured company instead of a baked-in "Bendo".
export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  const companyName = branding.companyName || "Bendo";
  const { t } = await getServerT();

  return {
    metadataBase: getMetadataBase(),
    applicationName: companyName,
    title: {
      default: companyName,
      template: `%s | ${companyName}`,
    },
    description: t("public.meta.description"),
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: companyName,
    },
    icons: {
      apple: getPwaIconUrl(192, branding.favicon),
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const branding = await getPublicBranding();
  return {
    themeColor: branding.primaryColor || "#2563eb",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Langue choisie par le visiteur (cookie `bendo-lang`), français par défaut : le serveur rend la page
  // directement dans la bonne langue. Voir src/lib/i18n/config.ts.
  const { language } = await getServerT();

  return (
    <html lang={language} suppressHydrationWarning>
      <head>
        <Script
          id="bendo-appearance"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: appearanceBootScript }}
        />
        {/* Mesure d'audience : désactivée par défaut. Aucune donnée de visite n'est envoyée à un tiers
            tant que NEXT_PUBLIC_PLAUSIBLE_DOMAIN n'est pas réglée (et il faut alors l'indiquer dans la
            politique de confidentialité). Valeurs figées à la compilation. */}
        {process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ? (
          <PlausibleProvider
            domain={process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN}
            customDomain={process.env.NEXT_PUBLIC_PLAUSIBLE_HOST || undefined}
          />
        ) : null}
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <Providers initialLocale={localeForLanguage(language)}>
          {children}
          <Toaster />
        </Providers>
        <ServiceWorkerProvider />
      </body>
    </html>
  );
}
