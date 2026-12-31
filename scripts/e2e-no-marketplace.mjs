import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * Vérifie le comportement quand la vitrine publique est ÉTEINTE (MARKETPLACE_ENABLED absent ou false),
 * qui est le réglage par défaut : pages d'annonces et candidature fermées, rien à approuver pour
 * l'administrateur, et le propriétaire travaille quand même (il invite un locataire, puis établit le bail).
 *
 * À lancer APRÈS scripts/e2e-journey.mjs, contre un deuxième serveur qui partage les mêmes bases mais
 * démarré SANS MARKETPLACE_ENABLED. Le parcours écrit ses comptes dans JOURNEY_STATE_FILE.
 *
 *   JOURNEY_STATE_FILE=/tmp/journey-state.json MAIL_SINK_FILE=/tmp/mails.jsonl \
 *   BASE_URL=http://localhost:3002 node scripts/e2e-no-marketplace.mjs
 *
 * Ne jamais le pointer vers une vraie installation : il crée des comptes et des propriétés.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3002";
const STATE_FILE = process.env.JOURNEY_STATE_FILE;
if (!STATE_FILE || !existsSync(STATE_FILE)) throw new Error("JOURNEY_STATE_FILE (écrit par e2e-journey.mjs) est requis");
const state = JSON.parse(readFileSync(STATE_FILE, "utf8"));
const MAIL_FILE = process.env.MAIL_SINK_FILE;
const WITH_MAIL = Boolean(MAIL_FILE);

let passes = 0;
let failures = 0;

function client(extraHeaders = {}) {
  const jar = new Map();
  return async function call(method, path, body, headers = {}) {
    const response = await fetch(BASE + path, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
      headers: {
        Origin: BASE,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...extraHeaders,
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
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
    return { status: response.status, json, data: json?.data ?? json, text, location: response.headers.get("location") || "" };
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
const redirectsToSignIn = (response) => response.status >= 300 && response.status < 400 && /\/auth\/signin/.test(response.location);

// Chaque connexion part d'une adresse différente : la limite de tentatives de connexion est par adresse.
let nextAddress = 100;
async function signIn(email) {
  const session = client({ "X-Forwarded-For": `203.0.113.${nextAddress++}` });
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: state.password });
  return { session, response };
}

function mails() {
  if (!WITH_MAIL || !existsSync(MAIL_FILE)) return [];
  return readFileSync(MAIL_FILE, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

async function waitForMail(test, seconds = 20) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    const found = mails().find(test);
    if (found) return found;
    await sleep(500);
  }
  return null;
}

async function main() {
  // Une autre adresse que celle du parcours principal : les limites de requêtes par adresse ne se partagent pas.
  const anonymous = client({ "X-Forwarded-For": "203.0.113.88" });

  console.log("A. La vitrine est fermée pour les visiteurs");
  const status = await anonymous("GET", "/api/marketplace/status");
  check("l'état annoncé est « éteinte »", status.status === 200 && status.data?.enabled === false, status);
  for (const path of [
    "/properties",
    `/properties/${state.propertyId}`,
    `/properties/${state.propertyId}/units/${state.unitId}`,
    `/properties/${state.propertyId}/units/${state.unitId}/checkout`,
  ]) {
    const page = await anonymous("GET", path);
    check(`${path.replace(state.propertyId, ":id").replace(state.unitId, ":unit")} renvoie vers la connexion`, redirectsToSignIn(page), page);
  }
  const apply = await anonymous("POST", "/api/checkout", { propertyId: state.propertyId, unitId: state.unitId });
  check("la candidature en ligne répond 404", apply.status === 404, apply);

  const home = await anonymous("GET", "/");
  check("la page d'accueil s'affiche", home.status === 200, home);
  check("la page d'accueil n'a plus de lien vers les annonces",
    !/href="\/properties/.test(home.text) && !/Browse rentals/.test(home.text) && !/Parcourir les logements/.test(home.text), home);
  // La langue par défaut est le français (Charte de la langue française) ; l'anglais s'obtient avec le cookie du sélecteur.
  check("la page d'accueil est en français par défaut", /<html lang="fr"/.test(home.text)
    && /Une plateforme\. Tous vos immeubles\./.test(home.text) && !/One platform\. Every property\./.test(home.text), home);
  const homeEn = await anonymous("GET", "/", undefined, { Cookie: "bendo-lang=en" });
  check("la page d'accueil passe en anglais avec le sélecteur de langue",
    /<html lang="en"/.test(homeEn.text) && /One platform\. Every property\./.test(homeEn.text)
      && !/Une plateforme\. Tous vos immeubles\./.test(homeEn.text), homeEn);
  check("le sélecteur FR | EN est présent sur la page d'accueil", /aria-pressed/.test(home.text) && /lang="en"/.test(home.text), home);
  const signup = await anonymous("GET", "/auth/signup");
  check("l'inscription ne propose que le compte propriétaire",
    signup.status === 200 && /Propriétaire ou gestionnaire immobilier/.test(signup.text)
      && !/Parcourir les logements/.test(signup.text) && !/Agent de location/.test(signup.text)
      && /Votre propriétaire vous invite par courriel/.test(signup.text), signup);
  const signupEn = await anonymous("GET", "/auth/signup", undefined, { Cookie: "bendo-lang=en" });
  check("l'inscription existe aussi en anglais",
    signupEn.status === 200 && /Landlord or Property Manager/.test(signupEn.text)
      && !/Browse rentals/.test(signupEn.text) && !/Leasing Agent/.test(signupEn.text)
      && /Your landlord invites you by email/.test(signupEn.text), signupEn);
  const signinEn = await anonymous("GET", "/auth/signin", undefined, { Cookie: "bendo-lang=en" });
  const signinFr = await anonymous("GET", "/auth/signin");
  check("la connexion est en français par défaut et en anglais avec le cookie",
    signinFr.status === 200 && signinEn.status === 200 && /<html lang="fr"/.test(signinFr.text) && /<html lang="en"/.test(signinEn.text)
      && /Mot de passe/.test(signinFr.text) && /Password/.test(signinEn.text), signinFr);
  const privacyFr = await anonymous("GET", "/privacy-policy");
  const privacyEn = await anonymous("GET", "/privacy-policy", undefined, { Cookie: "bendo-lang=en" });
  check("la politique de confidentialité est en français par défaut et a une version anglaise de courtoisie",
    privacyFr.status === 200 && /Politique de confidentialité/.test(privacyFr.text) && !/Courtesy translation/.test(privacyFr.text)
      && privacyEn.status === 200 && /Privacy Policy/.test(privacyEn.text) && /Courtesy translation: the French version prevails/.test(privacyEn.text), privacyEn);
  const contact = await anonymous("GET", "/contact");
  check("la page de contact n'affiche plus de faux numéro ni de fausse adresse",
    contact.status === 200 && !/555/.test(contact.text) && !/Harbor St/.test(contact.text), contact);

  console.log("B. Le propriétaire crée une propriété : l'administrateur n'a rien à approuver");
  const { session: owner, response: ownerIn } = await signIn(state.ownerEmail);
  ok("le propriétaire se connecte", ownerIn);
  const { session: admin, response: adminIn } = await signIn(state.adminEmail);
  ok("l'administrateur se connecte", adminIn);

  const propertyName = `Sans vitrine ${randomBytes(3).toString("hex")}`;
  const created = await owner("POST", "/api/properties", {
    name: propertyName,
    description: "Propriété créée alors que la vitrine publique est éteinte.",
    type: "apartment", status: "available",
    address: { street: "55 rue Beaubien", city: "Montreal", state: "QC", zipCode: "H2S 1R4", country: "Canada" },
    isMultiUnit: false, bedrooms: 2, bathrooms: 1, squareFootage: 780, rentAmount: 1400, securityDeposit: 0,
    units: [{ unitNumber: "1", unitType: "apartment", bedrooms: 2, bathrooms: 1, squareFootage: 780,
      rentAmount: 1400, securityDeposit: 0, status: "available", images: [] }],
    amenities: [], images: [], attachments: [], laundry: "none", furnished: false, leaseTerm: "twelve_months_plus",
  });
  ok("le propriétaire crée la propriété", created);
  const property = created.data?.property ?? created.data;
  const propertyId = idOf(property);
  const unitId = idOf(property?.units?.[0]);

  if (WITH_MAIL) {
    await sleep(6000);
    check("l'administrateur ne reçoit aucun courriel « propriété à approuver »",
      !mails().some((m) => m.to.includes(state.adminEmail) && m.text.includes(propertyName)));
  } else {
    note("courriel ignoré (pas de boîte de test)");
  }
  const queue = await admin("GET", "/api/approvals");
  check("la file d'approbation ne contient aucune propriété",
    queue.status === 200 && (queue.data?.properties ?? []).length === 0 && queue.data?.counts?.properties === 0, queue);
  const counts = await admin("GET", "/api/sidebar/counts");
  check("le compteur d'approbations de l'administrateur est à zéro", counts.status === 200 && counts.data?.approvals === 0, counts);
  const view = await owner("GET", `/api/properties/${propertyId}`);
  check("la propriété reste « en attente » en arrière-plan (rien ne devient public si on rallume)",
    /"approvalStatus":\s*"pending"/.test(view.text || ""), view);

  console.log("C. Sans vitrine, le propriétaire invite son locataire et établit le bail");
  const tenantEmail = `invite-${randomBytes(3).toString("hex")}@journey.example`;
  const invite = await owner("POST", "/api/tenants/invite", { email: tenantEmail, firstName: "Inès", lastName: "Invitée", phone: "+15142345611" });
  ok("le propriétaire invite un locataire par courriel", invite);
  const invitation = await waitForMail((m) => m.to.includes(tenantEmail));
  check("le locataire reçoit son invitation", Boolean(invitation) || !WITH_MAIL);
  const token = (invitation?.text || invitation?.html || "").match(/setup-password\?token=([A-Za-z0-9_-]+)/)?.[1];
  if (!token) {
    note("jeton d'invitation introuvable : fin des vérifications de cette section");
  } else {
    const setup = await client({ "X-Forwarded-For": "203.0.113.89" })("POST", "/api/auth/setup-password",
      { token, password: state.password, confirmPassword: state.password });
    ok("le locataire choisit son mot de passe", setup);
    const { session: tenant, response: tenantIn } = await signIn(tenantEmail);
    ok("le locataire se connecte", tenantIn);
    const tenantId = tenantIn.json?.user?.id;

    const ownerTenants = await owner("GET", "/api/tenants");
    check("le locataire invité apparaît dans la liste de son propriétaire", (ownerTenants.text || "").includes(tenantEmail), ownerTenants);
    const { session: other, response: otherIn } = await signIn(state.otherEmail);
    ok("un autre propriétaire se connecte", otherIn);
    const otherTenants = await other("GET", "/api/tenants");
    check("le locataire invité reste invisible pour un autre propriétaire", !(otherTenants.text || "").includes(tenantEmail), otherTenants);

    const lease = await owner("POST", "/api/leases", {
      propertyId, unitId, tenantId,
      startDate: day(0), endDate: day(365),
      terms: { rentAmount: 1400, securityDeposit: 0, lateFee: 0, utilities: [], restrictions: [] },
    });
    ok("le propriétaire établit le bail", lease);
    const leaseId = idOf(lease.data?.lease ?? lease.data);
    check("le bail a un identifiant", Boolean(leaseId), lease);
    const ownerLeases = await owner("GET", "/api/leases");
    check("le bail apparaît chez le propriétaire", (ownerLeases.text || "").includes(leaseId), ownerLeases);
    const tenantLeases = await tenant("GET", "/api/leases");
    check("le bail apparaît chez le locataire invité", (tenantLeases.text || "").includes(leaseId), tenantLeases);
  }

  console.log(`\n${passes} réussies, ${failures} échecs`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
