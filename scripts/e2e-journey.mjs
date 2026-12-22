/**
 * Parcours complet « propriétaire → administrateur → locataire », joué contre
 * un serveur qui tourne, avec des bases VIDES et PAYMENT_PROVIDER=simulated.
 *
 *   BASE_URL=http://localhost:3000 SETUP_SECRET=... \
 *   MAIL_SINK_FILE=/tmp/mails.jsonl node scripts/e2e-journey.mjs
 *
 * Les courriels sont lus dans la boîte de test (scripts/mail-sink.mjs). Sans
 * MAIL_SINK_FILE, les vérifications de courriel sont ignorées.
 * Ne jamais le pointer vers une vraie installation : il crée des comptes.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SETUP_SECRET = process.env.SETUP_SECRET;
if (!SETUP_SECRET) throw new Error("SETUP_SECRET is required");
const MAIL_FILE = process.env.MAIL_SINK_FILE;
const WITH_MAIL = Boolean(MAIL_FILE);

const password = `Jr!${randomBytes(9).toString("base64url")}`;
let passes = 0;
let failures = 0;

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
    ? ` -> ${response.status} ${response.json?.error || response.json?.message || response.text?.slice(0, 220)}`
    : "";
  console.log(`  FAIL  ${label}${detail}`);
  return false;
}
const ok = (label, response) => check(label, response.status >= 200 && response.status < 300, response);
const note = (text) => console.log(`  note  ${text}`);

const idOf = (value) => value?._id || value?.id;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function signIn(email, pass = password) {
  const session = client();
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: pass });
  return { session, response };
}

function mails() {
  if (!WITH_MAIL || !existsSync(MAIL_FILE)) return [];
  return readFileSync(MAIL_FILE, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

/** Wait (the application sends after answering) for a mail matching the test. */
async function mailArrives(label, test, seconds = 20) {
  if (!WITH_MAIL) return note(`courriel ignoré (pas de boîte de test) : ${label}`);
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (mails().some(test)) return check(label, true);
    await sleep(500);
  }
  const seen = mails().map((m) => `${m.to.join(",")} « ${m.subject} »`).join(" | ") || "aucun courriel";
  return check(`${label} (reçus : ${seen})`, false);
}

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const imageForm = (names) => {
  const form = new FormData();
  for (const name of names) form.append("files", new Blob([png], { type: "image/png" }), name);
  return form;
};

const applicationBody = (propertyId, unitId, email) => ({
  propertyId, unitId,
  account: { mode: "new", firstName: "Loïc", lastName: "Locataire", email, phone: "+15142345602", dateOfBirth: "1992-04-12", password },
  leaseTerms: { moveInDate: day(0), termMonths: 12, occupants: { adults: 1, children: 0, pets: 0 } },
  profile: {
    employer: "Studio Test", position: "Designer", annualIncome: 72000, netMonthlyIncome: 4600, monthlyDebt: 300,
    monthlyBuildingFees: 0, paymentReliabilityEvidence: "payment_history",
    currentAddress: "100 rue Exemple, Montréal, QC", emergencyContactName: "Sam Contact",
    emergencyContactPhone: "+15142345603",
  },
  consent: { screening: true, terms: true, buildingRules: true, privacy: true },
  company: "",
});

async function main() {
  const anonymous = client();

  console.log("1. L'administrateur de la plateforme");
  ok("création du premier administrateur",
    await anonymous("POST", "/api/setup/create-admin",
      { email: "admin@journey.example", password, firstName: "Ada", lastName: "Admin" },
      { "x-setup-secret": SETUP_SECRET }));
  const { session: admin, response: adminLogin } = await signIn("admin@journey.example");
  ok("l'administrateur se connecte", adminLogin);

  console.log("2. Le propriétaire crée son compte, l'administrateur le valide");
  const ownerEmail = "proprio@journey.example";
  ok("inscription publique du propriétaire",
    await anonymous("POST", "/api/auth/register", {
      firstName: "Olivia", lastName: "Propriétaire", email: ownerEmail, password,
      confirmPassword: password, role: "manager", phone: "+15142345601",
      terms: true, acceptTerms: true,
    }));
  const ownerLogin = await signIn(ownerEmail);
  check("le propriétaire ne peut pas se connecter avant la validation de l'administrateur",
    ownerLogin.response.status === 403, ownerLogin.response);
  await mailArrives("le propriétaire reçoit un accusé de réception",
    (m) => m.to.includes(ownerEmail) && /owner account request/i.test(m.subject));
  await mailArrives("l'administrateur reçoit un courriel pour valider le nouveau compte",
    (m) => m.to.includes("admin@journey.example") && /owner account to approve/i.test(m.subject));
  const adminNotes = await admin("GET", "/api/notifications");
  check("l'administrateur voit la demande de compte dans ses notifications",
    /Olivia/.test(adminNotes.text || "") && /admin\/approvals/.test(adminNotes.text || ""), adminNotes);
  const queue = await admin("GET", "/api/approvals");
  const pendingOwner = (queue.data?.accounts ?? []).find((a) => a.email === ownerEmail);
  check("le compte apparaît dans la file d'approbation de l'administrateur", Boolean(pendingOwner), queue);
  const ownerId = idOf(pendingOwner);
  ok("l'administrateur approuve le compte",
    await admin("POST", `/api/users/${ownerId}/approval`, { decision: "approved" }));
  await mailArrives("le propriétaire reçoit un courriel d'approbation",
    (m) => m.to.includes(ownerEmail) && /owner account was approved/i.test(m.subject));
  const { session: owner, response: ownerIn } = await signIn(ownerEmail);
  ok("le propriétaire se connecte", ownerIn);
  check("une décision déjà prise ne peut pas être rejouée",
    (await admin("POST", `/api/users/${ownerId}/approval`, { decision: "rejected" })).status === 409);
  check("un propriétaire ne peut pas approuver les comptes",
    (await owner("POST", `/api/users/${ownerId}/approval`, { decision: "approved" })).status === 403);

  ok("un deuxième propriétaire s'inscrit", await client()("POST", "/api/auth/register", {
    firstName: "Rémi", lastName: "Refusé", email: "refuse@journey.example", password,
    confirmPassword: password, role: "manager", terms: true, acceptTerms: true }));
  const queue2 = await admin("GET", "/api/approvals");
  const refusedId = idOf((queue2.data?.accounts ?? []).find((a) => a.email === "refuse@journey.example"));
  ok("l'administrateur refuse ce compte",
    await admin("POST", `/api/users/${refusedId}/approval`, { decision: "rejected", notes: "Dossier incomplet" }));
  check("le compte refusé ne peut pas se connecter",
    (await signIn("refuse@journey.example")).response.status === 403);
  check("la file d'approbation est vide",
    (await admin("GET", "/api/approvals")).data?.counts?.total === 0);

  console.log("3. Le propriétaire crée sa propriété (détails, photos, prix)");
  const photos = await owner("POST", "/api/upload/images", imageForm(["facade.png", "salon.png"]));
  ok("téléversement de deux photos", photos);
  const urls = (photos.json?.images ?? []).map((i) => i.url);
  check("les deux photos sont servies au public",
    urls.length === 2 && (await Promise.all(urls.map((u) => anonymous("GET", u)))).every((r) => r.status === 200));
  const propertyName = `Duplex du Plateau ${randomBytes(3).toString("hex")}`;
  const propertyResponse = await owner("POST", "/api/properties", {
    name: propertyName,
    description: "Beau duplex lumineux près du métro, planchers de bois franc, cour arrière.",
    type: "apartment", status: "available",
    address: { street: "4321 rue Saint-Denis", city: "Montreal", state: "QC", zipCode: "H2J 2K8", country: "Canada" },
    isMultiUnit: false, bedrooms: 3, bathrooms: 1, squareFootage: 950, rentAmount: 1850, securityDeposit: 0,
    units: [{
      unitNumber: "1", unitType: "apartment", bedrooms: 3, bathrooms: 1, squareFootage: 950,
      rentAmount: 1850, securityDeposit: 0, status: "available", images: urls,
    }],
    amenities: [{ name: "Laveuse-sécheuse", category: "Laundry" }, { name: "Balcon", category: "Outdoor" }], images: urls, attachments: [],
    laundry: "in_unit", furnished: false, leaseTerm: "twelve_months_plus",
  });
  ok("le propriétaire crée la propriété", propertyResponse);
  const property = propertyResponse.data?.property ?? propertyResponse.data;
  const propertyId = idOf(property);
  const unitId = idOf(property?.units?.[0]);

  check("un propriétaire ne peut pas approuver sa propre propriété",
    (await owner("POST", `/api/properties/${propertyId}/approval`, { decision: "approved" })).status === 403);
  await mailArrives("l'administrateur reçoit un courriel avec tous les détails de la propriété",
    (m) => m.to.includes("admin@journey.example") && /property to approve/i.test(m.subject)
      && m.text.includes(propertyName) && /1,850|1 850/.test(m.text) && /Photos:\s*4/.test(m.text));
  const adminNotes3 = await admin("GET", "/api/notifications");
  check("l'administrateur voit la propriété dans ses notifications", adminNotes3.text.includes(propertyName), adminNotes3);
  const queue3 = await admin("GET", "/api/approvals");
  const pendingProperty = (queue3.data?.properties ?? []).find((p) => idOf(p) === propertyId);
  check("la propriété est dans la file d'approbation avec ses photos et son prix",
    Boolean(pendingProperty) && (pendingProperty.images?.length ?? 0) === 2
      && pendingProperty.units?.[0]?.rentAmount === 1850, queue3);

  console.log("4. Rien n'est public avant l'approbation, tout l'est après");
  check("la fiche publique répond 404 avant l'approbation",
    (await anonymous("GET", `/properties/${propertyId}`)).status === 404);
  const early = await anonymous("POST", "/api/checkout", applicationBody(propertyId, unitId, "avant@journey.example"));
  check("on ne peut pas postuler à une propriété non approuvée", early.status === 404, early);
  ok("l'administrateur approuve la propriété",
    await admin("POST", `/api/properties/${propertyId}/approval`, { decision: "approved" }));
  await mailArrives("le propriétaire reçoit un courriel de publication",
    (m) => m.to.includes(ownerEmail) && /is now published/i.test(m.subject));
  ok("la fiche publique s'ouvre après l'approbation", await anonymous("GET", `/properties/${propertyId}`));
  if (process.env.JOURNEY_PUBLIC_LISTING === "1") {
    const listing = await anonymous("GET", "/properties");
    check("la page publique des logements affiche la propriété", (listing.text || "").includes(propertyName), listing);
  } else {
    note("liste publique /properties non vérifiée ici (requiert un vrai MongoDB) : JOURNEY_PUBLIC_LISTING=1");
  }

  console.log("5. Le locataire postule");
  const tenantEmail = "locataire@journey.example";
  const apply = await anonymous("POST", "/api/checkout", applicationBody(propertyId, unitId, tenantEmail));
  ok("le locataire envoie sa demande", apply);
  const applicationId = apply.data?.applicationId;
  const tenantTry = await signIn(tenantEmail);
  check("le locataire ne peut pas se connecter avant l'approbation", tenantTry.response.status === 403, tenantTry.response);
  await mailArrives("le locataire reçoit un accusé de réception",
    (m) => m.to.includes(tenantEmail) && /application received/i.test(m.subject));
  await mailArrives("l'administrateur reçoit un courriel pour la nouvelle demande de location",
    (m) => m.to.includes("admin@journey.example") && /new application/i.test(m.subject));
  await mailArrives("le propriétaire reçoit un courriel pour la nouvelle demande",
    (m) => m.to.includes(ownerEmail) && /new application/i.test(m.subject));
  const adminNotes2 = await admin("GET", "/api/notifications");
  check("l'administrateur voit la demande dans ses notifications", /Loïc/.test(adminNotes2.text || ""), adminNotes2);
  const ownerNotes = await owner("GET", "/api/notifications");
  check("le propriétaire voit la demande dans ses notifications", /Loïc/.test(ownerNotes.text || ""), ownerNotes);
  const adminList = await admin("GET", "/api/applications");
  check("la demande apparaît dans le tableau de bord de l'administrateur", (adminList.text || "").includes(applicationId), adminList);
  const ownerList = await owner("GET", "/api/applications");
  check("la demande apparaît dans le tableau de bord du propriétaire", (ownerList.text || "").includes(applicationId), ownerList);

  console.log("6. Approbation : propriétaire d'abord, administrateur ensuite");
  // Un deuxième dossier que le propriétaire refuse.
  const ritaBody = applicationBody(propertyId, unitId, "rita@journey.example");
  ritaBody.account = { ...ritaBody.account, firstName: "Rita", lastName: "Refus" };
  const rita = await anonymous("POST", "/api/checkout", ritaBody);
  ok("un deuxième locataire postule", rita);
  const ritaId = rita.data?.applicationId;
  ok("le propriétaire décline ce dossier",
    await owner("POST", `/api/applications/${ritaId}/owner-decision`, { decision: "rejected", notes: "Revenu insuffisant" }));
  check("l'administrateur ne peut pas approuver un dossier décliné par le propriétaire",
    (await admin("POST", `/api/applications/${ritaId}/approve`, {})).status === 409);
  ok("l'administrateur confirme le refus", await admin("POST", `/api/applications/${ritaId}/reject`, {}));
  await mailArrives("le locataire refusé en est informé",
    (m) => m.to.includes("rita@journey.example") && /about your application/i.test(m.subject));

  check("l'administrateur ne peut pas approuver avant le propriétaire",
    (await admin("POST", `/api/applications/${applicationId}/approve`, {})).status === 409);
  check("le propriétaire ne donne pas la décision finale",
    (await owner("POST", `/api/applications/${applicationId}/approve`, {})).status === 403);
  ok("le propriétaire approuve la demande",
    await owner("POST", `/api/applications/${applicationId}/owner-decision`, { decision: "approved", notes: "Dossier solide" }));
  check("la décision du propriétaire ne se rejoue pas",
    (await owner("POST", `/api/applications/${applicationId}/owner-decision`, { decision: "rejected" })).status === 409);
  await mailArrives("l'administrateur est prévenu que le propriétaire a approuvé",
    (m) => m.to.includes("admin@journey.example") && /owner approved/i.test(m.subject));
  const adminApproves = await admin("POST", `/api/applications/${applicationId}/approve`, { notes: "Approuvé" });
  ok("l'administrateur donne l'approbation finale", adminApproves);
  const lease = adminApproves.data?.lease;
  check("un bail brouillon est créé à l'approbation", Boolean(idOf(lease)), adminApproves);
  await mailArrives("le locataire reçoit un courriel d'approbation",
    (m) => m.to.includes(tenantEmail) && /application was approved/i.test(m.subject));
  await mailArrives("le propriétaire est prévenu de l'approbation finale",
    (m) => m.to.includes(ownerEmail) && /was approved for/i.test(m.subject));
  const { session: tenant, response: tenantIn } = await signIn(tenantEmail);
  ok("le locataire se connecte après l'approbation", tenantIn);
  const tenantId = tenantIn.json?.user?.id;

  console.log("7. Bail, tableaux de bord, paiement");
  const leaseId = idOf(lease);
  ok("le locataire signe le bail",
    await tenant("POST", `/api/leases/${leaseId}/sign`, { signature: "data:image/png;base64,iVBORw0KGgo=" }));
  const signed = await admin("GET", `/api/leases/${leaseId}`);
  const signedLease = signed.data?.lease ?? signed.data;
  note(`bail après signature : statut=${signedLease?.status} début=${signedLease?.startDate} fin=${signedLease?.endDate}`);
  const tenantBoard = await tenant("GET", "/api/tenant/dashboard");
  ok("le tableau de bord du locataire répond", tenantBoard);
  check("le locataire y retrouve la propriété", (tenantBoard.text || "").includes(propertyName), tenantBoard);
  const ownerLeases = await owner("GET", "/api/leases");
  check("le propriétaire retrouve le bail dans son tableau de bord", (ownerLeases.text || "").includes(leaseId), ownerLeases);
  const ownerProps = await owner("GET", "/api/properties");
  check("le propriétaire retrouve sa propriété", (ownerProps.text || "").includes(propertyName), ownerProps);

  let invoices = await tenant("GET", "/api/invoices");
  let invoiceId = idOf((invoices.data?.invoices ?? invoices.data?.data ?? [])[0]);
  if (!invoiceId) {
    note("aucune facture n'est créée automatiquement à la signature : le propriétaire la crée");
    const created = await owner("POST", "/api/invoices", {
      tenantId, propertyId, unitId, leaseId, category: "rent",
      issueDate: `${day(0)}T12:00:00.000Z`, dueDate: `${day(10)}T12:00:00.000Z`,
      lineItems: [{ description: "Loyer", amount: 1850, type: "rent", quantity: 1, unitPrice: 1850 }],
      subtotal: 1850, totalAmount: 1850,
    });
    ok("le propriétaire crée la facture de loyer", created);
    invoiceId = idOf(created.data?.invoice ?? created.data);
  }
  const checkout = await tenant("POST", `/api/invoices/${invoiceId}/checkout-session`, { amount: 1850 });
  ok("le locataire lance le paiement du loyer", checkout);
  const sessionId = checkout.data?.sessionId;
  ok("paiement simulé accepté", await tenant("POST", `/api/payments/simulator/${sessionId}`, { outcome: "success" }));
  ok("retour de paiement", await tenant("POST", `/api/invoices/${invoiceId}/checkout-session/reconcile`, { sessionId }));
  const paid = await owner("GET", `/api/invoices/${invoiceId}`);
  check("le propriétaire voit la facture payée", /"status":"paid"/.test(paid.text || ""), paid);

  console.log("8. Entretien");
  const maintenanceBody = {
    tenantId, propertyId, unitId, title: "Porte de balcon coincée",
    description: "La porte du balcon ne ferme plus bien.", category: "Other", priority: "medium",
  };
  if (signedLease?.status === "active") {
    ok("le locataire signale un problème", await tenant("POST", "/api/maintenance", maintenanceBody));
    const maintenanceList = await owner("GET", "/api/maintenance");
    check("le propriétaire voit la demande d'entretien", (maintenanceList.text || "").includes("Porte de balcon"), maintenanceList);
  } else {
    // Le bail ne commence qu'à la date d'entrée (minuit à Montréal) : tant qu'il
    // est « en attente », l'entretien reste fermé. C'est voulu.
    check("l'entretien reste fermé tant que le bail n'a pas commencé",
      (await tenant("POST", "/api/maintenance", maintenanceBody)).status === 403);
  }

  console.log("9. Limite connue : l'étanchéité entre propriétaires");
  // Informatif, pas une vérification : l'application est conçue pour UNE entreprise,
  // un propriétaire approuvé n'est pas cloisonné des données des autres.
  const otherEmail = "autre@journey.example";
  // Créé par l'administrateur : l'inscription publique est limitée à 5 par heure et par adresse IP.
  ok("l'administrateur crée un autre propriétaire", await admin("POST", "/api/users", {
    firstName: "Paul", lastName: "Autre", email: otherEmail, password, role: "manager" }));
  const { session: other, response: otherIn } = await signIn(otherEmail);
  ok("il se connecte", otherIn);
  for (const [label, path, needle] of [
    ["le bail", "/api/leases", leaseId],
    ["la propriété", "/api/properties", propertyName],
    ["le locataire", "/api/tenants", tenantEmail],
    ["la facture", "/api/invoices", invoiceId],
  ]) {
    const response = await other("GET", path);
    note(`un AUTRE propriétaire approuvé voit ${label} d'un tiers : ${(response.text || "").includes(needle) ? "OUI" : "non"} (${path} -> ${response.status})`);
  }

  console.log(`\n${passes} réussies, ${failures} échecs`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
