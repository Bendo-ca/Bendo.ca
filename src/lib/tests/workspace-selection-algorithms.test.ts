import assert from "node:assert/strict";
import test from "node:test";
import { canSelectWorkspace, parseWorkspaceSelection, serializeWorkspaceSelection } from "@/lib/platform/workspace-selection";

test("workspace selection requires membership and an enabled organization sector", () => {
  const candidate = { organizationId: "org-1", enabledSectors: ["residential", "commercial"] as const, allowedSectors: ["commercial"] as const };
  assert.equal(canSelectWorkspace(candidate, "commercial"), true);
  assert.equal(canSelectWorkspace(candidate, "residential"), false);
});

test("workspace cookie values reject malformed and unsupported sectors", () => {
  assert.deepEqual(parseWorkspaceSelection(serializeWorkspaceSelection("org-1", "residential")), { organizationId: "org-1", sector: "residential" });
  assert.equal(parseWorkspaceSelection("org-1:unsupported"), null);
  assert.equal(parseWorkspaceSelection("org-1:residential:extra"), null);
  assert.equal(parseWorkspaceSelection(undefined), null);
});
