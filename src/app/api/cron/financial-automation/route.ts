import { NextResponse } from "next/server";
import { runDueFinancialAutomation } from "@/lib/finance/financial-automation";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") return NextResponse.json({ success: false, error: "CRON_SECRET is not configured" }, { status: 503 });
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const result = await runDueFinancialAutomation();
    return NextResponse.json({ success: true, data: result, message: result ? "Financial automation completed" : "Financial automation is already current or running" });
  } catch (error) {
    console.error("Financial automation failed:", error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "Financial automation failed" }, { status: 500 });
  }
}
