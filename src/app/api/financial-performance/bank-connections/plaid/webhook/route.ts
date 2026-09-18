import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { BankConnection } from "@/models";
import { SINGLE_COMPANY_KEY } from "@/lib/finance/access";
import { syncPlaidConnection, verifyPlaidWebhook } from "@/lib/finance/plaid";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!(await verifyPlaidWebhook(rawBody, request.headers.get("plaid-verification")))) return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  const payload = JSON.parse(rawBody) as { webhook_type?: string; webhook_code?: string; item_id?: string; error?: { error_message?: string } };
  if (!payload.item_id) return NextResponse.json({ received: true });
  await connectDB();
  const connection = await BankConnection.findOne({ organizationKey: SINGLE_COMPANY_KEY, provider: "plaid", externalConnectionId: payload.item_id });
  if (!connection) return NextResponse.json({ received: true });
  if (payload.webhook_type === "ITEM" && payload.webhook_code === "ERROR") {
    connection.status = "attention";
    connection.lastError = payload.error?.error_message || "The bank connection requires attention";
    await connection.save();
  } else if (payload.webhook_type === "TRANSACTIONS") {
    await syncPlaidConnection(String(connection._id));
  }
  return NextResponse.json({ received: true });
}
