import { verifyTestAdmin } from "./ci-mfa.mjs";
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
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SETUP_SECRET = process.env.SETUP_SECRET;
if (!SETUP_SECRET) throw new Error("SETUP_SECRET is required");
const MAIL_FILE = process.env.MAIL_SINK_FILE;
const WITH_MAIL = Boolean(MAIL_FILE);

const password = process.env.E2E_PASSWORD || `Jr!${randomBytes(9).toString("base64url")}`;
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
  if (!process.env.E2E_ADMIN_KEY) ok("creation du premier administrateur",
    await anonymous("POST", "/api/setup/create-admin",
      { email: "admin@journey.example", password, firstName: "Ada", lastName: "Admin" },
      { "x-setup-secret": SETUP_SECRET }));
  const { session: admin, response: adminLogin } = await signIn("admin@journey.example");
  ok("l'administrateur se connecte", adminLogin);

  console.log("2. Le propriétaire crée son compte, l'administrateur le valide");
  const ownerEmail = "proprio@journey.example";
  // Depuis une autre adresse IP (plage de documentation) : la limite de 5 inscriptions par heure et par
  // adresse est partagée avec les autres étapes et ne doit pas être entamée par ce refus.
  const noConsent = await client()("POST", "/api/auth/register", {
    firstName: "Sans", lastName: "Consentement", email: "sans-consentement@journey.example", password,
    confirmPassword: password, role: "manager", phone: "+15142345699" },
    { "X-Forwarded-For": "203.0.113.77" });
  check("l'inscription sans consentement est refusée", noConsent.status === 400, noConsent);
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
  const marketplaceStatus = await anonymous("GET", "/api/marketplace/status");
  check("ce parcours tourne avec la vitrine publique allumée (MARKETPLACE_ENABLED=true)",
    marketplaceStatus.status === 200 && marketplaceStatus.data?.enabled === true, marketplaceStatus);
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

  console.log("9. Paiement par un fournisseur remplaçable (couche générique)");
  const providers = await tenant("GET", "/api/payments/providers");
  check("le locataire voit le fournisseur d'essai dans la liste",
    providers.status === 200 && (providers.text || "").includes('"sandbox"'), providers);
  const extra = await owner("POST", "/api/invoices", {
    tenantId, propertyId, unitId, leaseId, category: "rent",
    // Une période de loyer est unique par bail : une autre échéance pour une facture distincte.
    issueDate: `${day(0)}T12:00:00.000Z`, dueDate: `${day(40)}T12:00:00.000Z`,
    lineItems: [{ description: "Stationnement", amount: 120, type: "other", quantity: 1, unitPrice: 120 }],
    subtotal: 120, totalAmount: 120,
  });
  ok("le propriétaire crée une deuxième facture de 120 $", extra);
  const extraId = idOf(extra.data?.invoice ?? extra.data);
  const payUrl = `/api/invoices/${extraId}/pay`;
  for (const [label, body] of [
    ["un fournisseur inconnu", { provider: "nope", amount: 120 }],
    ["un montant nul", { provider: "sandbox", amount: 0 }],
    ["un montant supérieur au solde", { provider: "sandbox", amount: 121 }],
    ["un montant avec trois décimales", { provider: "sandbox", amount: 12.345 }],
  ]) {
    check(`le paiement refuse ${label}`, (await tenant("POST", payUrl, body)).status === 400);
  }
  const started = await tenant("POST", payUrl, { provider: "sandbox", amount: 120 });
  ok("le locataire démarre le paiement avec le fournisseur d'essai", started);
  const reference = started.data?.reference;
  check("le fournisseur renvoie une référence", /^sbx_[0-9a-f]+$/.test(reference || ""), started);
  const again = await tenant("POST", payUrl, { provider: "sandbox", amount: 120 });
  check("redémarrer le même paiement réutilise le premier essai",
    again.status === 200 && again.data?.reused === true && again.data?.reference === reference, again);
  check("un autre montant pendant l'essai actif est refusé (409)",
    (await tenant("POST", payUrl, { provider: "sandbox", amount: 60 })).status === 409);

  check("un avis non signé est refusé",
    (await anonymous("POST", "/api/payments/webhook/sandbox", { id: "e1", reference, status: "succeeded", amount: 120 })).status === 400);
  check("un avis pour un fournisseur inconnu est refusé",
    (await anonymous("POST", "/api/payments/webhook/inconnu", {})).status === 404);

  const confirmUrl = `${payUrl}/confirm`;
  const waiting = await tenant("POST", confirmUrl, { provider: "sandbox", reference, payload: {} });
  check("sans réponse du fournisseur, le paiement reste en attente",
    waiting.status === 200 && waiting.data?.status === "pending" && waiting.data?.invoice?.status !== "paid", waiting);
  const declined = await tenant("POST", confirmUrl, { provider: "sandbox", reference, payload: { outcome: "failed" } });
  check("un refus du fournisseur échoue le paiement et libère la facture",
    declined.status === 200 && declined.data?.status === "failed" && declined.data?.invoice?.status !== "paid", declined);
  const retry = await tenant("POST", payUrl, { provider: "sandbox", amount: 120 });
  ok("le locataire peut recommencer après un refus", retry);
  const retryReference = retry.data?.reference;
  check("la nouvelle tentative a sa propre référence", retryReference && retryReference !== reference, retry);
  const settled = await tenant("POST", confirmUrl, { provider: "sandbox", reference: retryReference, payload: { outcome: "success" } });
  check("la confirmation règle le paiement et la facture",
    settled.status === 200 && settled.data?.status === "paid" && settled.data?.invoice?.status === "paid"
      && settled.data?.invoice?.balanceRemaining === 0, settled);
  const replay = await tenant("POST", confirmUrl, { provider: "sandbox", reference: retryReference, payload: { outcome: "success" } });
  check("confirmer une seconde fois ne paie pas deux fois",
    replay.status === 200 && replay.data?.status === "paid" && replay.data?.applied === false
      && replay.data?.invoice?.balanceRemaining === 0, replay);
  const extraView = await owner("GET", `/api/invoices/${extraId}`);
  check("le propriétaire voit la facture payée", /"status":"paid"/.test(extraView.text || ""), extraView);
  check("une facture payée ne peut plus être payée",
    (await tenant("POST", payUrl, { provider: "sandbox", amount: 1 })).status === 400);
  check("une référence inconnue est introuvable",
    (await tenant("POST", confirmUrl, { provider: "sandbox", reference: "sbx_inconnue", payload: {} })).status === 404);

  console.log("10. Étanchéité : chaque propriétaire ne voit que ses propres données");
  const otherEmail = "autre@journey.example";
  // Créé par l'administrateur : l'inscription publique est limitée à 5 par heure et par adresse IP.
  ok("l'administrateur crée un autre propriétaire", await admin("POST", "/api/users", {
    firstName: "Paul", lastName: "Autre", email: otherEmail, password, role: "manager" }));
  const { session: other, response: otherIn } = await signIn(otherEmail);
  ok("il se connecte", otherIn);

  // Un propriétaire sans aucune propriété ne voit rien de ce qui appartient à un tiers.
  const lists = [
    ["les propriétés", "/api/properties", propertyName],
    ["les logements", "/api/units", propertyName],
    ["les baux", "/api/leases", leaseId],
    ["les baux actifs", "/api/leases/active", leaseId],
    ["les locataires", "/api/tenants", tenantEmail],
    ["les factures", "/api/invoices?status=all", invoiceId],
    ["les paiements", "/api/payments", tenantEmail],
    ["les demandes d'entretien", "/api/maintenance", "Porte de balcon"],
    ["les candidatures", "/api/applications", applicationId],
    ["les inspections", "/api/inspections", propertyName],
    ["les dépôts de garantie", "/api/security-deposits", leaseId],
    ["le répertoire des utilisateurs", "/api/users?limit=100", tenantEmail],
    ["le répertoire des utilisateurs (autre propriétaire)", "/api/users?limit=100", ownerEmail],
    ["les contacts de messagerie", "/api/conversations/contacts", tenantEmail],
    ["le tableau de bord", "/api/dashboard/overview", propertyName],
  ];
  for (const [label, path, needle] of lists) {
    const response = await other("GET", path);
    check(`un autre propriétaire ne voit pas ${label} d'un tiers`,
      [200, 403].includes(response.status) && !(response.text || "").includes(needle), response);
  }
  for (const [label, path, field] of [
    ["propriétés", "/api/properties/stats", "total"],
    ["locataires", "/api/tenants/summary", "total"],
    ["baux", "/api/leases/stats", "total"],
  ]) {
    const response = await other("GET", path);
    check(`ses statistiques de ${label} sont à zéro`, response.status === 200 && response.data?.[field] === 0, response);
  }
  const otherBoard = await other("GET", "/api/dashboard/overview");
  check("son tableau de bord ne compte aucune propriété ni locataire",
    otherBoard.data?.overview?.totalProperties === 0 && otherBoard.data?.overview?.totalTenants === 0, otherBoard);
  // Carte résidentielle de la vue des secteurs : mêmes règles d'étanchéité que le tableau de bord d'origine.
  const otherSectors = await other("GET", "/api/sectors/overview");
  check("la vue des secteurs d'un propriétaire sans propriété ne contient rien d'un tiers",
    otherSectors.status === 200 && otherSectors.data?.residential === null && (otherSectors.data?.sectors ?? []).length === 0 && !(otherSectors.text || "").includes(propertyName), otherSectors);
  const ownerSectors = await owner("GET", "/api/sectors/overview");
  const card = ownerSectors.data?.residential;
  // Recomptage à partir de la liste de ses propres propriétés (déjà filtrée par propriétaire) : mêmes règles que l'ancien tableau de bord.
  const ownList = await owner("GET", "/api/properties?limit=100");
  const own = Array.isArray(ownList.data) ? ownList.data : [];
  const ownUnits = own.reduce((total, p) => total + (p.isMultiUnit ? (p.units?.length || p.totalUnits || 1) : 1), 0);
  const ownOccupied = own.flatMap((p) => p.units ?? []).filter((unit) => unit.status === "occupied");
  const ownRentCents = ownOccupied.reduce((total, unit) => total + Math.round((unit.rentAmount || 0) * 100), 0);
  check("la carte résidentielle du propriétaire reprend exactement ses propres propriétés, logements, occupation et loyers",
    Boolean(card) && own.length >= 1 && card.properties === own.length && card.units === ownUnits && card.occupiedUnits === ownOccupied.length && card.inPlaceMonthlyCents === ownRentCents,
    ownerSectors);
  // Concordance avec l'ancien tableau de bord quand la base sait l'agréger (la base de test locale FerretDB ne gère pas $cond).
  const ownerBoard = await owner("GET", "/api/dashboard/overview");
  if (ownerBoard.status === 200) {
    check("la carte résidentielle concorde avec le tableau de bord d'origine",
      card.properties === ownerBoard.data?.overview?.totalProperties && card.units === ownerBoard.data?.overview?.totalUnits && card.occupiedUnits === ownerBoard.data?.overview?.occupiedUnits, ownerSectors);
  } else {
    note("tableau de bord d'origine non agrégeable sur cette base de test : concordance vérifiée seulement par recomptage");
  }
  const adminSectors = await admin("GET", "/api/sectors/overview");
  check("l'administrateur voit au moins autant que ce propriétaire", Boolean(adminSectors.data?.residential) && adminSectors.data.residential.properties >= (card?.properties ?? 0), adminSectors);

  // Accès direct par identifiant : refusé, jamais un contenu.
  for (const [label, path] of [
    ["la propriété", `/api/properties/${propertyId}`],
    ["le bail", `/api/leases/${leaseId}`],
    ["la facture", `/api/invoices/${invoiceId}`],
    ["le locataire", `/api/tenants/${tenantId}`],
    ["le profil du locataire", `/api/users/${tenantId}`],
    ["la candidature", `/api/applications/${applicationId}`],
  ]) {
    const response = await other("GET", path);
    check(`l'accès direct à ${label} d'un tiers est refusé`, [403, 404].includes(response.status), response);
  }

  // Écritures sur les données d'un tiers : refusées.
  const attempts = [
    ["modifier la propriété", "PUT", `/api/properties/${propertyId}`, { name: "Piratée" }],
    ["supprimer la propriété", "DELETE", `/api/properties/${propertyId}`, undefined],
    ["créer une facture sur sa propriété", "POST", "/api/invoices", {
      tenantId, propertyId, unitId, leaseId, category: "rent",
      issueDate: `${day(0)}T12:00:00.000Z`, dueDate: `${day(10)}T12:00:00.000Z`,
      lineItems: [{ description: "Loyer", amount: 1, type: "rent", quantity: 1, unitPrice: 1 }],
      subtotal: 1, totalAmount: 1 }],
    ["lancer le paiement de sa facture", "POST", `/api/invoices/${invoiceId}/checkout-session`, { amount: 1 }],
    ["enregistrer un paiement pour son locataire", "POST", "/api/payments/record",
      { tenantId, leaseId, amount: 1, paymentMethod: "cash" }],
    ["décider de sa candidature", "POST", `/api/applications/${applicationId}/owner-decision`, { decision: "rejected" }],
    ["mettre fin à son bail", "POST", `/api/leases/${leaseId}/terminate`, { reason: "test" }],
    ["lancer les frais de retard sur sa propriété", "POST", "/api/invoices/late-fees", { propertyId, dryRun: true }],
    ["payer sa facture par un fournisseur", "POST", `/api/invoices/${extraId}/pay`, { provider: "sandbox", amount: 1 }],
    ["confirmer un paiement de sa facture", "POST", `/api/invoices/${extraId}/pay/confirm`,
      { provider: "sandbox", reference: retryReference, payload: { outcome: "success" } }],
  ];
  for (const [label, method, path, body] of attempts) {
    const response = await other(method, path, body);
    check(`un autre propriétaire ne peut pas ${label}`, [403, 404].includes(response.status), response);
  }
  const intact = await owner("GET", `/api/properties/${propertyId}`);
  check("la propriété du premier propriétaire est intacte", (intact.text || "").includes(propertyName), intact);

  // Les zones « société » restent fermées aux propriétaires.
  for (const [label, path] of [
    ["les demandes du site public", "/api/inquiries"],
    ["l'historique d'audit", "/api/audit"],
    ["l'administration", "/api/admin/dashboard"],
  ]) {
    check(`${label} sont fermées aux propriétaires`, (await other("GET", path)).status === 403);
  }

  // Écrans financiers : ouverts aux propriétaires, chacun ne voit que ses propres biens.
  const expenseText = `Toiture ${randomBytes(3).toString("hex")}`;
  const expense = await owner("POST", "/api/accounting/expenses", {
    category: "repair", description: expenseText, amount: 1234.56, date: day(-2), propertyId, status: "paid" });
  ok("le premier propriétaire enregistre une dépense sur sa propriété", expense);
  const expenseId = idOf(expense.data?.expense ?? expense.data);
  const ownExpenses = await owner("GET", "/api/accounting/expenses");
  check("il retrouve sa dépense dans la comptabilité", (ownExpenses.text || "").includes(expenseText), ownExpenses);
  const ownOverview = await owner("GET", "/api/financial-performance/overview");
  check("ses analyses financières portent sur sa propriété",
    ownOverview.status === 200 && (ownOverview.text || "").includes(propertyId), ownOverview);
  const ownScope = await owner("GET", "/api/financial-performance/properties");
  check("la liste des propriétés financières contient la sienne",
    ownScope.status === 200 && (ownScope.text || "").includes(propertyId), ownScope);

  const financeLists = [
    ["les dépenses", "/api/accounting/expenses?includeSummary=true"],
    ["les revenus", "/api/accounting/revenues"],
    ["les transactions comptables", "/api/accounting/transactions"],
    ["la performance financière", "/api/financial-performance/overview"],
    ["les propriétés financières", "/api/financial-performance/properties"],
    ["les rapports de performance", "/api/financial-performance/reports?report=noi"],
    ["l'exportation comptable", "/api/financial-performance/export"],
    ["le rapport revenus et dépenses", "/api/reports/financial?type=income-expense"],
    ["le rapport des loyers", "/api/reports/financial?type=rent-roll"],
    ["le rapport de perception", "/api/reports/financial?type=collections"],
    ["les budgets", "/api/financial-performance/budgets"],
    ["les hypothèques", "/api/financial-performance/mortgages"],
    ["les projets de capital", "/api/financial-performance/capital-projects"],
    ["les fournisseurs", "/api/financial-performance/vendors"],
  ];
  for (const [label, path] of financeLists) {
    const response = await other("GET", path);
    check(`un autre propriétaire ne voit pas ${label} d'un tiers`,
      [200, 403, 404].includes(response.status)
        && !(response.text || "").includes(expenseText)
        && !(response.text || "").includes(propertyName)
        && !(response.text || "").includes(propertyId), response);
  }
  for (const [label, path] of [
    ["les dépenses de sa propriété", `/api/accounting/expenses?propertyId=${propertyId}`],
    ["la performance financière de sa propriété", `/api/financial-performance/overview?propertyId=${propertyId}`],
    ["l'exportation comptable de sa propriété", `/api/financial-performance/export?propertyId=${propertyId}`],
    ["les transactions comptables de sa propriété", `/api/accounting/transactions?propertyId=${propertyId}`],
    ["les transactions financières de sa propriété", `/api/financial-performance/transactions?propertyId=${propertyId}`],
    ["le rapport revenus et dépenses de sa propriété", `/api/reports/financial?type=income-expense&propertyId=${propertyId}`],
    ["sa dépense", `/api/accounting/expenses/${expenseId}`],
  ]) {
    const response = await other("GET", path);
    check(`un autre propriétaire ne peut pas consulter ${label}`, [403, 404].includes(response.status), response);
  }
  for (const [label, method, path, body] of [
    ["ajouter une dépense à sa propriété", "POST", "/api/accounting/expenses",
      { category: "repair", description: "Intrusion", amount: 1, date: day(0), propertyId }],
    ["modifier sa dépense", "PUT", `/api/accounting/expenses/${expenseId}`, { amount: 1 }],
    ["supprimer sa dépense", "DELETE", `/api/accounting/expenses/${expenseId}`, undefined],
    ["créer une catégorie financière pour toute l'entreprise", "POST", "/api/financial-performance/categories",
      { name: "Intrusion", code: "INTRUSION" }],
    ["modifier les réglages financiers de l'entreprise", "PUT", "/api/financial-performance/settings",
      { baseCurrency: "USD", timezone: "UTC", taxTrackingEnabled: false, taxMode: "actual" }],
    ["importer des taux de change", "POST", "/api/financial-performance/exchange-rates", { rates: [] }],
    ["générer les écritures récurrentes de l'entreprise", "POST", "/api/financial-performance/recurring/generate", {}],
  ]) {
    const response = await other(method, path, body);
    check(`un autre propriétaire ne peut pas ${label}`, [403, 404].includes(response.status), response);
  }
  const expenseAfter = await owner("GET", "/api/accounting/expenses");
  check("la dépense du premier propriétaire est intacte", (expenseAfter.text || "").includes(expenseText), expenseAfter);
  const adminExpenses = await admin("GET", "/api/accounting/expenses?limit=100");
  check("l'administrateur voit toujours les dépenses de tous", (adminExpenses.text || "").includes(expenseText), adminExpenses);

  // Son propre inventaire : il voit le sien, personne d'autre ne le voit.
  const paulName = `Maison de Paul ${randomBytes(3).toString("hex")}`;
  const paulProperty = await other("POST", "/api/properties", {
    name: paulName, description: "Maison de ville familiale avec cour arrière et stationnement privé.",
    type: "apartment", status: "available",
    address: { street: "88 avenue du Parc", city: "Montreal", state: "QC", zipCode: "H2V 4E7", country: "Canada" },
    isMultiUnit: false, bedrooms: 2, bathrooms: 1, squareFootage: 800, rentAmount: 1500, securityDeposit: 0,
    units: [{ unitNumber: "1", unitType: "apartment", bedrooms: 2, bathrooms: 1, squareFootage: 800,
      rentAmount: 1500, securityDeposit: 0, status: "available", images: [] }],
    amenities: [], images: [], attachments: [], laundry: "none", furnished: false, leaseTerm: "twelve_months_plus",
  });
  ok("l'autre propriétaire crée sa propre propriété", paulProperty);
  const paulPropertyId = idOf(paulProperty.data?.property ?? paulProperty.data);
  const paulList = await other("GET", "/api/properties");
  check("il retrouve sa propriété et seulement la sienne",
    (paulList.text || "").includes(paulName) && !(paulList.text || "").includes(propertyName), paulList);
  const ownerAfter = await owner("GET", "/api/properties");
  check("le premier propriétaire ne voit pas la propriété de l'autre",
    (ownerAfter.text || "").includes(propertyName) && !(ownerAfter.text || "").includes(paulName), ownerAfter);
  const adminAfter = await admin("GET", "/api/properties?limit=100");
  check("l'administrateur voit les propriétés des deux propriétaires",
    (adminAfter.text || "").includes(propertyName) && (adminAfter.text || "").includes(paulName), adminAfter);
  const adminLeases = await admin("GET", "/api/leases");
  check("l'administrateur voit toujours tous les baux", (adminLeases.text || "").includes(leaseId), adminLeases);
  const adminTenants = await admin("GET", "/api/tenants");
  check("l'administrateur voit toujours tous les locataires", (adminTenants.text || "").includes(tenantEmail), adminTenants);

  // Portefeuille unifié (lecture) : mêmes règles d'isolation que les écrans d'origine.
  const portfolio = async (who, view) => (await who("GET", `/api/portfolio/${view}?limit=200`));
  const rows = (response) => response.data?.items ?? [];
  const pOwnerProps = await portfolio(owner, "properties");
  check("portefeuille : le propriétaire voit sa propriété (résidentiel d'origine) et pas celle de l'autre",
    pOwnerProps.status === 200 && rows(pOwnerProps).some((r) => r.name === propertyName && r.source === "residential" && r.sector === "residential" && r.href === `/dashboard/properties/${propertyId}`)
      && !rows(pOwnerProps).some((r) => r.name === paulName), pOwnerProps);
  const pOtherProps = await portfolio(other, "properties");
  check("portefeuille : l'autre propriétaire voit la sienne et pas celle du premier",
    pOtherProps.status === 200 && rows(pOtherProps).some((r) => r.name === paulName) && !rows(pOtherProps).some((r) => r.name === propertyName), pOtherProps);
  const pAdminProps = await portfolio(admin, "properties");
  check("portefeuille : l'administrateur voit les propriétés des deux", rows(pAdminProps).some((r) => r.name === propertyName) && rows(pAdminProps).some((r) => r.name === paulName), pAdminProps);
  const pOwnerOcc = await portfolio(owner, "occupants");
  check("portefeuille : le propriétaire voit son locataire, avec son rôle et sa propriété",
    rows(pOwnerOcc).some((r) => r.id === tenantId && r.role?.fr === "Locataire" && r.role?.en === "Tenant" && r.propertyName === propertyName), pOwnerOcc);
  const pOwnerLeases = await portfolio(owner, "agreements");
  check("portefeuille : le bail apparaît comme entente, avec un loyer en cents entiers",
    rows(pOwnerLeases).some((r) => r.id === leaseId && r.propertyName === propertyName && r.type?.fr === "Bail" && Number.isInteger(r.rateCents) && r.rateCents > 0), pOwnerLeases);
  const pOwnerCharges = await portfolio(owner, "charges");
  check("portefeuille : la facture payée apparaît comme frais payé, en cents entiers",
    rows(pOwnerCharges).some((r) => r.id === invoiceId && r.status === "paid" && Number.isInteger(r.amountCents) && r.amountCents > 0 && r.paidCents === r.amountCents), pOwnerCharges);
  for (const view of ["occupants", "agreements", "charges"]) {
    const theirs = await portfolio(other, view);
    check(`portefeuille (${view}) : l'autre propriétaire ne reçoit rien du premier`,
      theirs.status === 200 && !(theirs.text || "").includes(leaseId) && !(theirs.text || "").includes(tenantEmail) && !rows(theirs).some((r) => r.id === tenantId || r.id === invoiceId), theirs);
    const tenantView = await portfolio(tenant, view);
    check(`portefeuille (${view}) : le locataire n'y voit rien (c'est un outil de gestion)`, tenantView.status === 200 && rows(tenantView).length === 0, tenantView);
  }
  const tenantProps = await portfolio(tenant, "properties");
  check("portefeuille (properties) : le locataire n'y voit aucune propriété", tenantProps.status === 200 && rows(tenantProps).length === 0, tenantProps);
  check("portefeuille : sans session, l'accès est refusé", (await anonymous("GET", "/api/portfolio/properties")).status === 401);

  // Un propriétaire ne peut ni s'approuver lui-même ni s'attribuer la propriété d'un autre.
  const oliviaId = String(property?.ownerId?._id ?? property?.ownerId);
  await other("PUT", `/api/properties/${paulPropertyId}`, { approvalStatus: "approved", ownerId: oliviaId });
  const paulCheck = await admin("GET", "/api/approvals");
  check("la propriété de l'autre propriétaire reste en attente malgré une tentative d'auto-approbation",
    (paulCheck.data?.properties ?? []).some((p) => idOf(p) === paulPropertyId), paulCheck);
  const paulView = await other("GET", `/api/properties/${paulPropertyId}`);
  check("il ne peut pas la céder au premier propriétaire en modifiant ownerId",
    (paulView.text || "").includes(otherEmail) && !(paulView.text || "").includes(ownerEmail), paulView);
  const stolen = await other("POST", "/api/properties", {
    name: `Vol ${randomBytes(2).toString("hex")}`, description: "Tentative d'attribution à un autre propriétaire.",
    type: "apartment", status: "available", ownerId: oliviaId,
    address: { street: "1 rue Test", city: "Montreal", state: "QC", zipCode: "H2V 4E7", country: "Canada" },
    isMultiUnit: false, bedrooms: 1, bathrooms: 1, squareFootage: 500, rentAmount: 1000, securityDeposit: 0,
    units: [{ unitNumber: "1", unitType: "apartment", bedrooms: 1, bathrooms: 1, squareFootage: 500,
      rentAmount: 1000, securityDeposit: 0, status: "available", images: [] }],
    amenities: [], images: [], attachments: [], laundry: "none", furnished: false, leaseTerm: "twelve_months_plus",
  });
  const stolenId = idOf(stolen.data?.property ?? stolen.data);
  const stolenView = stolenId ? await other("GET", `/api/properties/${stolenId}`) : null;
  check("créer une propriété avec le ownerId d'un autre la garde à l'utilisateur connecté",
    stolen.status >= 400 || ((stolenView?.text || "").includes(otherEmail) && !(stolenView?.text || "").includes(ownerEmail)), stolen);

  console.log("10. Règles du Québec (aucun dépôt, aucun frais de retard, consentement)");
  const approvalQueue = await admin("GET", "/api/approvals");
  check("aucun compte n'a été créé sans consentement",
    approvalQueue.status === 200 && !(approvalQueue.text || "").includes("sans-consentement@journey.example"), approvalQueue);

  const depositName = `Dépôt interdit ${randomBytes(3).toString("hex")}`;
  const depositProperty = await other("POST", "/api/properties", {
    name: depositName, description: "Propriété créée avec un dépôt de garantie, qui doit être ramené à zéro.",
    type: "apartment", status: "available",
    address: { street: "12 rue Test", city: "Montreal", state: "QC", zipCode: "H2V 4E7", country: "Canada" },
    isMultiUnit: false, bedrooms: 1, bathrooms: 1, squareFootage: 600, rentAmount: 1200, securityDeposit: 1500,
    units: [{ unitNumber: "1", unitType: "apartment", bedrooms: 1, bathrooms: 1, squareFootage: 600,
      rentAmount: 1200, securityDeposit: 1500, status: "available", images: [] }],
    amenities: [], images: [], attachments: [], laundry: "none", furnished: false, leaseTerm: "twelve_months_plus",
  });
  ok("une propriété créée avec un dépôt de 1500 $ est acceptée", depositProperty);
  const depositPropertyId = idOf(depositProperty.data?.property ?? depositProperty.data);
  const depositView = await other("GET", `/api/properties/${depositPropertyId}`);
  check("le dépôt de garantie est enregistré à zéro",
    !/"securityDeposit":\s*1500/.test(depositView.text || "") && /"securityDeposit":\s*0/.test(depositView.text || ""), depositView);

  const lateFee = await owner("PUT", "/api/invoices/late-fees", { invoiceId, lateFeeAmount: 50, reason: "essai" });
  check("des frais de retard manuels sont refusés", lateFee.status === 409, lateFee);
  const depositTracker = await owner("POST", "/api/security-deposits", { leaseId });
  check("aucun nouveau suivi de dépôt ne peut être créé", depositTracker.status === 409, depositTracker);

  const termsUpdate = await owner("PUT", `/api/leases/${leaseId}`, {
    terms: { securityDeposit: 1500, lateFee: 50, petDeposit: 300,
      paymentConfig: { lateFeeConfig: { enabled: true, gracePeriodDays: 5, feeType: "fixed", feeAmount: 50 } } } });
  if (termsUpdate.status >= 200 && termsUpdate.status < 300) {
    const leaseAfter = await owner("GET", `/api/leases/${leaseId}`);
    const termsText = leaseAfter.text || "";
    check("un bail modifié avec dépôt et frais de retard les garde à zéro",
      !/"securityDeposit":\s*1500/.test(termsText) && !/"lateFee":\s*50/.test(termsText) && !/"petDeposit":\s*300/.test(termsText), leaseAfter);
  } else {
    note(`modification du bail refusée (${termsUpdate.status}) : la vérification des montants à zéro est couverte par les tests unitaires`);
  }

  const privacyPage = await client()("GET", "/privacy-policy");
  check("la politique de confidentialité est publiée en français",
    privacyPage.status === 200 && /Politique de confidentialité/.test(privacyPage.text || "") && /renseignements personnels/.test(privacyPage.text || ""), privacyPage);
  const termsPage = await client()("GET", "/terms-of-service");
  check("les conditions d'utilisation sont publiées en français",
    termsPage.status === 200 && /Conditions d(?:'|&#x27;|&#39;)utilisation/.test(termsPage.text || ""), termsPage);

  // Les comptes et la propriété servent au deuxième script (scripts/e2e-no-marketplace.mjs, vitrine éteinte).
  if (process.env.JOURNEY_STATE_FILE) {
    writeFileSync(process.env.JOURNEY_STATE_FILE, JSON.stringify({
      password, adminEmail: "admin@journey.example", ownerEmail, otherEmail, propertyId, unitId,
    }));
  }

  console.log(`\n${passes} réussies, ${failures} échecs`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
