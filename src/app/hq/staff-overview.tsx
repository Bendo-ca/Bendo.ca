import "server-only";
import Organization from "@/models/Organization";
import connectDB from "@/lib/mongodb";
import type { StaffRole } from "@/lib/platform/hq-access";
import { caseLabels, caseStore } from "@/lib/platform/staff-cases";
import { ExitSession } from "./verify/exit-session";

// Staff are never issued a legacy administrator session. Project only the
// operational data required for the assigned duty.
export async function StaffOverview({
  role,
  fr,
}: {
  role: StaffRole;
  fr: boolean;
}) {
  const db = await connectDB();
  if (!db) throw new Error("HQ unavailable");
  const t = (en: string, french: string) => (fr ? french : en);
  const connected = db.connection.readyState === 1;
  async function report() {
    switch (role) {
      case "platform_admin":
        return [
          t("Organizations by status", "Organisations par statut"),
          await Organization.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ]),
        ] as const;
      case "finance_admin":
        return [
          t(
            "Active organizations by plan",
            "Organisations actives par forfait",
          ),
          await Organization.aggregate([
            { $match: { status: "active" } },
            {
              $group: {
                _id: { $ifNull: ["$plan", "essential"] },
                count: { $sum: 1 },
              },
            },
          ]),
        ] as const;
      case "support_admin":
        return [
          t(
            "Recently updated organizations",
            "Organisations récemment modifiées",
          ),
          (
            await Organization.find()
              .select("name status")
              .sort({ updatedAt: -1 })
              .limit(20)
              .lean()
          ).map((o) => ({ _id: o.name, count: o.status })),
        ] as const;
      case "engineering_admin":
        return [
          t("Service health", "État du service"),
          [
            {
              _id: "MongoDB",
              count: connected
                ? t("Connected", "Connecté")
                : t("Unavailable", "Indisponible"),
            },
          ],
        ] as const;
    }
  }
  const store = await caseStore();
  const [[title, rows], open, recent] = await Promise.all([
    report(),
    store
      .find({ role, resolvedAt: { $exists: false } })
      .sort({ openedAt: 1 })
      .limit(50)
      .toArray(),
    store
      .find({ role, resolvedAt: { $exists: true } })
      .sort({ resolvedAt: -1 })
      .limit(5)
      .toArray(),
  ]);
  function caseForm(id?: string) {
    const label = id ? t("Resolution", "R?solution") : t("Subject", "Objet");
    return (
      <form
        method="post"
        action="/api/hq/cases"
        className="flex flex-wrap gap-2 py-3"
      >
        <input type="hidden" name="role" value={role} />
        <input type="hidden" name="action" value={id ? "resolve" : "open"} />
        {id && <input type="hidden" name="id" value={id} />}
        <input
          name="note"
          required
          maxLength={200}
          pattern=".*[^ ].*"
          aria-label={label}
          placeholder={label}
          className="min-w-0 flex-1 rounded-lg border px-3 py-2"
        />
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white">
          {id ? t("Resolve", "R?soudre") : t("Open case", "Ouvrir un dossier")}
        </button>
      </form>
    );
  }
  return (
    <main className="mx-auto max-w-3xl p-8">
      <p className="text-blue-700">Bendo HQ · {role.replaceAll("_", " ")}</p>
      <h1 className="my-6 text-3xl font-semibold">{title}</h1>
      <dl className="mb-6 divide-y">
        {rows.map((row, i) => (
          <div key={i} className="flex justify-between py-3">
            <dt>{row._id}</dt>
            <dd>{row.count}</dd>
          </div>
        ))}
      </dl>
      <section className="my-8">
        <h2 className="text-xl font-semibold">
          {caseLabels[role][fr ? 1 : 0]}
        </h2>
        {caseForm()}
        {open.length === 50 && (
          <p>
            {t(
              "Showing the 50 oldest open cases",
              "Les 50 plus anciens dossiers ouverts",
            )}
          </p>
        )}
        {open.map((item) => (
          <article
            id={"case-" + item._id}
            key={String(item._id)}
            className="border-t py-3"
          >
            <p className="break-words font-medium">{item.subject}</p>
            <time className="text-sm text-slate-500">
              {item.openedAt.toLocaleString(fr ? "fr-CA" : "en-CA", {
                timeZone: "America/Toronto",
              })}
            </time>
            {caseForm(String(item._id))}
          </article>
        ))}
        {recent.length > 0 && (
          <h3 className="mt-5 font-semibold">
            {t("Recently resolved", "Dossiers r?solus r?cemment")}
          </h3>
        )}
        {recent.map((item) => (
          <p key={String(item._id)} className="break-words py-2">
            {item.subject} ? {item.resolution}
          </p>
        ))}
      </section>
      <ExitSession label={t("Sign out", "Déconnexion")} />
    </main>
  );
}
