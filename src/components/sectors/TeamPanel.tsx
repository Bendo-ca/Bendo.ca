"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ORG_ROLES } from "@/lib/platform/access";
import type { Label, Lang } from "@/lib/sectors/types";
import { pick } from "@/lib/sectors/types";
import { errorText, sectorApi, t, UI, type Row } from "./sector-ui";

const L = (fr: string, en: string): Label => ({ fr, en });
const ROLE_LABEL: Record<(typeof ORG_ROLES)[number], Label> = {
  org_owner: L("Propri?taire de l?organisation", "Organization owner"),
  employee: L("Employ?", "Employee"),
  org_admin: L("Administrateur de l'organisation", "Organization administrator"),
  executive: L("Direction (lecture seule)", "Executive (read-only)"),
  property_manager: L("Gestionnaire immobilier", "Property manager"),
  accountant: L("Comptable", "Accountant"),
  leasing_agent: L("Agent de location", "Leasing agent"),
  maintenance_technician: L("Technicien d'entretien", "Maintenance technician"),
  owner_investor: L("Propriétaire / investisseur", "Owner / investor"),
  viewer: L("Consultation", "Viewer"),
};

export function TeamPanel({ organizationId, lang }: { organizationId: string; lang: Lang }) {
  const [members, setMembers] = useState<Row[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("viewer");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await sectorApi<{ members: Row[] }>("POST", "/api/workspace", { action: "list-members", organizationId });
    if (result.ok) setMembers(result.data?.members ?? []);
    else setMessage(errorText(result, lang));
  }, [organizationId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const result = await sectorApi("POST", "/api/workspace", { action: "add-member", organizationId, email, role });
    if (!result.ok) return setMessage(errorText(result, lang));
    setMessage(null);
    setEmail("");
    await load();
  };

  const remove = async (userId: string) => {
    if (!window.confirm(t(UI.confirmDelete, lang))) return;
    const result = await sectorApi("POST", "/api/workspace", { action: "remove-member", organizationId, userId });
    if (!result.ok) return setMessage(result.error === "self" || result.error === "last_admin" ? (lang === "fr" ? "On ne peut pas retirer son propre accès ni le dernier administrateur." : "You cannot remove your own access or the last administrator.") : errorText(result, lang));
    setMessage(null);
    await load();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {lang === "fr"
          ? "La personne doit déjà avoir un compte Bendo approuvé. Le rôle détermine ce qu'elle peut voir et modifier ; le serveur le revérifie à chaque action."
          : "The person must already have an approved Bendo account. The role decides what they can see and change; the server re-checks it on every action."}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="team-email">{lang === "fr" ? "Courriel" : "Email"}</label>
          <input id="team-email" type="email" className="h-10 w-64 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="team-role">{lang === "fr" ? "Rôle" : "Role"}</label>
          <select id="team-role" className="h-10 rounded-md border border-gray-300 px-3 text-sm dark:border-gray-700 dark:bg-gray-800" value={role} onChange={(event) => setRole(event.target.value)}>
            {ORG_ROLES.filter((item) => !["org_owner", "maintenance_technician", "owner_investor"].includes(item)).map((item) => <option key={item} value={item}>{pick(ROLE_LABEL[item], lang)}</option>)}
          </select>
        </div>
        <Button disabled={!email} onClick={() => void add()}>{t(UI.add, lang)}</Button>
      </div>
      {message ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{message}</p> : null}
      <ul className="divide-y rounded-lg border">
        {members.map((member) => (
          <li key={member.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <span><span className="font-medium">{member.name || member.email}</span> <span className="text-muted-foreground">{member.email} — {pick(ROLE_LABEL[member.role as (typeof ORG_ROLES)[number]] ?? ROLE_LABEL.viewer, lang)}</span></span>
            {member.role !== "org_owner" && <Button size="sm" variant="outline" onClick={() => void remove(member.userId)}>{lang === "fr" ? "Retirer" : "Remove"}</Button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
