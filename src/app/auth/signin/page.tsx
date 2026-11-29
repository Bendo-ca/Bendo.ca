import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { getPublicBranding } from "@/lib/utils/public-branding";
import { SignInClient } from "./sign-in-client";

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

  const branding = await getPublicBranding();

  // Deliberately matches the standalone registration shell: authentication is
  // a focused flow, with no marketing navigation or footer around it.
  return (
    <div className="relative min-h-screen">
      <Link
        href="/"
        aria-label="Bendo home"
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
      <SignInClient initialBranding={branding} />
    </div>
  );
}
