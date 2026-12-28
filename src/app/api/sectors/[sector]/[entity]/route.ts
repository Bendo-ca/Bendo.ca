import { sectorEntityHandler } from "@/lib/sectors/server";

export const dynamic = "force-dynamic";

export const GET = sectorEntityHandler("list");
export const POST = sectorEntityHandler("create");
