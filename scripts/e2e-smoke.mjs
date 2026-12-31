import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * End-to-end check of the main journeys against a running server with EMPTY
 * databases and PAYMENT_PROVIDER=simulated.
 *
 *   BASE_URL=http://localhost:3000 SETUP_SECRET=... node scripts/e2e-smoke.mjs
 *
 * Never point it at a real installation: it creates accounts and data.
 */
import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SETUP_SECRET = process.env.SETUP_SECRET;
if (!SETUP_SECRET) throw new Error("SETUP_SECRET is required");

const password = process.env.E2E_PASSWORD || `E2e!${randomBytes(9).toString("base64url")}`;
let failures = 0;
let passes = 0;

function client() {
  const jar = new Map();
  return async function call(method, path, body, headers = {}) {
    const response = await fetch(BASE + path, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
      headers: {
        Origin: BASE,
        ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...headers,
      },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const index = pair.indexOf("=");
      jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
    if (path === '/api/auth/sign-in/email' && response.ok) await verifyTestAdmin(BASE, jar, body.email);
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: response.status, json, data: json?.data ?? json, text };
  };
}

function check(label, condition, response) {
  if (condition) {
    passes++;
    console.log(`  ok    ${label}`);
    return true;
  }
  failures++;
  const detail = response
    ? ` -> ${response.status} ${response.json?.error || response.json?.message || response.text.slice(0, 200)}`
    : "";
  console.log(`  FAIL  ${label}${detail}`);
  return false;
}
const ok = (label, response) => check(label, response.status >= 200 && response.status < 300, response);

/** Find the created record whatever the envelope. */
function record(data) {
  for (const key of ["property", "tenant", "user", "lease", "invoice", "payment", "request", "maintenanceRequest"]) {
    if (data?.[key]?._id || data?.[key]?.id) return data[key];
  }
  return data?.data ?? data ?? {};
}
const idOf = (value) => value?._id || value?.id;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function signIn(email, pass = password) {
  const session = client();
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: pass });
  return { session, response };
}

/** API routes with a GET handler and no path parameter, read from the sources. */
async function getRoutes() {
  const root = new URL("../src/app/api/", import.meta.url);
  const routes = [];
  for (const file of await readdir(root, { recursive: true })) {
    const path = file.replaceAll("\\", "/");
    if (!path.endsWith("route.ts") || path.includes("[") || /(^|\/)(stream|cron)\//.test(path)) continue;
    const source = await readFile(new URL(path, root), "utf8");
    if (/export (const|async function|function) GET\b/.test(source)) {
      routes.push(`/api/${path.replace(/\/?route\.ts$/, "")}`);
    }
  }
  return routes.sort();
}

async function main() {
  console.log("Accounts");
  const anonymous = client();
  if (!process.env.E2E_ADMIN_KEY) ok("create first administrator",
    await anonymous("POST", "/api/setup/create-admin",
      { email: "admin@e2e.example", password, firstName: "Ada", lastName: "Admin" },
      { "x-setup-secret": SETUP_SECRET }),
  );
  const { session: admin, response: adminLogin } = await signIn("admin@e2e.example");
  ok("administrator signs in", adminLogin);
  ok("administrator has a profile", await admin("GET", "/api/user/profile"));

  // Sans la vitrine publique (réglage par défaut), un locataire ne s'inscrit pas lui-même : son
  // propriétaire l'invite. Le parcours complet avec vitrine allumée est dans scripts/e2e-journey.mjs.
  const applicant = client();
  const publicRegistration = await applicant("POST", "/api/auth/register", {
    firstName: "Jo", lastName: "Candidat", email: "jo@e2e.quebec", password,
    confirmPassword: password, role: "tenant", phone: "+15142345678",
    dateOfBirth: "1990-05-10", terms: true, acceptTerms: true,
  });
  check("public tenant registration is closed without the marketplace (410)",
    publicRegistration.status === 410, publicRegistration);
  check("no account was created for the refused registration",
    (await signIn("jo@e2e.quebec")).response.status >= 400);

  console.log("Property, tenant and lease");
  const propertyResponse = await admin("POST", "/api/properties", {
    name: "Immeuble E2E", description: "Immeuble utilisé par les essais automatiques",
    type: "apartment", status: "available",
    address: { street: "1 rue Test", city: "Montreal", state: "QC", zipCode: "H2X 1Y4", country: "Canada" },
    isMultiUnit: false, bedrooms: 2, bathrooms: 1, squareFootage: 700, rentAmount: 1200, securityDeposit: 0,
    units: [{ unitNumber: "1", unitType: "apartment", bedrooms: 2, bathrooms: 1, squareFootage: 700, rentAmount: 1200, securityDeposit: 0, status: "available" }],
    amenities: [], features: [], images: [], attachments: [],
  });
  ok("create property", propertyResponse);
  const property = record(propertyResponse.data);
  const propertyId = idOf(property);
  const unitId = idOf(property.units?.[0]);

  const tenantResponse = await admin("POST", "/api/users", {
    firstName: "Lou", lastName: "Locataire", email: "lou@e2e.example", password,
    role: "tenant", phone: "+15142345680",
  });
  ok("administrator creates a tenant", tenantResponse);
  const tenantId = idOf(record(tenantResponse.data));
  for (const status of ["under_review", "approved"]) {
    ok(`tenant status -> ${status}`,
      await admin("POST", `/api/tenants/${tenantId}/status`, { newStatus: status, reason: "Essai automatique" }));
  }

  // Tenants may sign in once approved.
  const { session: tenant, response: tenantLogin } = await signIn("lou@e2e.example");
  ok("tenant created by the administrator can sign in", tenantLogin);

  const leaseResponse = await admin("POST", "/api/leases", {
    propertyId, unitId, tenantId, startDate: day(0), endDate: day(365), status: "draft",
    terms: {
      rentAmount: 1200, securityDeposit: 0, lateFee: 0, petPolicy: { allowed: false },
      utilities: [], maintenance: "landlord",
      paymentConfig: {
        rentDueDay: 1,
        lateFeeConfig: { enabled: false, gracePeriodDays: 5, feeType: "fixed", feeAmount: 0, compoundDaily: false },
        acceptedPaymentMethods: ["other"],
      },
    },
  });
  ok("create lease", leaseResponse);
  const leaseId = idOf(record(leaseResponse.data));
  ok("tenant signs the lease",
    await tenant("POST", `/api/leases/${leaseId}/sign`, { signature: "data:image/png;base64,iVBORw0KGgo=" }));

  console.log("Uploads (local disk)");
  const files = (name, type, bytes) => {
    const form = new FormData();
    form.append("files", new Blob([bytes], { type }), name);
    return form;
  };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const photo = await admin("POST", "/api/upload/images", files("photo.png", "image/png", png));
  ok("upload a property photo", photo);
  check("a photo uploaded after startup is served",
    (await client()("GET", photo.json?.images?.[0]?.url ?? "/missing")).status === 200);
  const uploaded = await admin("POST", `/api/leases/${leaseId}/documents/upload`,
    files("bail.pdf", "application/pdf", Buffer.from("%PDF-1.4 e2e")));
  ok("upload a lease document", uploaded);
  const documentUrl = uploaded.data?.documents?.[0]?.fileUrl ?? "/missing";
  ok("the tenant downloads the lease document", await tenant("GET", documentUrl));
  check("a visitor cannot download it",
    [401, 403].includes((await client()("GET", documentUrl)).status));

  console.log("Invoice and simulated payments");
  const invoiceResponse = await admin("POST", "/api/invoices", {
    tenantId, propertyId, unitId, leaseId, category: "rent",
    issueDate: `${day(0)}T12:00:00.000Z`, dueDate: `${day(10)}T12:00:00.000Z`,
    lineItems: [{ description: "Loyer", amount: 1200, type: "rent", quantity: 1, unitPrice: 1200 }],
    subtotal: 1200, totalAmount: 1200,
  });
  ok("create invoice", invoiceResponse);
  const invoiceId = idOf(record(invoiceResponse.data));
  const readInvoice = async () => record((await admin("GET", `/api/invoices/${invoiceId}`)).data);

  const config = await tenant("GET", "/api/payments/config");
  check("payments are in simulation mode", config.data?.gateways?.stripe?.simulated === true, config);

  const checkout = await tenant("POST", `/api/invoices/${invoiceId}/checkout-session`, { amount: 500 });
  ok("tenant starts a checkout", checkout);
  const sessionId = checkout.data?.sessionId;
  check("checkout points to the simulator", checkout.data?.url?.includes(`/payment-simulator/${sessionId}`), checkout);
  ok("declined card keeps the checkout open",
    await tenant("POST", `/api/payments/simulator/${sessionId}`, { outcome: "declined" }));
  check("nothing is paid after a refusal", (await readInvoice()).amountPaid === 0);
  ok("tenant pays", await tenant("POST", `/api/payments/simulator/${sessionId}`, { outcome: "success" }));
  ok("return from checkout reconciles",
    await tenant("POST", `/api/invoices/${invoiceId}/checkout-session/reconcile`, { sessionId }));
  let invoice = await readInvoice();
  check("invoice shows 500 paid once, 700 left",
    invoice.amountPaid === 500 && invoice.balanceRemaining === 700,
    { status: 0, text: `paid=${invoice.amountPaid} left=${invoice.balanceRemaining}`, json: null });

  const intent = await tenant("POST", `/api/invoices/${invoiceId}/stripe-payment`, { amount: 700 });
  ok("tenant starts a card payment", intent);
  ok("card payment is confirmed",
    await tenant("PATCH", `/api/invoices/${invoiceId}/stripe-payment`, { paymentIntentId: intent.data?.paymentIntent?.id }));
  invoice = await readInvoice();
  check("invoice is fully paid",
    invoice.status === "paid" && invoice.balanceRemaining === 0,
    { status: 0, text: `status=${invoice.status} left=${invoice.balanceRemaining}`, json: null });

  console.log("Maintenance, contact and leasing team");
  const maintenance = await tenant("POST", "/api/maintenance", {
    propertyId, unitId, tenantId, title: "Fuite au robinet",
    description: "Le robinet de la cuisine fuit depuis hier.", category: "Plumbing", priority: "medium",
  });
  ok("tenant files a maintenance request", maintenance);
  ok("administrator lists maintenance requests", await admin("GET", "/api/maintenance"));
  ok("public contact form",
    await anonymous("POST", "/api/contact", {
      firstName: "Vi", lastName: "Siteur", email: "visiteur@e2e.info",
      message: "Bonjour, ceci est un essai du formulaire de contact.",
    }));
  const agentInvitation = await admin("POST", "/api/leasing/team/invitations", {
    email: "agent@e2e.example", intendedRole: "leasing_agent",
    assignments: [{ propertyId, capabilities: [] }],
  });
  check("leasing-agent invitations are closed without the marketplace (410)",
    agentInvitation.status === 410, agentInvitation);

  console.log("Account lifecycle");
  const newPassword = `${password}-2`;
  ok("administrator resets the tenant password",
    await admin("PUT", `/api/users/${tenantId}`, { password: newPassword }));
  ok("tenant signs in with the new password", (await signIn("lou@e2e.example", newPassword)).response);
  check("old password is refused", (await signIn("lou@e2e.example")).response.status === 401);

  const disposable = { firstName: "Tom", lastName: "Temp", email: "tom@e2e.example", password, role: "manager" };
  const first = await admin("POST", "/api/users", disposable);
  ok("create a manager", first);
  ok("delete that manager", await admin("DELETE", `/api/users/${idOf(record(first.data))}?permanent=true`));
  check("deleted account cannot sign in", (await signIn(disposable.email)).response.status >= 400);
  ok("the address can be used again", await admin("POST", "/api/users", disposable));
  ok("and the new account signs in", (await signIn(disposable.email)).response);

  console.log("Pages");
  for (const path of ["/", "/auth/signin"]) {
    ok(`page ${path}`, await anonymous("GET", path));
  }
  ok("page /dashboard", await admin("GET", "/dashboard"));
  for (const path of ["/api/properties", "/api/tenants", "/api/leases", "/api/invoices", "/api/payments", "/api/dashboard/overview"]) {
    ok(`list ${path}`, await admin("GET", path));
  }

  console.log("Every GET endpoint, as administrator (no server errors)");
  const routes = await getRoutes();
  const broken = [];
  for (const route of routes) {
    const response = await admin("GET", route).catch((error) => ({ status: 599, text: String(error), json: null }));
    if (response.status >= 500 && response.status !== 503) {
      broken.push(`${route} -> ${response.status} ${response.json?.error || response.text.slice(0, 120)}`);
    }
  }
  check(`${routes.length} endpoints answer without a server error`, broken.length === 0);
  for (const line of broken) console.log(`        ${line}`);

  console.log(`\n${passes} passed, ${failures} failed`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
