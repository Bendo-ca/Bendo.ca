import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import { auth } from "@/lib/auth";
import { SignUpClient } from "./sign-up-client";
import { marketplaceEnabled } from "@/lib/marketplace/policy";
import { getPublicBranding } from "@/lib/utils/public-branding";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getServerT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function SignUpPage() {
  // Same guard as the sign-in page: a signed-in visitor filing a second
  // tenant application under another email is a support ticket, not a flow.
  const session = await auth();
  if (session?.user?.isActive) {
    redirect("/dashboard");
  }

  const branding = await getPublicBranding();
  const { t } = await getServerT();

  /**
   * Registration is the other half of the front door, so it wears the same
   * chrome as sign-in and on the same condition — see the sign-in page for
   * why: with every public page switched off the header is a wordmark above an
   * empty nav, and the form goes back to carrying itself.
   *
   * No `active`: the application form is not one of the configured nav
   * destinations, so nothing in the bar should read as the current page.
   */
  return (
    <div className="relative min-h-screen">
      <Link
        href="/"
        aria-label={t("auth.common.homeAria")}
        className="absolute left-5 top-5 z-10 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:left-8 sm:top-7"
      >
        <Image
          src="/landing/bendo-header-logo.png"
          alt="Bendo"
          width={154}
          height={49}
          priority
          className="h-9 w-auto object-contain"
        />
      </Link>
      <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-7">
        <LanguageSwitcher variant="app" />
      </div>
      <SignUpClient initialBranding={branding} marketplace={marketplaceEnabled()} />
    </div>
  );
}
