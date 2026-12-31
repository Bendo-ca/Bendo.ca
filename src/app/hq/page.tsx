import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { StaffOverview } from "./staff-overview";
import { hasOwnerProof } from "@/lib/platform/hq-mfa-server";
import { primarySession } from "@/lib/auth";
import { getServerT } from "@/lib/i18n/server";
import connectDB from "@/lib/mongodb";
import { platformRole } from "@/lib/platform/hq-access";
import { PLAN_TIERS } from "@/lib/platform/plans";
import { describeOrganizationPlan } from "@/lib/platform/plan-admin";
import Organization from "@/models/Organization";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Bendo HQ",
  robots: { index: false, follow: false },
};

export default async function Headquarters() {
  const session = await primarySession();
  if (!session) redirect("/auth/signin?callbackUrl=/hq");
  const role = platformRole(session.user);
  if (!role) notFound();
  if (!await hasOwnerProof(session)) redirect("/hq/verify");

  const { language } = await getServerT();
  const fr = language === "fr";
  if (role !== "platform_owner") return <StaffOverview role={role} fr={fr} />;
  const t = (en: string, french: string) => (fr ? french : en);
  const format = new Intl.NumberFormat(fr ? "fr-CA" : "en-CA");
  const dates = new Intl.DateTimeFormat(fr ? "fr-CA" : "en-CA", {
    dateStyle: "medium",
    timeZone: "America/Toronto",
  });
  await connectDB();
  const [groups, recent] = await Promise.all([
    Organization.aggregate<{
      _id: { status: string; plan: string };
      count: number;
    }>([
      {
        $group: {
          _id: { status: "$status", plan: { $ifNull: ["$plan", "essential"] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Organization.find()
      .select("name status plan createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(8)
      .lean(),
  ]);
  const count = (status?: string, plan?: string) =>
    groups.reduce(
      (sum, g) =>
        (!status || g._id.status === status) && (!plan || g._id.plan === plan)
          ? sum + g.count
          : sum,
      0,
    );
  const active = count("active");
  const labels = {
    essential: t("Essential", "Essentiel"),
    professional: t("Professional", "Professionnel"),
    enterprise: t("Enterprise", "Entreprise"),
  };
  const meters = ["bg-blue-600", "bg-teal-500", "bg-indigo-900"];
  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-10">
          <span className="text-2xl font-bold tracking-tight text-blue-600">
            Bendo <span className="text-slate-950">HQ</span>
          </span>
          <Link
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
            href="/dashboard/admin"
          >
            Administration <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-10">
        <p className="flex items-center gap-2 text-sm font-semibold text-blue-700">
          <ShieldCheck size={17} />
          {t("Platform owners", "Propriétaires de la plateforme")}
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">
          {t("Platform overview", "Vue d’ensemble de la plateforme")}
        </h1>
        <div className="my-8 grid gap-5 md:grid-cols-2">
          <section className="rounded-3xl bg-blue-700 p-7 text-white">
            <h2 className="font-medium">
              {t("Organizations", "Organisations")}
            </h2>
            <p className="my-5 text-6xl font-semibold tracking-tight">
              {format.format(count())}
            </p>
            <div className="flex gap-8 border-t border-white/30 pt-4">
              <span>
                {format.format(active)} {t("active", "actives")}
              </span>
              <span>
                {format.format(count("suspended"))}{" "}
                {t("suspended", "suspendues")}
              </span>
            </div>
          </section>
          <section className="rounded-3xl border border-slate-200 bg-white p-7">
            <h2 className="mb-4 font-semibold">
              {t(
                "Active organizations by plan",
                "Organisations actives par forfait",
              )}
            </h2>
            {PLAN_TIERS.map((tier, i) => {
              const n = count("active", tier);
              return (
                <div key={tier} className="mt-3 text-sm">
                  <div className="flex justify-between">
                    <span>{labels[tier]}</span>
                    <strong>{format.format(n)}</strong>
                  </div>
                  <div
                    aria-hidden
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"
                  >
                    <div
                      className={meters[i] + " h-full rounded-full"}
                      style={{ width: (active ? (100 * n) / active : 0) + "%" }}
                    />
                  </div>
                </div>
              );
            })}
          </section>
        </div>
        <section className="rounded-3xl border border-slate-200 bg-white px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
            <h2 className="text-xl font-semibold">
              {t("Newest organizations", "Organisations récentes")}
            </h2>
            <Link
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline"
              href="/dashboard/admin/organizations"
            >
              {t("Manage plans", "Gérer les forfaits")}{" "}
              <ArrowUpRight size={16} />
            </Link>
          </div>
          {!recent.length && (
            <p className="py-6 text-slate-600">
              {t(
                "No organizations yet.",
                "Aucune organisation pour le moment.",
              )}
            </p>
          )}
          {recent.map((org) => (
            <div
              key={String(org._id)}
              className="grid grid-cols-2 items-center gap-2 border-t border-slate-100 py-4 text-sm sm:grid-cols-[2fr_1fr_1fr_1fr]"
            >
              <span className="break-words font-semibold">{org.name}</span>
              <span>{labels[describeOrganizationPlan(org).plan]}</span>
              <span>
                {org.status === "active"
                  ? t("Active", "Active")
                  : t("Suspended", "Suspendue")}
              </span>
              <span className="text-slate-500 sm:text-right">
                {org.createdAt ? dates.format(org.createdAt) : "—"}
              </span>
            </div>
          ))}
        </section>
        <p className="mt-4 text-sm text-slate-600">
          {t(
            "Plans reflect assigned access. Billing and revenue are not tracked here.",
            "Les forfaits indiquent les accès attribués. La facturation et les revenus sont exclus.",
          )}
        </p>
      </div>
    </main>
  );
}
