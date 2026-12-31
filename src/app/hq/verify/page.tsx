import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { auth, primarySession } from "@/lib/auth";
import { getServerT } from "@/lib/i18n/server";
import { safeCallbackUrl } from "@/lib/safe-callback-url";
import { platformRole } from "@/lib/platform/hq-access";
import { ownerSecret } from "@/lib/platform/hq-mfa";
import { ExitSession } from "./exit-session";

export const metadata = {
  title: "Bendo HQ",
  robots: { index: false, follow: false },
};
export default async function Challenge({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const session = await primarySession();
  if (!session?.user.isActive) redirect("/auth/signin?callbackUrl=/hq");
  const params = await searchParams;
  const role = platformRole(session.user);
  const target = role && role !== "platform_owner" ? "/hq" : safeCallbackUrl(params.callbackUrl, "/hq");
  if (await auth()) redirect(target.startsWith("/hq/verify") ? "/hq" : target);
  const { language } = await getServerT();
  const fr = language === "fr";
  const ok =
    platformRole(session.user) &&
    ownerSecret(session.user.id, process.env.BENDO_HQ_TOTP_KEYS);
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5 text-slate-950">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="flex items-center gap-2 font-bold text-blue-700">
          <ShieldCheck size={20} /> Bendo HQ
        </p>
        <h1 className="mt-6 text-2xl font-semibold">
          {ok
            ? fr
              ? "Vérifiez votre identité"
              : "Verify your identity"
            : fr
              ? "Accès indisponible"
              : "Access unavailable"}
        </h1>
        {ok ? (
          <form
            method="post"
            action="/api/hq/verify"
            className="my-5 space-y-4"
          >
            <input type="hidden" name="callbackUrl" value={target} />
            <label className="block" htmlFor="code">
              {fr
                ? "Code de votre application d’authentification"
                : "Code from your authenticator app"}
            </label>
            <input
              id="code"
              name="code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoComplete="one-time-code"
              className="w-full rounded-xl border px-4 py-3 text-center text-2xl tracking-[.4em]"
            />
            {params.error && (
              <p role="alert" className="text-sm text-red-700">
                {params.error === "limited"
                  ? fr
                    ? "Réessayez dans cinq minutes."
                    : "Try again in five minutes."
                  : fr
                    ? "Code invalide ou déjà utilisé."
                    : "Invalid or previously used code."}
              </p>
            )}
            <button className="w-full rounded-full bg-blue-700 p-3 font-semibold text-white">
              {fr ? "Vérifier" : "Verify"}
            </button>
          </form>
        ) : (
          <p className="my-5">
            {fr
              ? "Contactez le responsable de la plateforme."
              : "Contact your platform owner to check enrollment."}
          </p>
        )}
        <ExitSession label={fr ? "Se déconnecter" : "Sign out"} />
      </section>
    </main>
  );
}
