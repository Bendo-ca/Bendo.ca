import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * Vérifie le portail de l'occupant (étape 4) contre un serveur démarré avec RESIDENTIAL_ENGINE_ENABLED=true et les
 * paiements simulés : invitation d'un occupant d'un secteur du moteur, création de son compte, rattachement d'un compte
 * existant à une deuxième fiche (autre secteur, autre entreprise), étanchéité entre occupants et entre entreprises,
 * paiement simulé (une seule fois, même en requêtes simultanées), fiches copiées du résidentiel d'origine ni visibles
 * ni payables ici (elles restent payables dans les écrans d'origine : jamais de double paiement).
 *
 * À lancer APRÈS scripts/e2e-journey.mjs (compte administrateur) et, pour la partie « fiches copiées », après
 * scripts/e2e-copy-residential.mjs (phase prepare + copie réelle).
 *
 *   JOURNEY_STATE_FILE=/tmp/journey-state.json MAIL_SINK_FILE=/tmp/mails.jsonl COPY_STATE_FILE=/tmp/copy-state.json \
 *   BASE_URL=http://localhost:3003 node scripts/e2e-portal.mjs
 *
 * Ne jamais le pointer vers une vraie installation : il crée des comptes, des organisations et des données.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3003";
const STATE_FILE = process.env.JOURNEY_STATE_FILE;
const MAIL_FILE = process.env.MAIL_SINK_FILE;
const COPY_STATE_FILE = process.env.COPY_STATE_FILE;
const PORTAL_STATE_FILE = process.env.PORTAL_STATE_FILE || "/tmp/portal-state.json";
// Avec une vraie base MongoDB (CI, production), une mise à jour conditionnelle d'un document est atomique : un seul paiement
// simultané passe. Une base de substitution locale (FerretDB) ne le garantit pas : E2E_ATOMIC_DB=1 n'est mis que là où la base est MongoDB.
const ATOMIC_DB = process.env.E2E_ATOMIC_DB === "1";
if (!STATE_FILE || !existsSync(STATE_FILE)) throw new Error("JOURNEY_STATE_FILE (écrit par e2e-journey.mjs) est requis");
if (!MAIL_FILE) throw new Error("MAIL_SINK_FILE (boîte de test) est requis : les invitations passent par courriel");
const state = JSON.parse(readFileSync(STATE_FILE, "utf8"));
const copyState = COPY_STATE_FILE && existsSync(COPY_STATE_FILE) ? JSON.parse(readFileSync(COPY_STATE_FILE, "utf8")) : null;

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
    return { status: response.status, json, data: json?.data ?? json, text, error: json?.error, message: json?.message, pagination: json?.pagination };
  };
}

function check(label, condition, response) {
  if (condition) {
    passes++;
    console.log(`  ok    ${label}`);
    return true;
  }
  failures++;
  const detail = response ? ` -> ${response.status} ${response.error || ""} ${response.message || response.text?.slice(0, 260)}` : "";
  console.log(`  FAIL  ${label}${detail}`);
  return false;
}
const ok = (label, response) => check(label, response.status >= 200 && response.status < 300, response);
const status = (label, response, expected, code) =>
  check(`${label} (${expected}${code ? ` ${code}` : ""})`, response.status === expected && (!code || response.error === code), response);
const idOf = (value) => value?.id || value?._id;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextAddress = 30;
async function signIn(email) {
  const session = client({ "X-Forwarded-For": `198.51.100.${nextAddress++}` });
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: state.password });
  return { session, response };
}

function mails() {
  if (!existsSync(MAIL_FILE)) return [];
  return readFileSync(MAIL_FILE, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
async function waitForMail(test, seconds = 25) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    const found = mails().filter(test).at(-1);
    if (found) return found;
    await sleep(500);
  }
  return null;
}
const tokenIn = (mail, pattern) => (mail?.text || "").match(pattern)?.[1];

const run = Date.now().toString(36);
const LAST = `Portail${run}`;
const SENIOR = "/api/sectors/senior_living";
const COMMERCIAL = "/api/sectors/commercial";
const RESIDENTIAL = "/api/sectors/residential";

async function main() {
  console.log("0. Comptes de test");
  const { session: admin, response: adminIn } = await signIn(state.adminEmail);
  ok("l'administrateur se connecte", adminIn);
  const people = {
    dora: { email: `portail-dora-${run}@journey.example`, first: "Dora" },
    eric: { email: `portail-eric-${run}@journey.example`, first: "Éric" },
  };
  for (const person of Object.values(people)) {
    ok(`création du compte propriétaire ${person.first}`, await admin("POST", "/api/users", { firstName: person.first, lastName: LAST, email: person.email, password: state.password, role: "manager" }));
  }
  const { session: dora, response: doraIn } = await signIn(people.dora.email);
  const { session: eric, response: ericIn } = await signIn(people.eric.email);
  ok("Dora se connecte", doraIn);
  ok("Éric se connecte", ericIn);

  console.log("1. Deux entreprises, deux secteurs");
  const doraWs = await dora("GET", "/api/workspace");
  const orgDora = doraWs.data?.organizations?.[0]?.organizationId;
  check("Dora a son organisation automatique", Boolean(orgDora), doraWs);
  status("Dora ouvre les résidences pour aînés", await dora("POST", "/api/workspace", { action: "add-sector", organizationId: orgDora, sector: "senior_living" }), 201);
  ok("Éric crée son entreprise commerciale", await eric("POST", "/api/workspace", { action: "create", name: `Groupe Éric ${run}`, sectors: ["commercial"] }));

  const seniorProp = idOf((await dora("POST", `${SENIOR}/properties`, { name: `Résidence Portail ${run}`, address: undefined, city: "Laval", attributes: {} })).data);
  const suiteJ = idOf((await dora("POST", `${SENIOR}/spaces`, { propertyId: seniorProp, code: "201", spaceType: "studio", capacity: 1, listRateCents: 350000 })).data);
  const suiteM = idOf((await dora("POST", `${SENIOR}/spaces`, { propertyId: seniorProp, code: "202", spaceType: "studio", capacity: 1, listRateCents: 360000 })).data);
  check("l'immeuble et deux suites sont créés", Boolean(seniorProp && suiteJ && suiteM));

  const jeanneEmail = `portail-jeanne-${run}@journey.example`;
  const marcelEmail = `portail-marcel-${run}@journey.example`;
  const jeanne = idOf((await dora("POST", `${SENIOR}/parties`, { kind: "resident", name: "Jeanne Lavoie", email: jeanneEmail, attributes: { preferredLanguage: "fr" } })).data);
  const marcel = idOf((await dora("POST", `${SENIOR}/parties`, { kind: "resident", name: "Marcel Roy", email: marcelEmail, attributes: { preferredLanguage: "fr" } })).data);
  const noMail = idOf((await dora("POST", `${SENIOR}/parties`, { kind: "resident", name: "Sans Courriel" })).data);
  const staffParty = idOf((await dora("POST", `${SENIOR}/parties`, { kind: "resident", name: "Compte du personnel", email: people.eric.email })).data);
  check("quatre occupants sont créés", Boolean(jeanne && marcel && noMail && staffParty));
  const agreementJ = idOf((await dora("POST", `${SENIOR}/agreements`, { spaceId: suiteJ, partyId: jeanne, agreementType: "accommodation", status: "active", startDate: day(-100), rateCents: 350000, terms: { serviceLevel: "light" } })).data);
  const agreementM = idOf((await dora("POST", `${SENIOR}/agreements`, { spaceId: suiteM, partyId: marcel, agreementType: "accommodation", status: "active", startDate: day(-60), rateCents: 360000, terms: { serviceLevel: "light" } })).data);
  check("deux contrats d'hébergement sont créés", Boolean(agreementJ && agreementM));
  const charge = async (agreementId, description, amountCents, dueOffset, kind = "accommodation") => idOf((await dora("POST", `${SENIOR}/charges`, { agreementId, kind, description, amountCents, dueDate: day(dueOffset) })).data);
  const jLate = await charge(agreementJ, `Hébergement en retard ${run}`, 350000, -20);
  const jSoon = await charge(agreementJ, `Hébergement à venir ${run}`, 350000, 10);
  const jRace = await charge(agreementJ, `Repas ${run}`, 30000, 12, "meal_plan");
  const jVoid = await charge(agreementJ, `Frais annulé ${run}`, 5000, 5, "extra_service");
  const mOne = await charge(agreementM, `Hébergement Marcel ${run}`, 360000, 8);
  check("cinq frais sont créés", [jLate, jSoon, jRace, jVoid, mOne].every(Boolean));
  ok("Dora annule un frais", await dora("DELETE", `${SENIOR}/charges/${jVoid}`));

  const acme = await eric("POST", `${COMMERCIAL}/parties`, { kind: "tenant", name: "Jeanne Lavoie inc.", email: jeanneEmail, attributes: { businessNumber: "123456789" } });
  ok("Éric crée un locataire commercial avec le même courriel que Jeanne", acme);
  const acmeParty = idOf(acme.data);
  const comProp = idOf((await eric("POST", `${COMMERCIAL}/properties`, { name: `Tour Portail ${run}`, city: "Montréal", attributes: {} })).data);
  const comSpace = idOf((await eric("POST", `${COMMERCIAL}/spaces`, { propertyId: comProp, code: "300", spaceType: "office", areaSqft: 900, listRateCents: 200000 })).data);
  const comAgreement = idOf((await eric("POST", `${COMMERCIAL}/agreements`, { spaceId: comSpace, partyId: acmeParty, agreementType: "lease", status: "active", startDate: day(-30), endDate: day(700), rateCents: 200000, terms: { leaseType: "net" } })).data);
  const comCharge = idOf((await eric("POST", `${COMMERCIAL}/charges`, { agreementId: comAgreement, kind: "base_rent", description: `Loyer bureau ${run}`, amountCents: 200000, dueDate: day(3) })).data);
  check("le bail commercial et son loyer sont créés", Boolean(comProp && comSpace && comAgreement && comCharge));

  console.log("2. Inviter un occupant au portail");
  const anonymous = client({ "X-Forwarded-For": "198.51.100.200" });
  status("sans session, l'invitation est fermée", await anonymous("POST", `${SENIOR}/actions/invite-party`, { partyId: marcel }), 401);
  status("sans courriel sur la fiche : refusé", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: noMail }), 400, "email_required");
  status("une fiche inconnue est refusée", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: "000000000000000000000000" }), 404);
  status("un identifiant invalide est refusé", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: "abc" }), 400);
  status("un compte du personnel ne devient pas un portail d'occupant", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: staffParty }), 409, "email_belongs_to_staff");
  status("Éric ne peut pas inviter l'occupant de Dora", await eric("POST", `${SENIOR}/actions/invite-party`, { partyId: marcel }), 403);
  const invited = await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: marcel });
  check("Dora invite Marcel : un nouveau compte sera créé", invited.status === 201 && invited.data?.mode === "new_account", invited);
  const inviteMail = await waitForMail((m) => m.to.includes(marcelEmail));
  const setupToken = tokenIn(inviteMail, /setup-password\?token=([A-Za-z0-9_-]+)/);
  check("Marcel reçoit son invitation par courriel", Boolean(setupToken));
  const marcelBefore = await dora("GET", `${SENIOR}/parties/${marcel}`);
  check("la fiche de Marcel n'est pas encore reliée à un compte", marcelBefore.status === 200 && !marcelBefore.data?.userId, marcelBefore);
  ok("Marcel choisit son mot de passe", await client({ "X-Forwarded-For": "198.51.100.201" })("POST", "/api/auth/setup-password", { token: setupToken, password: state.password, confirmPassword: state.password }));
  status("le même lien ne sert qu'une fois", await client({ "X-Forwarded-For": "198.51.100.202" })("POST", "/api/auth/setup-password", { token: setupToken, password: state.password, confirmPassword: state.password }), 400);
  const marcelAfter = await dora("GET", `${SENIOR}/parties/${marcel}`);
  check("la fiche de Marcel est reliée à son nouveau compte", marcelAfter.status === 200 && Boolean(marcelAfter.data?.userId), marcelAfter);
  status("inviter un occupant déjà relié est refusé", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: marcel }), 409, "already_linked");

  console.log("3. Ce que voit Marcel");
  const { session: marcelSession, response: marcelIn } = await signIn(marcelEmail);
  ok("Marcel se connecte avec son nouveau compte", marcelIn);
  const marcelPortal = await marcelSession("GET", "/api/tenant/portal");
  const mp = marcelPortal.data ?? {};
  check("Marcel voit son contrat et son seul frais", marcelPortal.status === 200 && mp.agreements?.length === 1 && mp.charges?.length === 1 && mp.charges[0].id === mOne, marcelPortal);
  check("le contrat porte les mots du secteur et son adresse", mp.agreements?.[0]?.sector === "senior_living" && mp.agreements[0].spaceLabel === "202" && mp.agreements[0].rateCents === 360000, marcelPortal);
  check("le frais est payable, le total à payer est exact", mp.charges?.[0]?.canPay === true && mp.totals?.dueCents === 360000 && mp.paymentsSimulated === true, marcelPortal);
  const exposed = JSON.stringify(marcelPortal.data);
  check("rien de Jeanne ni de l'autre entreprise n'apparaît chez Marcel", !exposed.includes("Jeanne") && !exposed.includes(jLate) && !exposed.includes(comCharge) && !exposed.includes("Tour Portail"), marcelPortal);
  check("aucun champ interne ne sort (notes, créateur, courriel des autres)", !/createdBy|notes|"email"|legacyRef|attributes/.test(exposed), marcelPortal);
  status("Marcel ne paie pas le frais de Jeanne", await marcelSession("POST", `/api/tenant/portal/charges/${jSoon}/pay`, {}), 404, "charge_not_found");
  status("ni celui d'une autre entreprise", await marcelSession("POST", `/api/tenant/portal/charges/${comCharge}/pay`, {}), 404, "charge_not_found");
  status("un identifiant invalide est refusé", await marcelSession("POST", "/api/tenant/portal/charges/abc/pay", {}), 400);
  status("sans session, le portail est fermé", await anonymous("GET", "/api/tenant/portal"), 401);
  status("un propriétaire n'ouvre pas le portail des occupants", await dora("GET", "/api/tenant/portal"), 403);
  status("l'administrateur non plus", await admin("GET", "/api/tenant/portal"), 403);
  status("un propriétaire ne paie pas à la place d'un occupant", await dora("POST", `/api/tenant/portal/charges/${jSoon}/pay`, {}), 403);
  const page = await marcelSession("GET", "/dashboard/portal");
  check("la page « Mes espaces » s'ouvre pour Marcel", page.status === 200, page);

  console.log("4. Un compte existant, deux secteurs");
  const jeanneInvite = await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: jeanne });
  check("Dora invite Jeanne : un nouveau compte", jeanneInvite.status === 201 && jeanneInvite.data?.mode === "new_account", jeanneInvite);
  const jeanneMail = await waitForMail((m) => m.to.includes(jeanneEmail));
  const jeanneToken = tokenIn(jeanneMail, /setup-password\?token=([A-Za-z0-9_-]+)/);
  check("Jeanne reçoit son invitation", Boolean(jeanneToken));
  ok("Jeanne choisit son mot de passe", await client({ "X-Forwarded-For": "198.51.100.203" })("POST", "/api/auth/setup-password", { token: jeanneToken, password: state.password, confirmPassword: state.password }));
  const { session: jeanneSession, response: jeanneIn } = await signIn(jeanneEmail);
  ok("Jeanne se connecte", jeanneIn);
  const before = await jeanneSession("GET", "/api/tenant/portal");
  check("Jeanne voit d'abord son seul secteur : 3 frais à payer (le frais annulé est affiché annulé)", before.status === 200 && before.data?.agreements?.length === 1 && before.data?.charges?.filter((c) => c.status !== "void").length === 3, before);
  check("le frais annulé n'est pas payable", before.data?.charges?.find((c) => c.id === jVoid)?.canPay === false && before.data?.charges?.find((c) => c.id === jVoid)?.status === "void", before);
  check("le frais en retard passe en premier et le total en retard est exact", before.data?.charges?.[0]?.id === jLate && before.data?.totals?.overdueCents === 350000 && before.data?.totals?.dueCents === 350000 + 350000 + 30000, before);

  const linkInvite = await eric("POST", `${COMMERCIAL}/actions/invite-party`, { partyId: acmeParty });
  check("Éric invite la fiche commerciale : le compte existe déjà, on demande un rattachement", linkInvite.status === 201 && linkInvite.data?.mode === "link_request", linkInvite);
  const linkMail = await waitForMail((m) => m.to.includes(jeanneEmail) && /portal\?link=/.test(m.text));
  const linkToken = tokenIn(linkMail, /portal\?link=([A-Za-z0-9_-]+)/);
  check("Jeanne reçoit le lien de rattachement", Boolean(linkToken));
  status("sans session, le rattachement est fermé", await anonymous("POST", "/api/tenant/portal/link", { token: linkToken }), 401);
  status("un jeton absent est refusé", await jeanneSession("POST", "/api/tenant/portal/link", {}), 400, "invalid_token");
  status("un faux jeton est refusé", await jeanneSession("POST", "/api/tenant/portal/link", { token: "x".repeat(40) }), 400, "invalid_token");
  status("un jeton d'invitation de mot de passe ne sert pas au rattachement", await jeanneSession("POST", "/api/tenant/portal/link", { token: jeanneToken }), 400, "invalid_token");
  status("Marcel ne peut pas accepter le lien reçu par Jeanne", await marcelSession("POST", "/api/tenant/portal/link", { token: linkToken }), 403, "email_mismatch");
  const unlinked = await eric("GET", `${COMMERCIAL}/parties/${acmeParty}`);
  check("la fiche commerciale n'est toujours pas reliée après la tentative de Marcel", unlinked.status === 200 && !unlinked.data?.userId, unlinked);
  const linked = await jeanneSession("POST", "/api/tenant/portal/link", { token: linkToken });
  check("Jeanne accepte : sa fiche commerciale est reliée", linked.status === 200 && linked.data?.linked === true, linked);
  status("le lien ne sert qu'une fois", await jeanneSession("POST", "/api/tenant/portal/link", { token: linkToken }), 400, "invalid_token");
  status("inviter une fiche déjà reliée est refusé", await eric("POST", `${COMMERCIAL}/actions/invite-party`, { partyId: acmeParty }), 409, "already_linked");
  const both = await jeanneSession("GET", "/api/tenant/portal");
  const sectors = new Set((both.data?.agreements ?? []).map((a) => a.sector));
  check("Jeanne voit maintenant deux secteurs avec un seul compte", both.status === 200 && sectors.has("senior_living") && sectors.has("commercial") && both.data?.agreements?.length === 2, both);
  check("son total à payer additionne les deux entreprises", both.data?.totals?.dueCents === 350000 + 350000 + 30000 + 200000, both);
  const names = new Set((both.data?.agreements ?? []).map((a) => a.organizationName));
  check("chaque entente garde le nom de son entreprise", names.size === 2, both);
  const expiredLink = await eric("POST", `${COMMERCIAL}/actions/invite-party`, { partyId: acmeParty });
  status("une fiche reliée ne se réinvite pas (aucun nouveau lien)", expiredLink, 409, "already_linked");

  console.log("5. Paiement simulé");
  const paid = await jeanneSession("POST", `/api/tenant/portal/charges/${jSoon}/pay`, {});
  check("Jeanne paie son hébergement : paiement simulé enregistré", paid.status === 200 && paid.data?.charge?.status === "paid" && paid.data?.simulated === true, paid);
  status("payer deux fois est refusé", await jeanneSession("POST", `/api/tenant/portal/charges/${jSoon}/pay`, {}), 409, "already_paid");
  status("un frais annulé ne se paie pas", await jeanneSession("POST", `/api/tenant/portal/charges/${jVoid}/pay`, {}), 409, "charge_void");
  const race = await Promise.all([1, 2, 3, 4].map(() => jeanneSession("POST", `/api/tenant/portal/charges/${jRace}/pay`, {})));
  const raceStatuses = race.map((r) => `${r.status}${r.error ? ` ${r.error}` : ""}`).join(" | ");
  if (ATOMIC_DB) check(`quatre paiements simultanés : un seul passe (${raceStatuses})`, race.filter((r) => r.status === 200).length === 1 && race.filter((r) => r.status === 409).length === 3, race[0]);
  else check(`quatre paiements simultanés : jamais d'erreur, au moins un passe (${raceStatuses}) ; l'unicité stricte se vérifie sur MongoDB (E2E_ATOMIC_DB=1)`, race.every((r) => r.status === 200 || r.status === 409) && race.some((r) => r.status === 200), race[0]);
  const raceOwner = await dora("GET", `${SENIOR}/charges/${jRace}`);
  check("le frais payé en simultané est payé une seule fois (montant intégral, jamais le double)", raceOwner.status === 200 && raceOwner.data?.status === "paid" && raceOwner.data?.paidCents === 30000, raceOwner);
  const afterPay = await jeanneSession("GET", "/api/tenant/portal");
  check("le total à payer baisse du montant payé", afterPay.data?.totals?.dueCents === 350000 + 200000, afterPay);
  check("les frais payés restent visibles, avec un solde nul", afterPay.data?.charges?.find((c) => c.id === jSoon)?.status === "paid" && afterPay.data?.charges?.find((c) => c.id === jSoon)?.remainingCents === 0, afterPay);
  const ownerView = await dora("GET", `${SENIOR}/charges/${jSoon}`);
  check("Dora voit le frais payé, montant intégral", ownerView.status === 200 && ownerView.data?.status === "paid" && ownerView.data?.paidCents === 350000, ownerView);
  check("le paiement est marqué simulé, avec un reçu sim_", ownerView.data?.paymentProvider === "simulated" && /^sim_[0-9a-f]+$/.test(String(ownerView.data?.paymentReference ?? "")), ownerView);
  check("le paiement du portail est inscrit au journal, pour le bon montant", ownerView.data?.payments?.length === 1 && ownerView.data.payments[0].source === "portal" && ownerView.data.payments[0].amountCents === 350000, ownerView);
  const marcelUntouched = await marcelSession("GET", "/api/tenant/portal");
  check("les paiements de Jeanne n'ont rien changé chez Marcel", marcelUntouched.data?.totals?.dueCents === 360000 && marcelUntouched.data?.charges?.[0]?.status === "open", marcelUntouched);
  const lateCharge = await jeanneSession("POST", `/api/tenant/portal/charges/${jLate}/pay`, {});
  check("un frais en retard se paie aussi", lateCharge.status === 200 && lateCharge.data?.charge?.status === "paid", lateCharge);

  console.log("6. Résidentiel du moteur (interrupteur allumé)");
  const resParty = idOf((await dora("POST", `${RESIDENTIAL}/parties`, { kind: "tenant", name: "Léa Gagnon", email: `portail-lea-${run}@journey.example`, attributes: { preferredLanguage: "fr" } })).data);
  const resInvite = await dora("POST", `${RESIDENTIAL}/actions/invite-party`, { partyId: resParty });
  check("le résidentiel du moteur offre aussi « Inviter au portail »", resInvite.status === 201 && resInvite.data?.mode === "new_account", resInvite);
  const archived = idOf((await dora("POST", `${SENIOR}/parties`, { kind: "resident", name: "Archivée", email: `portail-archive-${run}@journey.example` })).data);
  ok("Dora archive une fiche", await dora("DELETE", `${SENIOR}/parties/${archived}`));
  status("une fiche archivée ne s'invite pas", await dora("POST", `${SENIOR}/actions/invite-party`, { partyId: archived }), 409, "party_archived");

  if (copyState) {
    console.log("7. Fiches copiées du résidentiel d'origine");
    const { session: ines, response: inesIn } = await signIn(copyState.tenantEmail);
    ok("la locataire d'origine se connecte", inesIn);
    const inesPortal = await ines("GET", "/api/tenant/portal");
    check("son portail est vide : ses fiches copiées restent dans les écrans d'origine", inesPortal.status === 200 && inesPortal.data?.agreements?.length === 0 && inesPortal.data?.charges?.length === 0, inesPortal);
    const { session: gaetan, response: gaetanIn } = await signIn(copyState.gaetan);
    ok("le propriétaire d'origine se connecte", gaetanIn);
    const copied = await gaetan("GET", `${RESIDENTIAL}/charges?limit=100`);
    const copiedCharge = (copied.data?.items ?? copied.data ?? []).find((row) => String(row.reference ?? "").startsWith("legacy:"));
    check("une facture copiée existe côté moteur", Boolean(copiedCharge), copied);
    if (copiedCharge) {
      status("la locataire ne peut pas la payer ici (aucun double paiement)", await ines("POST", `/api/tenant/portal/charges/${idOf(copiedCharge)}/pay`, {}), 409, "paid_in_original_screens");
      const stillOpen = await gaetan("GET", `${RESIDENTIAL}/charges/${idOf(copiedCharge)}`);
      check("la facture copiée n'a pas changé", stillOpen.status === 200 && stillOpen.data?.status === copiedCharge.status && (stillOpen.data?.paidCents ?? 0) === (copiedCharge.paidCents ?? 0), stillOpen);
    }
    const copiedParties = await gaetan("GET", `${RESIDENTIAL}/parties?limit=100`);
    const copiedParty = (copiedParties.data?.items ?? copiedParties.data ?? []).find((row) => row.legacyRef);
    if (copiedParty) status("la fiche copiée est déjà reliée à son compte : aucune invitation", await gaetan("POST", `${RESIDENTIAL}/actions/invite-party`, { partyId: idOf(copiedParty) }), 409, "already_linked");
    else check("une fiche d'occupant copiée existe côté moteur", false, copiedParties);
  } else {
    console.log("7. Fiches copiées : ignoré (pas d'état de l'étape copie)");
  }

  writeFileSync(PORTAL_STATE_FILE, JSON.stringify({ run, password: state.password, jeanneEmail, marcelEmail, doraEmail: people.dora.email, ids: { jSoon, jLate, mOne, comCharge } }));
  console.log(`\n${passes} vérifications réussies, ${failures} échec(s)`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("ERREUR", error);
  process.exit(1);
});
