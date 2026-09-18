import { BankConnection, BankTransaction, CashAccount } from "@/models";
import { decryptSensitiveValue, encryptSensitiveValue } from "@/lib/sensitive-data";
import { toMinorUnits } from "@/lib/finance/money";
import { createHash, timingSafeEqual } from "crypto";
import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from "jose";

type PlaidEnvironment = "sandbox" | "development" | "production";
const PLAID_HOSTS: Record<PlaidEnvironment, string> = {
  sandbox: "https://sandbox.plaid.com",
  development: "https://development.plaid.com",
  production: "https://production.plaid.com",
};

class PlaidRequestError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

function plaidConfig() {
  const environment = (process.env.PLAID_ENV || "sandbox") as PlaidEnvironment;
  const clientId = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  if (!PLAID_HOSTS[environment]) throw new Error("PLAID_ENV must be sandbox, development or production");
  if (!clientId || !secret) throw new Error("Plaid is not configured");
  return { host: PLAID_HOSTS[environment], clientId, secret };
}

export function isPlaidConfigured() {
  try { plaidConfig(); return true; } catch { return false; }
}

export function plaidAmountToSignedMinor(amount: number) {
  return Number(toMinorUnits(-amount));
}

export async function plaidRequest<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const config = plaidConfig();
  const response = await fetch(`${config.host}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "PLAID-CLIENT-ID": config.clientId, "PLAID-SECRET": config.secret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json() as T & { error_code?: string; error_message?: string };
  if (!response.ok) throw new PlaidRequestError(data.error_message || `Plaid request failed (${response.status})`, data.error_code);
  return data;
}

export async function createPlaidLinkToken(userId: string) {
  const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  const redirectUri = process.env.PLAID_REDIRECT_URI;
  return plaidRequest<{ link_token: string; expiration: string }>("/link/token/create", {
    client_name: "Bendo",
    country_codes: ["CA"],
    language: "en",
    products: ["transactions"],
    transactions: { days_requested: 730 },
    user: { client_user_id: userId },
    ...(appUrl ? { webhook: `${appUrl.replace(/\/$/, "")}/api/financial-performance/bank-connections/plaid/webhook` } : {}),
    ...(redirectUri ? { redirect_uri: redirectUri } : {}),
  });
}

interface PlaidAccount {
  account_id: string;
  name: string;
  official_name?: string | null;
  mask?: string | null;
  type: string;
  subtype?: string | null;
  balances: { current?: number | null; iso_currency_code?: string | null };
}

export async function connectPlaidItem(publicToken: string) {
  const exchange = await plaidRequest<{ access_token: string; item_id: string }>("/item/public_token/exchange", { public_token: publicToken });
  const [accounts, item] = await Promise.all([
    plaidRequest<{ accounts: PlaidAccount[] }>("/accounts/get", { access_token: exchange.access_token }),
    plaidRequest<{ item: { institution_id?: string | null; institution_name?: string | null } }>("/item/get", { access_token: exchange.access_token }),
  ]);
  return { ...exchange, accounts: accounts.accounts, institution: item.item };
}

interface PlaidTransaction {
  transaction_id: string;
  account_id: string;
  amount: number;
  date: string;
  authorized_date?: string | null;
  name: string;
  merchant_name?: string | null;
  pending: boolean;
  iso_currency_code?: string | null;
}

interface SyncResponse {
  added: PlaidTransaction[];
  modified: PlaidTransaction[];
  removed: Array<{ transaction_id: string }>;
  accounts: PlaidAccount[];
  next_cursor: string;
  has_more: boolean;
}

export async function syncPlaidConnection(connectionId: string) {
  const connection = await BankConnection.findById(connectionId).select("+accessTokenEncrypted");
  if (!connection || connection.provider !== "plaid" || connection.status === "disconnected") return { imported: 0, updated: 0, removed: 0 };
  const accessToken = decryptSensitiveValue(connection.accessTokenEncrypted);
  if (!accessToken) throw new Error("The bank connection token is unavailable");
  const accounts = await CashAccount.find({ organizationKey: connection.organizationKey, bankConnectionId: connection._id, active: true });
  const accountMap = new Map(accounts.map((account) => [account.externalAccountId, account]));
  const initialCursor = connection.syncCursor;
  let cursor = initialCursor;
  let imported = 0;
  let updated = 0;
  let removed = 0;
  let restartCount = 0;

  try {
    do {
      let page: SyncResponse;
      try {
        page = await plaidRequest<SyncResponse>("/transactions/sync", { access_token: accessToken, ...(cursor ? { cursor } : {}), count: 500 });
      } catch (error) {
        if (error instanceof PlaidRequestError && error.code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" && restartCount++ === 0) {
          cursor = initialCursor;
          continue;
        }
        throw error;
      }
      for (const transaction of [...page.added, ...page.modified]) {
        const account = accountMap.get(transaction.account_id);
        if (!account) continue;
        const result = await BankTransaction.updateOne(
          { organizationKey: connection.organizationKey, cashAccountId: account._id, providerTransactionId: transaction.transaction_id },
          { $set: {
            propertyId: account.propertyId,
            transactionDate: new Date(`${transaction.date}T12:00:00.000Z`),
            description: transaction.merchant_name || transaction.name,
            amountMinor: plaidAmountToSignedMinor(transaction.amount),
            currency: transaction.iso_currency_code || account.currency,
            status: transaction.pending ? "pending" : "posted",
            source: "bank_feed",
            importedAt: new Date(),
          }, $setOnInsert: { reconciliationStatus: "unmatched" } },
          { upsert: true },
        );
        imported += result.upsertedCount;
        updated += result.modifiedCount;
      }
      for (const transaction of page.removed) {
        const result = await BankTransaction.updateMany(
          { organizationKey: connection.organizationKey, providerTransactionId: transaction.transaction_id, cashAccountId: { $in: accounts.map((account) => account._id) } },
          { $set: { status: "removed" } },
        );
        removed += result.modifiedCount;
      }
      for (const providerAccount of page.accounts) {
        const account = accountMap.get(providerAccount.account_id);
        const current = providerAccount.balances.current;
        if (account && typeof current === "number") {
          account.providerCurrentBalanceMinor = Number(toMinorUnits(current));
          account.providerBalanceDate = new Date();
          await account.save();
        }
      }
      cursor = page.next_cursor;
      if (!page.has_more) break;
    } while (true);
    connection.syncCursor = cursor;
    connection.lastSyncAt = new Date();
    connection.status = "active";
    connection.lastError = undefined;
    await connection.save();
    return { imported, updated, removed };
  } catch (error) {
    connection.status = "attention";
    connection.lastError = error instanceof Error ? error.message : "Bank synchronization failed";
    await connection.save();
    throw error;
  }
}

export function encryptPlaidToken(token: string) {
  const encrypted = encryptSensitiveValue(token);
  if (!encrypted) throw new Error("Plaid access token is empty");
  return encrypted;
}

export async function verifyPlaidWebhook(rawBody: string, verification: string | null) {
  if (!verification) return false;
  try {
    const header = decodeProtectedHeader(verification);
    if (header.alg !== "ES256" || !header.kid) return false;
    const response = await plaidRequest<{ key: JWK }>("/webhook_verification_key/get", { key_id: header.kid });
    const key = await importJWK(response.key, "ES256");
    const { payload } = await jwtVerify(verification, key, { algorithms: ["ES256"], maxTokenAge: "5 minutes", clockTolerance: 5 });
    if (typeof payload.request_body_sha256 !== "string") return false;
    const actual = Buffer.from(createHash("sha256").update(rawBody).digest("hex"));
    const claimed = Buffer.from(payload.request_body_sha256);
    return actual.length === claimed.length && timingSafeEqual(actual, claimed);
  } catch {
    return false;
  }
}
