"use client";

import { Building2, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Workspace = { organizationId: string; organizationName: string; sector: string };

export function WorkspaceSwitcher() {
  const router = useRouter();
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

  const select = useCallback(async (workspace: Workspace) => {
    const response = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "select", organizationId: workspace.organizationId, sector: workspace.sector }),
    });
    if (!response.ok) return;
    setActiveWorkspace(workspace);
    router.refresh();
  }, [router]);

  if (!activeWorkspace || workspaces.length < 2) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="hidden max-w-64 gap-2 text-left lg:flex">
          <Building2 className="size-4 shrink-0 text-primary" />
          <span className="truncate"><span className="font-medium">{activeWorkspace.organizationName}</span><span className="text-muted-foreground"> · {activeWorkspace.sector.replaceAll("_", " ")}</span></span>
          <ChevronDown className="size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Workspace</p>
        {workspaces.map((workspace) => (
          <button key={`${workspace.organizationId}:${workspace.sector}`} type="button" onClick={() => void select(workspace)} className="flex w-full flex-col rounded-sm px-2 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="font-medium">{workspace.organizationName}</span>
            <span className="capitalize text-xs text-muted-foreground">{workspace.sector.replaceAll("_", " ")}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
