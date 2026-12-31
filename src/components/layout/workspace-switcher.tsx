"use client";

import { Building2, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLang } from "@/components/sectors/sector-ui";

type Workspace = { organizationId: string; organizationName: string; sector: string };

/**
 * Choix de l'organisation, seulement quand la personne en a plusieurs. On n'y choisit pas un secteur : l'entrée vers les
 * secteurs est dans le menu (« Mes propriétés »).
 */
export function WorkspaceSwitcher() {
  const pathname = usePathname();
  const fr = useLang() === "fr";
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);

  useEffect(() => {
    fetch("/api/workspace", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (Array.isArray(payload?.data?.workspaces)) setWorkspaces(payload.data.workspaces);
        if (payload?.data?.activeWorkspace) setActiveWorkspace(payload.data.activeWorkspace);
      })
      .catch(() => undefined);
  }, []);

  const organizations = useMemo(() => {
    const byId = new Map<string, Workspace[]>();
    for (const workspace of workspaces) byId.set(workspace.organizationId, [...(byId.get(workspace.organizationId) ?? []), workspace]);
    return [...byId.values()];
  }, [workspaces]);

  const select = useCallback(async (choices: Workspace[]) => {
    // On garde le secteur affiché si l'organisation choisie l'a aussi, sinon on ouvre son premier secteur.
    const target = choices.find((choice) => choice.sector === activeWorkspace?.sector) ?? choices[0];
    const response = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "select", organizationId: target.organizationId, sector: target.sector }),
    });
    if (!response.ok) return;
    // Les écrans chargent leurs données dans le navigateur : on recharge la page pour ne rien garder de l'autre organisation.
    if (pathname.startsWith("/dashboard/sectors/")) window.location.assign(`/dashboard/sectors/${target.sector}`);
    else window.location.reload();
  }, [activeWorkspace, pathname]);

  if (!activeWorkspace || organizations.length < 2) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="hidden max-w-64 gap-2 text-left lg:flex" data-organization-switcher>
          <Building2 className="size-4 shrink-0 text-primary" />
          <span className="truncate font-medium">{activeWorkspace.organizationName}</span>
          <ChevronDown className="size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{fr ? "Organisation" : "Organization"}</p>
        {organizations.map((choices) => (
          <button key={choices[0].organizationId} type="button" aria-current={choices[0].organizationId === activeWorkspace.organizationId} onClick={() => void select(choices)} className="flex w-full rounded-sm px-2 py-2 text-left text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {choices[0].organizationName}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
