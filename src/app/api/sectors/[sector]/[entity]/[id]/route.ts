import { sectorEntityHandler } from "@/lib/sectors/server";

export const dynamic = "force-dynamic";

export const GET = sectorEntityHandler("get");
export const PUT = sectorEntityHandler("update");
export const PATCH = sectorEntityHandler("update");
export const DELETE = sectorEntityHandler("delete");
