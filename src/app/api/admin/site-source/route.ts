/**
 * Read-only, admin-only source viewer for the public experience.
 *
 * This deliberately exposes a small allow-list of presentation files. It is
 * not a filesystem browser: secrets, API code, configuration, and user data
 * can never be selected through this endpoint.
 */
export const dynamic = "force-dynamic";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  AuthenticatedAccessUser,
  createErrorResponse,
  createSuccessResponse,
  handleApiError,
  withPermissionAndDB,
} from "@/lib/api-utils";
import { UserRole } from "@/types";

const PUBLIC_SOURCE_FILES = {
  home: {
    label: "Homepage composition",
    file: "src/components/marketing/BendoKompassHome.tsx",
  },
  routes: {
    label: "Public homepage route",
    file: "src/app/page.tsx",
  },
  footer: {
    label: "Footer and navigation",
    file: "src/components/landing/site-chrome.tsx",
  },
  companyPages: {
    label: "Company information pages",
    file: "src/components/marketing/CompanyInfoPage.tsx",
  },
} as const;

type SourceKey = keyof typeof PUBLIC_SOURCE_FILES;

export const GET = withPermissionAndDB("audit_logs", {
  roles: [UserRole.ADMIN],
})(
  async (_user: AuthenticatedAccessUser, request: NextRequest) => {
    try {
      const requested = request.nextUrl.searchParams.get("file") ?? "home";
      if (!(requested in PUBLIC_SOURCE_FILES)) {
        return createErrorResponse("Unknown public source file", 400);
      }

      const key = requested as SourceKey;
      const item = PUBLIC_SOURCE_FILES[key];
      const source = await readFile(path.join(process.cwd(), item.file), "utf8");

      return createSuccessResponse({
        files: Object.entries(PUBLIC_SOURCE_FILES).map(([id, value]) => ({
          id,
          label: value.label,
          file: value.file,
        })),
        selected: { id: key, label: item.label, file: item.file, source },
      });
    } catch (error) {
      return handleApiError(error);
    }
  }
);
