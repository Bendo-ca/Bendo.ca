import assert from "node:assert/strict";
import test from "node:test";
import { canSelectWorkspace, parseWorkspaceCookie, workspaceCookieValue } from "@/lib/workspaces/selection";

test("a workspace needs both an active organization sector and member access", () => {
  const base = { organizationId: "org-1", activeSectors: ["residential", "commercial"] as const, allowedSectors: ["commercial"] as const };
  assert.equal(canSelectWorkspace(base, "commercial"), true);
  assert.equal(canSelectWorkspace(base, "residential"), false);
});

test("workspace cookie format rejects unsupported and malformed sectors", () => {
  assert.deepEqual(parseWorkspaceCookie(workspaceCookieValue("org-1", "residential")), { organizationId: "org-1", sector: "residential" });
  assert.equal(parseWorkspaceCookie("org-1:invented"), null);
  assert.equal(parseWorkspaceCookie("org-1:residential:extra"), null);
  assert.equal(parseWorkspaceCookie(undefined), null);
});
