import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth, primarySession } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { getPublicBranding } from "@/lib/utils/public-branding";
import { SignInClient } from "./sign-in-client";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getServerT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  if (session?.user?.isActive) {
    redirect(safeCallbackUrl((await searchParams).callbackUrl));
  }
  if ((await primarySession())?.user.isActive) redirect("/hq/verify");

  const branding = await getPublicBranding();
  const { t } = await getServerT();

  // Deliberately matches the standalone registration shell: authentication is
  // a focused flow, with no marketing navigation or footer around it.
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
      <SignInClient initialBranding={branding} />
    </div>
  );
}
