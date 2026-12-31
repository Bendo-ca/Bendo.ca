import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * Vérifie les 7 secteurs d'affaires (commercial, copropriété, entreposage, industriel, résidences étudiantes,
 * résidences pour aînés, hôtellerie) contre un serveur qui tourne : création de l'espace de travail selon
 * l'abonnement, étanchéité entre organisations, règles de chaque secteur et calculs.
 *
 * À lancer APRÈS scripts/e2e-journey.mjs : il réutilise le compte administrateur écrit dans JOURNEY_STATE_FILE.
 *
 *   JOURNEY_STATE_FILE=/tmp/journey-state.json BASE_URL=http://localhost:3002 node scripts/e2e-sectors.mjs
 *
 * Ne jamais le pointer vers une vraie installation : il crée des comptes, des organisations et des données.
 */
import { existsSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3002";
const STATE_FILE = process.env.JOURNEY_STATE_FILE;
if (!STATE_FILE || !existsSync(STATE_FILE)) throw new Error("JOURNEY_STATE_FILE (écrit par e2e-journey.mjs) est requis");
const state = JSON.parse(readFileSync(STATE_FILE, "utf8"));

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
    // `ignoreBOM` garde l'éventuel BOM du fichier CSV (response.text() l'enlèverait et le test ne verrait plus rien).
    if (path === '/api/auth/sign-in/email' && response.ok) await verifyTestAdmin(BASE, jar, body.email);
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await response.arrayBuffer());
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
  const detail = response
    ? ` -> ${response.status} ${response.error || ""} ${response.message || response.text?.slice(0, 260)}`
    : "";
  console.log(`  FAIL  ${label}${detail}`);
  return false;
}
const ok = (label, response) => check(label, response.status >= 200 && response.status < 300, response);
const status = (label, response, expected, code) =>
  check(`${label} (${expected}${code ? ` ${code}` : ""})`, response.status === expected && (!code || response.error === code), response);
const idOf = (value) => value?.id || value?._id;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const ymOf = (offset = 0) => day(offset).slice(0, 7);

let nextAddress = 150;
async function signIn(email) {
  const session = client({ "X-Forwarded-For": `203.0.113.${nextAddress++}` });
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: state.password });
  return { session, response };
}

const run = Date.now().toString(36);
const sum = (items, key) => items.reduce((total, item) => total + (item[key] ?? 0), 0);

async function main() {
  console.log("0. Comptes de test");
  const { session: admin, response: adminIn } = await signIn(state.adminEmail);
  ok("l'administrateur se connecte", adminIn);
  const ownerAEmail = `secteurs-a-${run}@journey.example`;
  const ownerBEmail = `secteurs-b-${run}@journey.example`;
  const strangerEmail = `secteurs-c-${run}@journey.example`;
  for (const [email, name] of [[ownerAEmail, "Alice"], [ownerBEmail, "Boris"], [strangerEmail, "Carl"]]) {
    ok(`création du compte ${name}`, await admin("POST", "/api/users", { firstName: name, lastName: "Secteurs", email, password: state.password, role: "manager" }));
  }
  const { session: A, response: aIn } = await signIn(ownerAEmail);
  const { session: B, response: bIn } = await signIn(ownerBEmail);
  const { session: C, response: cIn } = await signIn(strangerEmail);
  ok("Alice se connecte", aIn);
  ok("Boris se connecte", bIn);
  ok("Carl se connecte", cIn);

  console.log("1. Création de l'espace de travail et abonnement");
  const anonymous = client({ "X-Forwarded-For": "203.0.113.140" });
  status("sans session, les secteurs sont fermés", await anonymous("GET", "/api/sectors/commercial/dashboard"), 401);
  status("sans espace de travail : refusé", await C("GET", "/api/sectors/commercial/dashboard"), 403, "not_member");
  status("deux secteurs dépassent l'abonnement de base",
    await A("POST", "/api/workspace", { action: "create", name: `Groupe A ${run}`, sectors: ["commercial", "condominiums"] }), 403, "sector_not_in_plan");
  status("un propriétaire ne peut pas choisir son abonnement",
    await A("POST", "/api/workspace", { action: "create", name: `Groupe A ${run}`, sectors: ["commercial"], plan: "enterprise" }), 403);
  const createdA = await A("POST", "/api/workspace", { action: "create", name: `Groupe A ${run}`, sectors: ["commercial"] });
  ok("Alice crée son espace commercial", createdA);
  const orgA = createdA.data?.organizationId;
  ok("Boris crée son espace commercial", await B("POST", "/api/workspace", { action: "create", name: `Groupe B ${run}`, sectors: ["commercial"] }));

  status("un secteur non ouvert est refusé", await A("GET", "/api/sectors/industrial/dashboard"), 403, "not_member");
  status("le résidentiel n'est pas ouvert chez Alice", await A("GET", "/api/sectors/residential/dashboard"), 403, "not_member");
  status("un secteur inconnu n'existe pas", await A("GET", "/api/sectors/jardin/dashboard"), 404);
  status("ajouter un secteur dépasse l'abonnement de base", await A("POST", "/api/workspace", { action: "add-sector", organizationId: orgA, sector: "condominiums" }), 403, "sector_not_in_plan");
  status("seul un administrateur Bendo change l'abonnement", await A("POST", "/api/workspace", { action: "set-plan", organizationId: orgA, plan: "professional" }), 403);
  ok("l'administrateur passe l'organisation d'Alice à Professionnel", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgA, plan: "professional" }));
  status("Boris ne peut pas ajouter un secteur chez Alice", await B("POST", "/api/workspace", { action: "add-sector", organizationId: orgA, sector: "condominiums" }), 403);
  const SECTORS = ["condominiums", "self_storage", "industrial", "student_housing", "senior_living", "hospitality"];
  for (const sector of SECTORS) ok(`Alice ouvre le secteur ${sector}`, await A("POST", "/api/workspace", { action: "add-sector", organizationId: orgA, sector }));
  status("un secteur déjà ouvert ne se rouvre pas", await A("POST", "/api/workspace", { action: "add-sector", organizationId: orgA, sector: "industrial" }), 409);
  const workspaces = await A("GET", "/api/workspace");
  check("la liste des espaces contient les 7 secteurs d'Alice", (workspaces.data?.workspaces ?? []).filter((w) => w.organizationId === orgA).length === 7, workspaces);
  status("l'administrateur Bendo n'est pas membre de l'organisation d'Alice", await admin("GET", "/api/sectors/commercial/dashboard"), 403, "not_member");

  console.log("2. Commercial");
  const C0 = "/api/sectors/commercial";
  status("un immeuble sans nom est refusé", await A("POST", `${C0}/properties`, { attributes: {} }), 400, "validation_failed");
  const comProp = await A("POST", `${C0}/properties`, { name: "Tour Dorchester", address: undefined, city: "Montréal", attributes: { rentableAreaSqft: 10000 } });
  ok("création d'un immeuble", comProp);
  const comPropId = idOf(comProp.data);
  status("un attribut inconnu est ignoré, pas enregistré", await A("PUT", `${C0}/properties/${comPropId}`, { attributes: { fantome: "x" } }), 200);
  const comPropView = await A("GET", `${C0}/properties/${comPropId}`);
  check("l'attribut inconnu n'a pas été conservé, la superficie l'est", comPropView.data?.attributes?.fantome === undefined && comPropView.data?.attributes?.rentableAreaSqft === 10000 && comPropView.data?.address?.city === "Montréal", comPropView);
  ok("une année de construction est ajoutée", await A("PUT", `${C0}/properties/${comPropId}`, { attributes: { yearBuilt: 1990 } }));
  const cleared = await A("PUT", `${C0}/properties/${comPropId}`, { attributes: { yearBuilt: null } });
  check("un champ vidé est retiré, les autres sont conservés", cleared.status === 200 && cleared.data?.attributes?.yearBuilt === undefined && cleared.data?.attributes?.rentableAreaSqft === 10000, cleared);
  const comSpace1 = await A("POST", `${C0}/spaces`, { propertyId: comPropId, code: "101", spaceType: "office", areaSqft: 2000, listRateCents: 500000 });
  ok("création du local 101", comSpace1);
  status("un code de local en double est refusé", await A("POST", `${C0}/spaces`, { propertyId: comPropId, code: "101", spaceType: "office" }), 409, "duplicate_code");
  status("un type de local inconnu est refusé", await A("POST", `${C0}/spaces`, { propertyId: comPropId, code: "102", spaceType: "chateau" }), 400, "validation_failed");
  status("un immeuble qui n'existe pas est refusé", await A("POST", `${C0}/spaces`, { propertyId: "000000000000000000000000", code: "103", spaceType: "office" }), 404);
  const comSpace1Id = idOf(comSpace1.data);
  ok("création du local 102", await A("POST", `${C0}/spaces`, { propertyId: comPropId, code: "102", spaceType: "retail", areaSqft: 1000 }));
  const tenant = await A("POST", `${C0}/parties`, { kind: "tenant", name: "Acme inc.", email: "acme@example.com", attributes: { businessNumber: "123456789" } });
  ok("création d'un locataire commercial", tenant);
  status("un courriel invalide est refusé", await A("POST", `${C0}/parties`, { kind: "tenant", name: "Mauvais", email: "pas-un-courriel" }), 400);
  const leaseBody = { spaceId: comSpace1Id, partyId: idOf(tenant.data), agreementType: "lease", status: "active", startDate: day(-60), endDate: day(700), rateCents: 400000,
    terms: { leaseType: "net", escalationPercent: 3, escalationStartDate: day(-60), camMonthlyCents: 50000, camCapCents: 700000 } };
  status("un bail commercial sans date de fin est refusé", await A("POST", `${C0}/agreements`, { ...leaseBody, endDate: undefined }), 400, "validation_failed");
  status("une fin avant le début est refusée", await A("POST", `${C0}/agreements`, { ...leaseBody, endDate: day(-90) }), 400, "validation_failed");
  const lease = await A("POST", `${C0}/agreements`, leaseBody);
  ok("création du bail commercial", lease);
  const leaseId = idOf(lease.data);
  status("un second bail sur le même local est refusé", await A("POST", `${C0}/agreements`, { ...leaseBody, partyId: undefined, partyName: "Autre" }), 409, "space_conflict");
  const space1 = await A("GET", `${C0}/spaces/${comSpace1Id}`);
  check("le local devient « occupé »", space1.data?.status === "occupied", space1);
  const monthRun = await A("POST", `${C0}/actions/generate-monthly-charges`, { month: ymOf() });
  ok("génération des loyers du mois", monthRun);
  check("deux frais créés (loyer + charges communes)", monthRun.data?.created === 2, monthRun);
  const monthAgain = await A("POST", `${C0}/actions/generate-monthly-charges`, { month: ymOf() });
  check("relancer ne crée aucun doublon", monthAgain.data?.created === 0 && monthAgain.data?.skipped === 2, monthAgain);
  status("un mois invalide est refusé", await A("POST", `${C0}/actions/generate-monthly-charges`, { month: "2026-13" }), 400);
  const comCharges = await A("GET", `${C0}/charges?agreementId=${leaseId}`);
  const camCharge = (comCharges.data ?? []).find((charge) => charge.kind === "cam");
  const rentCharge = (comCharges.data ?? []).find((charge) => charge.kind === "base_rent");
  check("charges communes = 500 $, loyer entre 4 000 $ et 4 120 $", camCharge?.amountCents === 50000 && rentCharge?.amountCents >= 400000 && rentCharge?.amountCents <= 412000, comCharges);
  const partial = await A("PUT", `${C0}/charges/${idOf(camCharge)}`, { paidCents: 20000 });
  check("un paiement partiel laisse le frais « en attente »", partial.status === 200 && partial.data?.status === "pending" && partial.data?.paidCents === 20000, partial);
  const overpaid = await A("PUT", `${C0}/charges/${idOf(camCharge)}`, { paidCents: 90000 });
  check("un paiement qui dépasse le montant solde le frais sans le dépasser", overpaid.status === 200 && overpaid.data?.status === "paid" && overpaid.data?.paidCents === 50000, overpaid);
  status("un frais payé ne s'annule pas sans remboursement", await A("DELETE", `${C0}/charges/${idOf(camCharge)}`), 409, "refund_required");
  status("un frais négatif ordinaire est refusé", await A("POST", `${C0}/charges`, { kind: "base_rent", description: "x", amountCents: -100, dueDate: day(0), agreementId: leaseId }), 400);
  const expenseRecord = await A("POST", `${C0}/records`, { kind: "operating_expense", title: "Déneigement", status: "posted", propertyId: comPropId, data: { category: "Déneigement", amountCents: 1200000, expenseDate: `${new Date().getUTCFullYear()}-01-15`, recoverable: true } });
  ok("dépense récupérable inscrite", expenseRecord);
  status("une dépense sans montant est refusée", await A("POST", `${C0}/records`, { kind: "operating_expense", title: "Vide", propertyId: comPropId, data: { category: "x" } }), 400);
  status("un type d'enregistrement inconnu est refusé", await A("POST", `${C0}/records`, { kind: "licorne", title: "x", data: {} }), 400);
  const cam = await A("POST", `${C0}/actions/cam-reconciliation`, { year: new Date().getUTCFullYear() });
  ok("rapprochement des charges communes", cam);
  const camProperty = (cam.data?.properties ?? []).find((property) => property.propertyId === comPropId);
  check("dépenses récupérables = 12 000 $ et une ligne par locataire", camProperty?.recoverableExpensesCents === 1200000 && camProperty?.rows?.length === 1 && camProperty.rows[0].tenant === "Acme inc.", cam);
  const valuation = await A("POST", `${C0}/actions/valuation`, { capRatePercent: 6 });
  check("évaluation par capitalisation directe", valuation.status === 200 && typeof valuation.data?.noiCents === "number" && valuation.data?.assumptions?.capRatePercent === 6, valuation);
  const comDash = await A("GET", `${C0}/dashboard`);
  check("tableau de bord : un local occupé sur deux", comDash.status === 200 && comDash.data?.occupancy?.occupiedSpaces === 1 && comDash.data?.occupancy?.availableSpaces === 2 && comDash.data?.kpis?.length >= 6, comDash);
  const comList = await A("GET", `${C0}/spaces?limit=1`);
  check("pagination : 1 par page, 2 locaux, 2 pages", comList.data?.length === 1 && comList.pagination?.total === 2 && comList.pagination?.totalPages === 2, comList);
  status("un bail ne se supprime pas", await A("DELETE", `${C0}/agreements/${leaseId}`), 405);
  status("un local occupé ne se supprime pas", await A("DELETE", `${C0}/spaces/${comSpace1Id}`), 409, "space_in_use");
  const ended = await A("PUT", `${C0}/agreements/${leaseId}`, { status: "ended" });
  check("fin du bail : le local redevient vacant", ended.status === 200 && (await A("GET", `${C0}/spaces/${comSpace1Id}`)).data?.status === "vacant", ended);
  status("un bail terminé ne se modifie plus", await A("PUT", `${C0}/agreements/${leaseId}`, { rateCents: 1 }), 409, "agreement_closed");

  console.log("3. Étanchéité entre organisations (Boris n'a accès à aucune donnée d'Alice)");
  const bList = await B("GET", `${C0}/properties`);
  check("la liste de Boris est vide", bList.status === 200 && bList.data?.length === 0, bList);
  status("Boris ne lit pas l'immeuble d'Alice", await B("GET", `${C0}/properties/${comPropId}`), 404);
  status("Boris ne modifie pas l'immeuble d'Alice", await B("PUT", `${C0}/properties/${comPropId}`, { name: "Piraté" }), 404);
  status("Boris ne crée pas de local dans l'immeuble d'Alice", await B("POST", `${C0}/spaces`, { propertyId: comPropId, code: "X", spaceType: "office" }), 404);
  status("Boris ne facture pas le bail d'Alice", await B("POST", `${C0}/charges`, { kind: "base_rent", description: "x", amountCents: 100, dueDate: day(0), agreementId: leaseId }), 404);
  status("Boris ne supprime pas le local d'Alice", await B("DELETE", `${C0}/spaces/${comSpace1Id}`), 404);
  status("Boris ne rattache pas un enregistrement à l'immeuble d'Alice", await B("POST", `${C0}/records`, { kind: "work_order", title: "x", propertyId: comPropId, data: {} }), 404);
  status("Boris ne crée pas de bail sur le local d'Alice", await B("POST", `${C0}/agreements`, { spaceId: comSpace1Id, partyName: "Intrus", agreementType: "lease", status: "active", startDate: day(0), endDate: day(300), rateCents: 100, terms: { leaseType: "net" } }), 404);
  const bDash = await B("GET", `${C0}/dashboard`);
  check("le tableau de bord de Boris est vide", bDash.status === 200 && bDash.data?.occupancy?.availableSpaces === 0 && bDash.data?.counts?.properties === 0, bDash);
  status("Boris n'a pas le secteur copropriété", await B("GET", "/api/sectors/condominiums/properties"), 403, "not_member");
  status("un identifiant mal formé n'existe pas", await A("GET", `${C0}/properties/pas-un-id`), 404);
  status("un type d'entité inconnu n'existe pas", await A("GET", `${C0}/chevaux`), 404);

  console.log("4. Copropriété");
  const K = "/api/sectors/condominiums";
  const condoProp = idOf((await A("POST", `${K}/properties`, { name: "Les Jardins du Parc" })).data);
  check("immeuble de copropriété créé", Boolean(condoProp));
  status("une unité sans quote-part est refusée", await A("POST", `${K}/spaces`, { propertyId: condoProp, code: "U0", spaceType: "residential_unit" }), 400, "validation_failed");
  const units = [];
  for (const [code, share] of [["U1", 40], ["U2", 35], ["U3", 25]]) {
    const unit = await A("POST", `${K}/spaces`, { propertyId: condoProp, code, spaceType: "residential_unit", attributes: { ownershipSharePercent: share } });
    ok(`unité ${code} (${share} %)`, unit);
    units.push(idOf(unit.data));
  }
  for (let index = 0; index < 3; index += 1) {
    const owner = await A("POST", `${K}/parties`, { kind: "co_owner", name: `Copropriétaire ${index + 1}` });
    ok(`copropriétaire ${index + 1}`, await A("POST", `${K}/agreements`, { spaceId: units[index], partyId: idOf(owner.data), agreementType: "ownership", status: "active", startDate: day(-400) }));
  }
  const year = new Date().getUTCFullYear();
  const month = new Date().getUTCMonth() + 1;
  ok("budget d'exploitation approuvé (12 000 $)", await A("POST", `${K}/records`, { kind: "budget_line", title: "Budget entretien", status: "approved", propertyId: condoProp, data: { year, category: "Entretien", lineType: "expense", amountCents: 1200000 } }));
  ok("contribution au fonds de prévoyance approuvée (2 400 $)", await A("POST", `${K}/records`, { kind: "budget_line", title: "Fonds de prévoyance", status: "approved", propertyId: condoProp, data: { year, category: "Fonds", lineType: "reserve", amountCents: 240000 } }));
  const fees = await A("POST", `${K}/actions/allocate-fees`, { year, month, propertyId: condoProp });
  ok("répartition des frais du mois", fees);
  check("3 frais créés pour 1 200 $ au total", fees.data?.created === 3 && fees.data?.totalCents === 120000 && fees.data?.unitsWithoutOwner === 0, fees);
  const feeList = await A("GET", `${K}/charges?kind=condo_fee`);
  check("chaque unité paie selon sa quote-part : 300 $ / 420 $ / 480 $", (feeList.data ?? []).map((c) => c.amountCents).sort((a, b) => a - b).join() === "30000,42000,48000", feeList);
  const feesAgain = await A("POST", `${K}/actions/allocate-fees`, { year, month, propertyId: condoProp });
  check("relancer la répartition ne crée aucun doublon", feesAgain.data?.created === 0, feesAgain);
  const special = await A("POST", `${K}/actions/special-assessment`, { propertyId: condoProp, totalCents: 1000000, dueDate: day(30), description: "Toiture" });
  check("cotisation spéciale de 10 000 $ répartie sans écart", special.status === 200 && special.data?.created === 3 && special.data?.totalCents === 1000000, special);
  const assessments = await A("GET", `${K}/charges?kind=special_assessment`);
  check("les trois parts totalisent exactement 10 000 $", sum(assessments.data ?? [], "amountCents") === 1000000, assessments);
  const badUnit = await A("POST", `${K}/spaces`, { propertyId: condoProp, code: "U4", spaceType: "residential_unit", attributes: { ownershipSharePercent: 5 } });
  status("quotes-parts à 105 % : la cotisation est bloquée", await A("POST", `${K}/actions/special-assessment`, { propertyId: condoProp, totalCents: 1000, dueDate: day(10), description: "Autre" }), 409, "shares_not_100");
  ok("on retire l'unité en trop", await A("DELETE", `${K}/spaces/${idOf(badUnit.data)}`));
  const motion = await A("POST", `${K}/records`, { kind: "motion", title: "Réfection de la toiture", status: "open", propertyId: condoProp, data: { text: "Approuver la réfection", quorumPercent: 50, requiredPercent: 50 } });
  ok("résolution soumise au vote", motion);
  const motionId = idOf(motion.data);
  ok("vote de l'unité U1 (40 %) pour", await A("POST", `${K}/records`, { kind: "ballot", title: "Vote U1", spaceId: units[0], data: { motionId, choice: "for" } }));
  ok("vote de l'unité U2 (35 %) contre", await A("POST", `${K}/records`, { kind: "ballot", title: "Vote U2", spaceId: units[1], data: { motionId, choice: "against" } }));
  status("une unité ne vote qu'une fois", await A("POST", `${K}/records`, { kind: "ballot", title: "Vote U1 bis", spaceId: units[0], data: { motionId, choice: "against" } }), 409, "already_voted");
  const tally = await A("POST", `${K}/actions/tally-votes`, { motionId, close: true });
  ok("dépouillement du vote", tally);
  check("participation 75 %, quorum atteint, résolution adoptée", tally.data?.quorumMet === true && tally.data?.representedPct === 75 && tally.data?.result === "carried" && tally.data?.closed === true, tally);
  status("le vote est fermé après le dépouillement", await A("POST", `${K}/records`, { kind: "ballot", title: "Vote U3", spaceId: units[2], data: { motionId, choice: "for" } }), 409, "voting_closed");
  ok("mouvement au fonds de prévoyance (+5 000 $)", await A("POST", `${K}/records`, { kind: "reserve_transaction", title: "Dépôt initial", status: "posted", propertyId: condoProp, data: { direction: "in", amountCents: 500000, transactionDate: day(-30) } }));
  ok("composante de l'étude du fonds", await A("POST", `${K}/records`, { kind: "reserve_study_item", title: "Remplacement ascenseur", status: "planned", propertyId: condoProp, data: { year: year + 1, estimatedCostCents: 300000, component: "Ascenseur" } }));
  const reserve = await A("POST", `${K}/actions/reserve-projection`, { years: 5 });
  check("projection du fonds de prévoyance sur 5 ans", reserve.status === 200 && reserve.data?.balanceCents === 500000 && reserve.data?.projection?.length === 5, reserve);
  const condoDash = await A("GET", `${K}/dashboard`);
  check("tableau de bord de la copropriété", condoDash.status === 200 && condoDash.data?.counts?.spaces === 3, condoDash);

  console.log("5. Entreposage libre-service");
  const S = "/api/sectors/self_storage";
  const stoProp = idOf((await A("POST", `${S}/properties`, { name: "Entrepôt Rive-Sud" })).data);
  const stoSpaces = [];
  for (const code of ["A1", "A2", "A3"]) stoSpaces.push(idOf((await A("POST", `${S}/spaces`, { propertyId: stoProp, code, spaceType: "small", areaSqft: 25, listRateCents: 10000 })).data));
  const customer = await A("POST", `${S}/parties`, { kind: "customer", name: "Client Boîte" });
  const stoLease = await A("POST", `${S}/agreements`, { spaceId: stoSpaces[0], partyId: idOf(customer.data), agreementType: "month_to_month", status: "active", startDate: day(-60), rateCents: 10000, terms: { insurancePremiumCents: 1000 } });
  ok("location mensuelle sans date de fin", stoLease);
  const overdueMonth = ymOf(-50);
  const stoMonth = await A("POST", `${S}/actions/generate-monthly-charges`, { month: overdueMonth });
  check("loyer + assurance du mois passé facturés", stoMonth.status === 200 && stoMonth.data?.created === 2, stoMonth);
  const delinquency = await A("POST", `${S}/actions/run-delinquency`, {});
  ok("traitement des retards", delinquency);
  check("client en retard de plus de 45 jours : avis de privilège (brouillon) et accès suspendu", delinquency.data?.lien_notice === 1 && delinquency.data?.lateFeesCreated >= 1, delinquency);
  const suspended = await A("GET", `${S}/agreements/${idOf(stoLease.data)}`);
  check("l'accès du client est suspendu", suspended.data?.terms?.accessStatus === "suspended", suspended);
  const lienNotices = await A("GET", `${S}/records?kind=lien_notice`);
  check("un seul avis de privilège, en brouillon", lienNotices.data?.length === 1 && lienNotices.data[0].status === "draft", lienNotices);
  const delinquencyAgain = await A("POST", `${S}/actions/run-delinquency`, {});
  const lienAfter = await A("GET", `${S}/records?kind=lien_notice`);
  check("relancer ne duplique ni frais de retard ni avis", delinquencyAgain.data?.lateFeesCreated === 0 && lienAfter.data?.length === 1, delinquencyAgain);
  const pending = await A("GET", `${S}/charges?status=pending&limit=100`);
  for (const charge of pending.data ?? []) await A("PUT", `${S}/charges/${idOf(charge)}`, { status: "paid" });
  const restored = await A("POST", `${S}/actions/run-delinquency`, {});
  check("une fois tout payé, l'accès est rétabli", restored.data?.restored === 1 && (await A("GET", `${S}/agreements/${idOf(stoLease.data)}`)).data?.terms?.accessStatus === "active", restored);
  const pricing = await A("POST", `${S}/actions/suggest-pricing`, {});
  check("tarification suggérée pour les 2 cases vacantes", pricing.status === 200 && pricing.data?.suggestions?.length === 2 && pricing.data?.applied === 0, pricing);
  const stoDash = await A("GET", `${S}/dashboard`);
  check("tableau de bord de l'entreposage", stoDash.status === 200 && stoDash.data?.occupancy?.occupiedSpaces === 1, stoDash);

  console.log("6. Industriel");
  const I = "/api/sectors/industrial";
  const indProp = idOf((await A("POST", `${I}/properties`, { name: "Parc Industriel Ouest" })).data);
  const dock = idOf((await A("POST", `${I}/spaces`, { propertyId: indProp, code: "QUAI-1", spaceType: "dock_door" })).data);
  const warehouse = idOf((await A("POST", `${I}/spaces`, { propertyId: indProp, code: "ENT-1", spaceType: "warehouse", areaSqft: 20000, listRateCents: 800000 })).data);
  const indTenant = idOf((await A("POST", `${I}/parties`, { kind: "tenant", name: "Logistik Plus" })).data);
  ok("bail industriel (triple net)", await A("POST", `${I}/agreements`, { spaceId: warehouse, partyId: indTenant, agreementType: "lease", status: "active", startDate: day(-30), endDate: day(900), rateCents: 800000, terms: { leaseType: "triple_net", camMonthlyCents: 120000 } }));
  const indMonth = await A("POST", `${I}/actions/generate-monthly-charges`, { month: ymOf() });
  check("loyer et charges communes facturés", indMonth.status === 200 && indMonth.data?.created === 2, indMonth);
  const slot = (start, end) => ({ kind: "dock_booking", title: "Camion", spaceId: dock, data: { startAt: start, endAt: end, carrier: "Transport Nord" } });
  const bookDay = day(10);
  ok("réservation du quai de 8 h à 10 h", await A("POST", `${I}/records`, slot(`${bookDay}T08:00`, `${bookDay}T10:00`)));
  status("un chevauchement de quai est refusé", await A("POST", `${I}/records`, slot(`${bookDay}T09:00`, `${bookDay}T11:00`)), 409, "dock_conflict");
  ok("une réservation qui commence quand l'autre finit est permise", await A("POST", `${I}/records`, slot(`${bookDay}T10:00`, `${bookDay}T12:00`)));
  status("une fin avant le début est refusée", await A("POST", `${I}/records`, slot(`${bookDay}T15:00`, `${bookDay}T14:00`)), 400);
  status("réserver autre chose qu'un quai est refusé", await A("POST", `${I}/records`, { ...slot(`${bookDay}T13:00`, `${bookDay}T14:00`), spaceId: warehouse }), 400);
  ok("relevé de compteur d'électricité", await A("POST", `${I}/records`, { kind: "utility_reading", title: "Électricité", propertyId: indProp, data: { meter: "electricity", readingDate: day(-5), periodDays: 30, quantity: 12000, costCents: 90000 } }));
  ok("équipement suivi", await A("POST", `${I}/records`, { kind: "equipment", title: "Pont roulant", propertyId: indProp, data: { installDate: day(-2000), lifespanYears: 20, serviceIntervalDays: 180, lastServiceDate: day(-200) } }));
  const indDash = await A("GET", `${I}/dashboard`);
  check("tableau de bord industriel", indDash.status === 200 && indDash.data?.occupancy?.occupiedSpaces === 1, indDash);

  console.log("7. Résidences étudiantes");
  const U = "/api/sectors/student_housing";
  const stuProp = idOf((await A("POST", `${U}/properties`, { name: "Résidence Campus" })).data);
  const double = idOf((await A("POST", `${U}/spaces`, { propertyId: stuProp, code: "D1", spaceType: "double_room", capacity: 2, listRateCents: 80000 })).data);
  const single = idOf((await A("POST", `${U}/spaces`, { propertyId: stuProp, code: "S1", spaceType: "single_room", capacity: 1, listRateCents: 90000 })).data);
  const people = [];
  for (const [name, sleep] of [["Léa", "early"], ["Mia", "early"], ["Noah", "late"], ["Omar", "late"]]) {
    people.push(idOf((await A("POST", `${U}/parties`, { kind: "student", name, attributes: { sleep, cleanliness: 4, smoking: false, guests: "sometimes", study: "quiet", genderPreference: "any" } })).data));
  }
  const base = { spaceId: double, agreementType: "semester_lease", status: "active", startDate: day(-30), endDate: day(120), rateCents: 400000, ratePeriod: "semester", terms: { mealPlanCents: 20000 } };
  ok("premier lit de la chambre double", await A("POST", `${U}/agreements`, { ...base, partyId: people[0] }));
  ok("deuxième lit de la chambre double", await A("POST", `${U}/agreements`, { ...base, partyId: people[1] }));
  status("un troisième lit n'existe pas : la chambre est pleine", await A("POST", `${U}/agreements`, { ...base, partyId: people[2] }), 409, "space_conflict");
  const stuMonth = await A("POST", `${U}/actions/generate-monthly-charges`, { month: ymOf() });
  check("loyer (semestre ÷ 4 = 1 000 $) + repas pour 2 étudiants = 4 frais", stuMonth.status === 200 && stuMonth.data?.created === 4, stuMonth);
  const rentCharges = await A("GET", `${U}/charges?kind=rent`);
  check("chaque loyer mensuel équivalent est de 1 000 $", rentCharges.data?.length === 2 && rentCharges.data.every((c) => c.amountCents === 100000), rentCharges);
  const pairs = await A("POST", `${U}/actions/suggest-roommates`, {});
  check("suggestions de colocataires : 2 duos compatibles", pairs.status === 200 && pairs.data?.pairs?.length === 2, pairs);
  ok("créneau d'emménagement (capacité 1)", await A("POST", `${U}/records`, { kind: "move_slot", title: "Samedi matin", status: "open", propertyId: stuProp, data: { moveType: "move_in", slotStart: `${day(12)}T09:00`, capacity: 1 } }));
  ok("bail futur dans la chambre simple", await A("POST", `${U}/agreements`, { ...base, spaceId: single, partyId: people[2], startDate: day(10), endDate: day(200), ratePeriod: "month", rateCents: 90000 }));
  const slots = await A("POST", `${U}/actions/assign-move-slots`, { moveType: "move_in" });
  check("un emménagement à venir reçoit le créneau", slots.status === 200 && slots.data?.assignments?.length === 1 && slots.data?.unassigned?.length === 0, slots);
  const stuDash = await A("GET", `${U}/dashboard`);
  check("tableau de bord étudiant (taux d'occupation par lit)", stuDash.status === 200 && stuDash.data?.kpis?.some((k) => k.id === "occupancy"), stuDash);

  console.log("8. Résidences pour aînés");
  const R = "/api/sectors/senior_living";
  const seniorProp = idOf((await A("POST", `${R}/properties`, { name: "Résidence Les Érables", attributes: { residentsPerStaff: 8 } })).data);
  const suite = idOf((await A("POST", `${R}/spaces`, { propertyId: seniorProp, code: "201", spaceType: "studio", capacity: 1, listRateCents: 350000 })).data);
  const resident = idOf((await A("POST", `${R}/parties`, { kind: "resident", name: "Madeleine Tremblay", attributes: { preferredLanguage: "fr" } })).data);
  ok("contrat d'hébergement sans date de fin", await A("POST", `${R}/agreements`, { spaceId: suite, partyId: resident, agreementType: "accommodation", status: "active", startDate: day(-100), rateCents: 350000, terms: { serviceLevel: "light", servicePackageCents: 50000, mealPlanCents: 30000 } }));
  const seniorMonth = await A("POST", `${R}/actions/generate-monthly-charges`, { month: ymOf() });
  check("hébergement, services et repas : 3 frais", seniorMonth.status === 200 && seniorMonth.data?.created === 3 && seniorMonth.data?.totalCents === 430000, seniorMonth);
  ok("liste d'attente", await A("POST", `${R}/records`, { kind: "waitlist_entry", title: "Roger Gagnon", data: { applicantName: "Roger Gagnon", desiredMoveIn: day(60), preferredType: "studio" } }));
  ok("rapport d'incident", await A("POST", `${R}/records`, { kind: "incident_report", title: "Chute sans blessure", data: { incidentDate: day(-2), category: "safety", severity: "low" } }));
  status("un rapport d'incident sans gravité est refusé", await A("POST", `${R}/records`, { kind: "incident_report", title: "x", data: { incidentDate: day(-2), category: "safety" } }), 400);
  const seniorDash = await A("GET", `${R}/dashboard`);
  check("tableau de bord des résidences pour aînés", seniorDash.status === 200 && seniorDash.data?.occupancy?.occupiedSpaces === 1, seniorDash);

  console.log("9. Hôtellerie");
  const H = "/api/sectors/hospitality";
  const hotel = idOf((await A("POST", `${H}/properties`, { name: "Hôtel du Fleuve", attributes: { accommodationTaxPercent: 3.5, freeCancelHoursBefore: 48, cancellationFeeNights: 1 } })).data);
  const rooms = [];
  for (const code of ["101", "102"]) rooms.push(idOf((await A("POST", `${H}/spaces`, { propertyId: hotel, code, spaceType: "standard", listRateCents: 15000, ratePeriod: "night", attributes: { housekeepingStatus: "clean" } })).data));
  const guest = idOf((await A("POST", `${H}/parties`, { kind: "guest", name: "Jeanne Voyageuse" })).data);
  const free = await A("POST", `${H}/actions/availability`, { start: day(0), end: day(3) });
  check("les 2 chambres sont libres", free.status === 200 && free.data?.rooms?.length === 2, free);
  status("des dates inversées sont refusées", await A("POST", `${H}/actions/availability`, { start: day(3), end: day(0) }), 400);
  const stay = await A("POST", `${H}/agreements`, { spaceId: rooms[0], partyId: guest, agreementType: "reservation", status: "booked", startDate: day(0), endDate: day(3), rateCents: 15000, ratePeriod: "night", terms: { adults: 2, channel: "direct" } });
  ok("réservation de 3 nuits", stay);
  const stayId = idOf(stay.data);
  const freeAfter = await A("POST", `${H}/actions/availability`, { start: day(0), end: day(3) });
  check("une seule chambre reste libre", freeAfter.data?.rooms?.length === 1 && freeAfter.data.rooms[0].code === "102", freeAfter);
  status("la même chambre ne se réserve pas deux fois", await A("POST", `${H}/agreements`, { spaceId: rooms[0], partyName: "Autre", agreementType: "reservation", status: "booked", startDate: day(1), endDate: day(2), rateCents: 15000, ratePeriod: "night" }), 409, "space_conflict");
  ok("arrivée du client", await A("POST", `${H}/actions/check-in`, { agreementId: stayId }));
  status("on n'arrive pas deux fois", await A("POST", `${H}/actions/check-in`, { agreementId: stayId }), 409, "not_booked");
  const audit = await A("POST", `${H}/actions/night-audit`, { date: day(0) });
  ok("audit de nuit", audit);
  check("une nuit facturée : chambre 150 $ + taxe d'hébergement 5,25 $", audit.data?.created === 2 && audit.data?.totalCents === 15000 + 525, audit);
  const auditAgain = await A("POST", `${H}/actions/night-audit`, { date: day(0) });
  check("relancer l'audit ne refacture rien", auditAgain.data?.created === 0, auditAgain);
  const adjustment = await A("POST", `${H}/charges`, { kind: "adjustment", description: "Geste commercial", amountCents: -500, dueDate: day(0), agreementId: stayId });
  check("un ajustement négatif est permis à l'hôtel", adjustment.status === 201 && adjustment.data?.amountCents === -500, adjustment);
  ok("départ du client", await A("POST", `${H}/actions/check-out`, { agreementId: stayId }));
  const roomAfter = await A("GET", `${H}/spaces/${rooms[0]}`);
  check("la chambre est « sale » et libre", roomAfter.data?.attributes?.housekeepingStatus === "dirty" && roomAfter.data?.status === "vacant", roomAfter);
  const tasks = await A("GET", `${H}/records?kind=housekeeping_task`);
  check("une tâche de ménage est créée", tasks.data?.length === 1, tasks);
  const farStay = await A("POST", `${H}/agreements`, { spaceId: rooms[1], partyId: guest, agreementType: "reservation", status: "booked", startDate: day(30), endDate: day(32), rateCents: 15000, ratePeriod: "night" });
  const cancelFree = await A("POST", `${H}/actions/cancel-stay`, { agreementId: idOf(farStay.data) });
  check("annulation bien à l'avance : aucun frais", cancelFree.status === 200 && cancelFree.data?.feeCents === 0, cancelFree);
  const soonStay = await A("POST", `${H}/agreements`, { spaceId: rooms[1], partyId: guest, agreementType: "reservation", status: "booked", startDate: day(1), endDate: day(2), rateCents: 15000, ratePeriod: "night" });
  const cancelLate = await A("POST", `${H}/actions/cancel-stay`, { agreementId: idOf(soonStay.data) });
  check("annulation à moins de 48 h : une nuit facturée (150 $)", cancelLate.status === 200 && cancelLate.data?.feeCents === 15000, cancelLate);
  const hotelDash = await A("GET", `${H}/dashboard`);
  check("tableau de bord hôtelier (taux d'occupation, prix moyen)", hotelDash.status === 200 && Array.isArray(hotelDash.data?.kpis), hotelDash);

  console.log("9b. Équipe et rôles");
  const danaEmail = `secteurs-d-${run}@journey.example`;
  ok("création du compte Dana", await admin("POST", "/api/users", { firstName: "Dana", lastName: "Compta", email: danaEmail, password: state.password, role: "manager" }));
  const { session: D, response: dIn } = await signIn(danaEmail);
  ok("Dana se connecte", dIn);
  status("Dana n'a encore accès à rien", await D("GET", `${C0}/dashboard`), 403, "not_member");
  status("seul un administrateur de l'organisation invite", await B("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant" }), 403);
  status("un courriel sans compte est refusé", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: "personne@journey.example", role: "viewer" }), 404, "user_not_eligible");
  status("un rôle inconnu est refusé", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "dieu" }), 400, "invalid_role");
  status("on ne change pas sa propre appartenance", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: ownerAEmail, role: "viewer" }), 400, "cannot_change_own_membership");
  status("un secteur non ouvert ne peut pas être attribué", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "viewer", sectors: ["jardin"] }), 400, "invalid_sectors");
  ok("Alice invite Dana comme comptable", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant" }));
  const team = await A("POST", "/api/workspace", { action: "list-members", organizationId: orgA });
  check("l'équipe contient Alice (administratrice) et Dana (comptable)", team.data?.members?.length === 2 && team.data.members.some((m) => m.email === danaEmail && m.role === "accountant"), team);
  status("le comptable lit le tableau de bord", await D("GET", `${C0}/dashboard`), 200);
  status("le comptable lit les baux", await D("GET", `${C0}/agreements`), 200);
  status("le comptable ne crée pas d'immeuble", await D("POST", `${C0}/properties`, { name: "Interdit" }), 403, "role_forbidden");
  status("le comptable ne crée pas de bail", await D("POST", `${C0}/agreements`, { spaceId: comSpace1Id, partyName: "x", agreementType: "lease", startDate: day(0), endDate: day(10), terms: { leaseType: "net" } }), 403, "role_forbidden");
  status("le comptable ne crée pas de bon de travail", await D("POST", `${C0}/records`, { kind: "work_order", title: "Réparer", data: {} }), 403, "role_forbidden");
  ok("le comptable inscrit une dépense", await D("POST", `${C0}/records`, { kind: "operating_expense", title: "Assurance", status: "posted", propertyId: comPropId, data: { category: "Assurance", amountCents: 50000, expenseDate: day(-3) } }));
  ok("le comptable crée un frais", await D("POST", `${C0}/charges`, { kind: "other", description: "Frais de dossier", amountCents: 7500, dueDate: day(5) }));
  ok("le comptable génère les frais du mois", await D("POST", `${C0}/actions/generate-monthly-charges`, { month: ymOf() }));
  status("le comptable ne dépouille pas un vote", await D("POST", `${K}/actions/tally-votes`, { motionId }), 403, "role_forbidden");
  ok("Alice limite Dana au secteur commercial", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant", sectors: ["commercial"] }));
  status("Dana n'a pas le secteur industriel : il ne lui est pas attribué", await D("GET", `${I}/dashboard`), 403, "sector_not_allowed");
  const second = await A("POST", `${C0}/properties`, { name: "Immeuble réservé" });
  ok("un second immeuble commercial", second);
  ok("Dana est limitée au premier immeuble", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant", sectors: ["commercial"], assignedPropertyIds: [comPropId] }));
  const scoped = await D("GET", `${C0}/properties`);
  check("Dana ne voit que l'immeuble qui lui est assigné", scoped.status === 200 && scoped.data?.length === 1 && idOf(scoped.data[0]) === comPropId, scoped);
  status("Dana ne lit pas l'autre immeuble", await D("GET", `${C0}/properties/${idOf(second.data)}`), 404);
  const otherId = idOf(second.data);
  const scopedDash = await D("GET", `${C0}/dashboard?propertyId=${otherId}`);
  check("Dana ne contourne pas sa portée avec ?propertyId= sur le tableau de bord", scopedDash.status === 200 && scopedDash.data?.counts?.properties === 0 && scopedDash.data?.counts?.spaces === 0, scopedDash);
  const ownDash = await D("GET", `${C0}/dashboard?propertyId=${comPropId}`);
  check("Dana voit son propre immeuble sur le tableau de bord", ownDash.status === 200 && ownDash.data?.counts?.properties === 1, ownDash);
  const scopedCam = await D("POST", `${C0}/actions/cam-reconciliation`, { year: new Date().getUTCFullYear(), propertyId: otherId });
  check("Dana ne lance pas un rapprochement sur un immeuble hors portée", scopedCam.status === 200 && (scopedCam.data?.properties ?? []).length === 0, scopedCam);
  const scopedSpaces = await D("GET", `${C0}/spaces`);
  check("Dana ne voit que les locaux de son immeuble", scopedSpaces.status === 200 && scopedSpaces.data?.every((space) => space.propertyId === comPropId), scopedSpaces);
  status("une modification ne peut pas ?largir les secteurs implicitement", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant", assignedPropertyIds: [comPropId] }), 400, "explicit_sector_scope_required");
  status("un immeuble qui n'existe pas ne peut pas être assigné", await A("POST", "/api/workspace", { action: "add-member", organizationId: orgA, email: danaEmail, role: "accountant", sectors: ["commercial"], assignedPropertyIds: ["000000000000000000000000"] }), 400, "invalid_properties");
  const aliceId = (team.data?.members ?? []).find((m) => m.email === ownerAEmail)?.userId;
  status("on ne retire pas soi-même", await A("POST", "/api/workspace", { action: "remove-member", organizationId: orgA, userId: aliceId }), 409, "self");
  const danaId = (team.data?.members ?? []).find((m) => m.email === danaEmail)?.userId;
  ok("Alice retire Dana", await A("POST", "/api/workspace", { action: "remove-member", organizationId: orgA, userId: danaId }));
  status("Dana n'a plus accès", await D("GET", `${C0}/dashboard`), 403, "member_inactive");

  console.log("10. Vue d'ensemble et abonnements");
  const overview = await A("GET", "/api/sectors/overview");
  ok("vue d'ensemble d'Alice", overview);
  const own = (overview.data?.sectors ?? []).filter((entry) => entry.organizationId === orgA);
  check("les 7 secteurs d'Alice sont résumés", own.length === 7 && own.every((entry) => entry.counts), overview);
  check("sans consolidation (abonnement Professionnel), pas de total tous secteurs", (overview.data?.consolidated ?? []).length === 0, overview);
  ok("l'administrateur passe Alice à Entreprise", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgA, plan: "enterprise" }));
  const overviewEnterprise = await A("GET", "/api/sectors/overview");
  const total = (overviewEnterprise.data?.consolidated ?? [])[0];
  check("Entreprise : un total tous secteurs", Boolean(total) && total.sectors.length === 7 && total.totalSpaces >= 15 && total.currency === "CAD", overviewEnterprise);
  const bOverview = await B("GET", "/api/sectors/overview");
  check("la vue de Boris ne contient rien d'Alice", (bOverview.data?.sectors ?? []).every((entry) => entry.organizationId !== orgA) && (bOverview.data?.consolidated ?? []).length === 0, bOverview);
  ok("retour à l'abonnement de base", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgA, plan: "essential", extraSectorSlots: 0 }));
  status("abonnement de base : le premier secteur reste ouvert", await A("GET", `${C0}/dashboard`), 200);
  status("abonnement de base : les autres secteurs se ferment à la requête", await A("GET", `${K}/dashboard`), 403, "sector_not_in_plan");
  ok("une place de secteur supplémentaire est achetée", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgA, plan: "essential", extraSectorSlots: 1 }));
  status("une place de plus : le deuxième secteur s'ouvre", await A("GET", `${K}/dashboard`), 200);
  status("mais pas le troisième", await A("GET", `${S}/dashboard`), 403, "sector_not_in_plan");

  console.log("11. Parcours « Ajouter une propriété », écran des abonnements et cartes");
  const aliceWorkspace = await A("GET", "/api/workspace");
  const aliceOrg = (aliceWorkspace.data?.organizations ?? []).find((entry) => entry.organizationId === orgA);
  check("Alice voit son organisation avec son rôle, son plan et sa limite de secteurs",
    Boolean(aliceOrg) && aliceOrg.role === "org_owner" && aliceOrg.plan === "essential" && aliceOrg.sectorLimit === 2 && aliceOrg.enabledSectors.length === 7 && aliceOrg.memberSectors.length === 7, aliceWorkspace);
  const borisWorkspace = await B("GET", "/api/workspace");
  check("Boris voit seulement la sienne, limitée à un secteur",
    (borisWorkspace.data?.organizations ?? []).length === 1 && borisWorkspace.data.organizations[0].organizationId !== orgA && borisWorkspace.data.organizations[0].sectorLimit === 1, borisWorkspace);
  const carlWorkspace = await C("GET", "/api/workspace");
  check("Carl n'a encore aucune organisation", (carlWorkspace.data?.organizations ?? []).length === 0, carlWorkspace);

  status("sans session, l'écran des abonnements est fermé", await anonymous("GET", "/api/admin/organizations"), 401);
  status("un propriétaire ne liste pas les organisations", await A("GET", "/api/admin/organizations"), 403);
  status("un propriétaire ne change pas un abonnement par l'écran d'administration", await A("PATCH", `/api/admin/organizations/${orgA}`, { plan: "enterprise" }), 403);
  const orgList = await admin("GET", "/api/admin/organizations");
  ok("l'administrateur liste les organisations", orgList);
  const listedA = (orgList.data ?? []).find((entry) => entry.organizationId === orgA);
  check("l'organisation d'Alice montre plan, places en plus, secteurs ouverts et utilisables",
    Boolean(listedA) && listedA.plan === "essential" && listedA.extraSectorSlots === 1 && listedA.sectorLimit === 2 && listedA.enabledSectors.length === 7 && listedA.usableSectors.length === 2 && listedA.memberCount >= 1, orgList);
  const searched = await admin("GET", `/api/admin/organizations?search=${encodeURIComponent(`Groupe A ${run}`)}`);
  check("la recherche par nom ne retourne que cette organisation", (searched.data ?? []).length === 1 && searched.data[0].organizationId === orgA, searched);
  const hostileSearch = await admin("GET", `/api/admin/organizations?search=${encodeURIComponent("(.*[")}`);
  check("une recherche avec des caractères spéciaux ne casse rien", hostileSearch.status === 200 && Array.isArray(hostileSearch.data), hostileSearch);

  status("un plan inconnu est refusé", await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "gratuit" }), 400);
  status("trop de places en plus sont refusées", await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "essential", extraSectorSlots: 9 }), 400);
  status("des places en plus décimales sont refusées", await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "essential", extraSectorSlots: 1.5 }), 400);
  status("un identifiant invalide est refusé", await admin("PATCH", "/api/admin/organizations/pas-un-id", { plan: "essential" }), 400);
  status("une organisation inconnue donne 404", await admin("PATCH", `/api/admin/organizations/${"0".repeat(24)}`, { plan: "essential" }), 404);
  const upgraded = await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "professional" });
  check("Professionnel : tous les secteurs ouverts d'Alice deviennent utilisables", upgraded.status === 200 && upgraded.data?.plan === "professional" && upgraded.data?.usableSectors?.length === 7 && upgraded.data?.sectorLimit === 8, upgraded);
  status("après la hausse, un secteur au-delà de la limite de base fonctionne", await A("GET", `${S}/dashboard`), 200);
  const downgraded = await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "essential", extraSectorSlots: 0 });
  check("retour à Essentiel : un seul secteur reste utilisable, rien n'est supprimé", downgraded.status === 200 && downgraded.data?.usableSectors?.length === 1 && downgraded.data?.enabledSectors?.length === 7, downgraded);
  status("après la baisse, le secteur excédentaire se ferme à la requête", await A("GET", `${S}/dashboard`), 403, "sector_not_in_plan");
  const kept = await A("GET", `${C0}/properties/${comPropId}`);
  check("les données du secteur restent intactes après la baisse", kept.status === 200 && kept.data?.name === "Tour Dorchester", kept);
  ok("une place en plus est rachetée", await admin("PATCH", `/api/admin/organizations/${orgA}`, { plan: "essential", extraSectorSlots: 1 }));

  const carlCreated = await C("POST", "/api/workspace", { action: "create", name: `Groupe C ${run}`, sectors: ["industrial"] });
  ok("Carl, sans organisation, ouvre le secteur industriel (création de son espace)", carlCreated);
  const carlAfter = await C("GET", "/api/workspace");
  const carlOrg = (carlAfter.data?.organizations ?? [])[0];
  check("Carl est administrateur de sa nouvelle organisation, limitée à un secteur",
    Boolean(carlOrg) && carlOrg.role === "org_owner" && carlOrg.sectorLimit === 1 && carlOrg.enabledSectors.join() === "industrial" && carlOrg.memberSectors.join() === "industrial", carlAfter);
  status("Carl ne peut pas ouvrir un second secteur sans place", await C("POST", "/api/workspace", { action: "add-sector", organizationId: carlOrg?.organizationId, sector: "self_storage" }), 403, "sector_not_in_plan");
  status("le secteur de Carl s'ouvre directement", await C("GET", "/api/sectors/industrial/dashboard"), 200);

  const adminOverview = await admin("GET", "/api/sectors/overview");
  const residentialAdmin = adminOverview.data?.residential;
  check("l'administrateur a toujours la carte du résidentiel d'origine, avec des nombres",
    Boolean(residentialAdmin) && ["properties", "units", "occupiedUnits", "occupancyPct", "inPlaceMonthlyCents", "openReceivablesCents", "overdueReceivablesCents"].every((key) => Number.isFinite(residentialAdmin[key])), adminOverview);
  const aliceOverview = await A("GET", "/api/sectors/overview");
  check("Alice, sans propriété résidentielle ni espace résidentiel, n'a pas de carte résidentielle", aliceOverview.data?.residential === null, aliceOverview);
  check("aucune entrée « résidentiel d'origine » ne se mêle aux secteurs", (aliceOverview.data?.sectors ?? []).every((entry) => entry.sector !== "residential" && entry.legacy === undefined), aliceOverview);
  const carlOverview = await C("GET", "/api/sectors/overview");
  check("Carl ne voit que sa carte industrielle", (carlOverview.data?.sectors ?? []).length === 1 && carlOverview.data.sectors[0].sector === "industrial" && carlOverview.data.residential === null, carlOverview);

  console.log("12. Portefeuille unifié : propriétés, occupants, ententes et finances de tous les secteurs");
  status("sans session, le portefeuille est fermé", await anonymous("GET", "/api/portfolio/properties"), 401);
  status("une vue inconnue donne 404", await A("GET", "/api/portfolio/tenants"), 404, "unknown_view");
  status("le portefeuille est en lecture seule", await A("POST", "/api/portfolio/properties", { name: "x" }), 405);

  const portfolioAlice = await A("GET", "/api/portfolio/properties?limit=200");
  ok("Alice lit son portefeuille de propriétés", portfolioAlice);
  const aliceItems = portfolioAlice.data?.items ?? [];
  check("toutes les lignes d'Alice viennent de son organisation et du moteur des secteurs",
    aliceItems.length > 0 && aliceItems.every((row) => row.source === "sector" && row.organizationId === orgA && typeof row.key === "string" && typeof row.href === "string"), portfolioAlice);
  check("le portefeuille d'Alice contient la Tour Dorchester du secteur commercial", aliceItems.some((row) => row.name === "Tour Dorchester" && row.sector === "commercial"), portfolioAlice);
  const aliceSectors = [...new Set(aliceItems.map((row) => row.sector))];
  check("l'abonnement limite le portefeuille : deux secteurs seulement, les autres sont signalés refusés (pas montrés)",
    aliceSectors.length <= 2 && (portfolioAlice.data?.denied ?? []).length === 5 && portfolioAlice.data.denied.every((entry) => entry.reason === "sector_not_in_plan" && !aliceSectors.includes(entry.sector)), portfolioAlice);
  const aliceCommercial = await A("GET", "/api/portfolio/properties?sector=commercial&status=active&limit=200");
  const commercialNative = await A("GET", `${C0}/properties?limit=200`);
  check("le portefeuille d'un secteur concorde avec l'écran du secteur", aliceCommercial.status === 200 && aliceCommercial.data?.total === commercialNative.pagination?.total && aliceCommercial.data.items.every((row) => row.sector === "commercial"), aliceCommercial);
  check("les pastilles comptent tous les secteurs même quand un secteur est choisi", (aliceCommercial.data?.bySector ?? []).length === aliceSectors.length, aliceCommercial);
  const searchedPortfolio = await A("GET", "/api/portfolio/properties?q=dorchester");
  check("la recherche trouve la propriété sans tenir compte de la casse", searchedPortfolio.status === 200 && searchedPortfolio.data.total >= 1 && searchedPortfolio.data.items.every((row) => /dorchester/i.test(`${row.name} ${row.address}`)), searchedPortfolio);
  const paged = await A("GET", "/api/portfolio/properties?limit=1&offset=0");
  check("la pagination respecte la limite et annonce le total", paged.status === 200 && paged.data.items.length === 1 && paged.data.total === aliceItems.length && paged.pagination?.limit === 1, paged);
  const hostile = await A("GET", `/api/portfolio/properties?q=${encodeURIComponent("(.*[")}&limit=abc&offset=-3&sector=__proto__`);
  check("des paramètres hostiles ne cassent rien", hostile.status === 200 && hostile.data.total === 0, hostile);

  const portfolioBoris = await B("GET", "/api/portfolio/properties?limit=200");
  const borisOrg = borisWorkspace.data?.organizations?.[0]?.organizationId;
  check("Boris ne voit rien d'Alice (ni propriété, ni organisation)",
    portfolioBoris.status === 200 && (portfolioBoris.data?.items ?? []).every((row) => row.organizationId === borisOrg && row.name !== "Tour Dorchester"), portfolioBoris);
  const portfolioCarl = await C("GET", "/api/portfolio/properties");
  check("Carl, qui n'a ajouté aucune propriété, a un portefeuille vide mais valide", portfolioCarl.status === 200 && portfolioCarl.data?.total === 0 && (portfolioCarl.data?.denied ?? []).length === 0, portfolioCarl);

  for (const view of ["occupants", "agreements", "charges"]) {
    const response = await A("GET", `/api/portfolio/${view}?limit=200`);
    check(`Alice lit la vue « ${view} » : seulement son organisation, avec des étiquettes bilingues`,
      response.status === 200 && (response.data?.items ?? []).every((row) => row.organizationId === orgA && row.source === "sector"), response);
    const other = await B("GET", `/api/portfolio/${view}?limit=200`);
    check(`Boris ne voit aucune ligne « ${view} » d'Alice`, other.status === 200 && (other.data?.items ?? []).every((row) => row.organizationId !== orgA), other);
  }
  const occupants = await A("GET", "/api/portfolio/occupants?limit=200");
  check("chaque occupant a un rôle dans les deux langues et un statut normalisé",
    (occupants.data?.items ?? []).length > 0 && occupants.data.items.every((row) => row.role?.fr && row.role?.en && ["active", "former"].includes(row.status)), occupants);
  const commercialOccupants = await A("GET", "/api/portfolio/occupants?sector=commercial&status=active&limit=200");
  const nativeParties = await A("GET", `${C0}/parties?limit=200`);
  check("les occupants d'un secteur concordent avec l'écran du secteur", commercialOccupants.status === 200 && commercialOccupants.data.total === nativeParties.pagination?.total, commercialOccupants);
  const agreementsView = await A("GET", "/api/portfolio/agreements?limit=200");
  check("chaque entente a son type, son tarif en cents entiers et un statut normalisé",
    (agreementsView.data?.items ?? []).length > 0 && agreementsView.data.items.every((row) => row.type?.fr && Number.isInteger(row.rateCents) && ["active", "pending", "ended"].includes(row.status)), agreementsView);
  const chargesView = await A("GET", "/api/portfolio/charges?limit=200");
  check("chaque frais a des montants entiers et un statut normalisé, les en-retard d'abord",
    (chargesView.data?.items ?? []).every((row) => Number.isInteger(row.amountCents) && Number.isInteger(row.paidCents) && ["open", "overdue", "paid", "void"].includes(row.status)), chargesView);
  const rank = { overdue: 0, open: 1, paid: 2, void: 3 };
  const chargeItems = chargesView.data?.items ?? [];
  check("l'ordre des frais respecte la priorité (en retard, à payer, payé, annulé)", chargeItems.every((row, index) => index === 0 || rank[chargeItems[index - 1].status] <= rank[row.status]), chargesView);

  const adminResidential = await admin("GET", "/api/portfolio/properties?sector=residential&limit=200");
  ok("l'administrateur lit le résidentiel d'origine par le portefeuille", adminResidential);
  check("le nombre de propriétés résidentielles concorde avec la carte du tableau de bord",
    adminResidential.data?.items?.every((row) => row.source === "residential" && row.sector === "residential" && row.href.startsWith("/dashboard/properties/")) && adminResidential.data?.total === adminOverview.data?.residential?.properties, adminResidential);
  const aliceResidential = await A("GET", "/api/portfolio/properties?sector=residential");
  check("Alice, sans propriété résidentielle, ne reçoit aucune ligne du résidentiel d'origine", aliceResidential.status === 200 && aliceResidential.data.total === 0, aliceResidential);

  console.log("12b. Candidatures et rapports financiers de tous les secteurs");
  status("sans session, le rapport est fermé", await anonymous("GET", "/api/portfolio/reports"), 401);
  status("une période inconnue est refusée", await A("GET", "/api/portfolio/reports?period=siecle"), 400, "invalid_period");
  status("le rapport est en lecture seule", await A("POST", "/api/portfolio/reports", {}), 405);

  const doraEmail = `secteurs-dora-${run}@journey.example`;
  const eliEmail = `secteurs-eli-${run}@journey.example`;
  const fannyEmail = `secteurs-fanny-${run}@journey.example`;
  for (const [email, name] of [[doraEmail, "Dora"], [eliEmail, "Éli"], [fannyEmail, "Fanny"]]) {
    ok(`création du compte ${name}`, await admin("POST", "/api/users", { firstName: name, lastName: "Rapports", email, password: state.password, role: "manager" }));
  }
  const { session: DO } = await signIn(doraEmail);
  const { session: EL } = await signIn(eliEmail);
  const { session: FA } = await signIn(fannyEmail);
  const doraSpace = await DO("POST", "/api/workspace", { action: "create", name: `Groupe Dora ${run}`, sectors: ["senior_living"] });
  ok("Dora ouvre un espace de résidences pour aînés", doraSpace);
  const doraOrg = doraSpace.data?.organizationId;
  const DR = "/api/sectors/senior_living";
  const dProp = idOf((await DO("POST", `${DR}/properties`, { name: "Résidence du Rapport" })).data);
  const dSuite1 = idOf((await DO("POST", `${DR}/spaces`, { propertyId: dProp, code: "301", spaceType: "studio", capacity: 1, listRateCents: 350000 })).data);
  ok("un second espace, libre", await DO("POST", `${DR}/spaces`, { propertyId: dProp, code: "302", spaceType: "studio", capacity: 1, listRateCents: 350000 }));
  const dResident = idOf((await DO("POST", `${DR}/parties`, { kind: "resident", name: "Roger Rapport", attributes: { preferredLanguage: "fr" } })).data);
  ok("contrat d'hébergement", await DO("POST", `${DR}/agreements`, { spaceId: dSuite1, partyId: dResident, agreementType: "accommodation", status: "active", startDate: day(-100), rateCents: 350000, terms: { serviceLevel: "light", servicePackageCents: 50000, mealPlanCents: 30000 } }));
  const doraMonthCharges = await DO("POST", `${DR}/actions/generate-monthly-charges`, { month: ymOf() });
  check("trois frais pour 4 300 $", doraMonthCharges.status === 200 && doraMonthCharges.data?.created === 3 && doraMonthCharges.data?.totalCents === 430000, doraMonthCharges);
  const doraCharges = await DO("GET", `${DR}/charges?limit=100`);
  const doraRent = (doraCharges.data ?? []).find((charge) => charge.amountCents === 350000);
  const doraService = (doraCharges.data ?? []).find((charge) => charge.amountCents === 50000);
  ok("le loyer est payé en entier", await DO("PUT", `${DR}/charges/${idOf(doraRent)}`, { paidCents: 350000 }));
  ok("les services sont payés en partie (200 $)", await DO("PUT", `${DR}/charges/${idOf(doraService)}`, { paidCents: 20000 }));
  ok("Dora inscrit une dépense d'exploitation de 123,45 $", await DO("POST", `${DR}/records`, { kind: "operating_expense", title: "Électricité", status: "posted", propertyId: dProp, data: { category: "Électricité", amountCents: 12345, expenseDate: day(-1) } }));
  ok("une dépense annulée ne compte pas", await DO("POST", `${DR}/records`, { kind: "operating_expense", title: "Erreur", status: "void", propertyId: dProp, data: { category: "Erreur", amountCents: 99900, expenseDate: day(-1) } }));
  ok("une dépense d'il y a deux ans ne compte pas dans les 12 derniers mois", await DO("POST", `${DR}/records`, { kind: "operating_expense", title: "Ancienne", status: "posted", propertyId: dProp, data: { category: "Ancienne", amountCents: 88800, expenseDate: day(-760) } }));
  ok("une demande d'admission qui a sa place dans la vue (liste d'attente)", await DO("POST", `${DR}/records`, { kind: "waitlist_entry", title: "Hélène Attente", data: { applicantName: "Hélène Attente", desiredMoveIn: day(30), preferredType: "studio" } }));

  const doraReport = await DO("GET", "/api/portfolio/reports?period=last12");
  ok("Dora lit son rapport des 12 derniers mois", doraReport);
  const doraData = doraReport.data ?? {};
  const doraRange = doraData.range ?? {};
  const doraPaidCharges = await DO("GET", `${DR}/charges?limit=100`);
  const doraInRange = (charge) => String(charge.dueDate ?? "").slice(0, 10) >= doraRange.from && String(charge.dueDate ?? "").slice(0, 10) < doraRange.to && charge.status !== "void";
  const doraExpected = (doraPaidCharges.data ?? []).filter(doraInRange).reduce((total, charge) => ({
    billed: total.billed + charge.amountCents,
    collected: total.collected + Math.min(charge.paidCents ?? 0, charge.amountCents),
  }), { billed: 0, collected: 0 });
  check("le rapport ne contient que le secteur de Dora", Array.isArray(doraData.lines) && doraData.lines.length === 1 && doraData.lines[0].sector === "senior_living", doraReport);
  const doraSenior = (doraData.lines ?? [])[0] ?? {};
  check("le facturé concorde avec les frais de l'écran du secteur", doraExpected.billed > 0 && doraSenior.billedCents === doraExpected.billed, { status: 0, text: JSON.stringify({ doraSenior, doraExpected }) });
  check("l'encaissé concorde (loyer payé + 200 $ sur les services)", doraSenior.collectedCents === doraExpected.collected, { status: 0, text: JSON.stringify({ doraSenior, doraExpected }) });
  check("à recevoir = facturé − encaissé", doraSenior.outstandingCents === doraSenior.billedCents - doraSenior.collectedCents, doraReport);
  check("le retard ne dépasse jamais ce qui reste à recevoir", doraSenior.overdueCents >= 0 && doraSenior.overdueCents <= doraSenior.outstandingCents, doraReport);
  check("la dépense inscrite compte (123,45 $) ; l'annulée et l'ancienne non", doraSenior.expensesCents === 12345, { status: 0, text: JSON.stringify(doraSenior) });
  check("encaissé moins dépenses", doraSenior.netCents === doraSenior.collectedCents - 12345, doraReport);
  check("occupation : 1 espace occupé sur 2", doraSenior.spaces === 2 && doraSenior.occupiedSpaces === 1 && doraSenior.occupancyRate === 0.5, { status: 0, text: JSON.stringify(doraSenior) });
  check("le total reprend l'unique secteur et ses dépenses sont complètes", doraData.total?.billedCents === doraSenior.billedCents && doraData.total?.expensesComplete === true && doraData.total?.netCents === doraSenior.netCents, doraReport);
  const doraMonth = await DO("GET", "/api/portfolio/reports?period=month");
  check("la période « mois » a un début et une fin cohérents", doraMonth.status === 200 && /^\d{4}-\d{2}-01$/.test(doraMonth.data?.range?.from) && doraMonth.data.range.to > doraMonth.data.range.from, doraMonth);
  const doraYear = await DO("GET", "/api/portfolio/reports?period=year");
  check("l'année couvre au moins le mois", doraYear.status === 200 && doraYear.data?.range?.from?.endsWith("-01-01") && (doraYear.data?.lines?.[0]?.billedCents ?? 0) >= (doraMonth.data?.lines?.[0]?.billedCents ?? 0), doraYear);

  const doraCsv = await DO("GET", "/api/portfolio/reports?period=last12&format=csv&lang=fr");
  check("l'export CSV s'ouvre dans Excel (BOM, « ; », virgule décimale) et contient le secteur et le total",
    doraCsv.status === 200 && doraCsv.text.startsWith("\ufeffSecteur;Facturé ($);") && doraCsv.text.includes("Résidences pour aînés;") && doraCsv.text.trim().split("\r\n").length === 3 && /;123,45;/.test(doraCsv.text), doraCsv);
  const doraCsvEn = await DO("GET", "/api/portfolio/reports?period=last12&format=csv&lang=en");
  check("… et se télécharge aussi en anglais", doraCsvEn.status === 200 && doraCsvEn.text.includes("Sector;Billed ($);"), doraCsvEn);

  // Cloisonnement : ni Boris (commercial), ni Carl (rien), ni Alice ne voient les chiffres de Dora.
  const carlReport = await C("GET", "/api/portfolio/reports?period=last12");
  check("Carl, sans donnée, a un rapport vide mais valide", carlReport.status === 200 && carlReport.data?.lines?.length === 0 && carlReport.data?.total?.billedCents === 0 && carlReport.data?.total?.occupancyRate === null, carlReport);
  const borisReport = await B("GET", "/api/portfolio/reports?period=last12");
  check("Boris ne voit rien du secteur de Dora", borisReport.status === 200 && (borisReport.data?.lines ?? []).every((line) => line.sector !== "senior_living"), borisReport);
  const aliceReport = await A("GET", "/api/portfolio/reports?period=last12");
  check("Alice ne voit pas la résidence de Dora (autre organisation)", aliceReport.status === 200 && !JSON.stringify(aliceReport.data).includes("Résidence du Rapport"), aliceReport);

  // Rôles : un comptable (finances et rapports) voit les chiffres, un simple lecteur (ni finances ni rapports) n'en voit aucun.
  ok("Dora invite Éli comme comptable", await DO("POST", "/api/workspace", { action: "add-member", organizationId: doraOrg, email: eliEmail, role: "accountant" }));
  ok("Dora invite Fanny comme lectrice", await DO("POST", "/api/workspace", { action: "add-member", organizationId: doraOrg, email: fannyEmail, role: "viewer" }));
  const eliReport = await EL("GET", "/api/portfolio/reports?period=last12");
  check("le comptable voit les mêmes chiffres que Dora", eliReport.status === 200 && eliReport.data?.lines?.[0]?.billedCents === doraSenior.billedCents && eliReport.data?.lines?.[0]?.expensesCents === 12345, eliReport);
  const fannyReport = await FA("GET", "/api/portfolio/reports?period=last12");
  check("la lectrice ne reçoit aucun chiffre : le secteur est signalé refusé, rien d'autre",
    fannyReport.status === 200 && fannyReport.data?.lines?.length === 0 && fannyReport.data?.total?.billedCents === 0 && (fannyReport.data?.denied ?? []).some((entry) => entry.sector === "senior_living" && entry.reason === "role_forbidden"), fannyReport);

  // Candidatures : la liste d'attente du secteur apparaît dans la vue commune, avec les mots du secteur, sans fuite.
  const doraApplications = await DO("GET", "/api/portfolio/applications?limit=200");
  const doraWaiting = (doraApplications.data?.items ?? []).find((row) => row.title.includes("Hélène Attente"));
  check("la liste d'attente apparaît dans « Candidatures »", doraApplications.status === 200 && doraWaiting?.source === "sector" && doraWaiting?.sector === "senior_living" && doraWaiting?.workKind === "application", doraApplications);
  check("… à décider, avec le genre de demande du secteur", doraWaiting?.status === "open" && doraWaiting?.category?.fr === "Liste d'attente" && doraWaiting?.statusDetail?.fr === "En attente", { status: 0, text: JSON.stringify(doraWaiting) });
  check("Boris et Carl ne la voient pas", !JSON.stringify((await B("GET", "/api/portfolio/applications?limit=200")).data).includes("Hélène Attente") && (await C("GET", "/api/portfolio/applications")).data?.total === 0);
  check("Fanny (lectrice : occupation en lecture) voit la liste d'attente ; elle n'a toutefois aucun accès aux finances",
    (await FA("GET", "/api/portfolio/applications?limit=200")).data?.items?.some((row) => row.title.includes("Hélène Attente")) === true);
  const doraSearched = await DO("GET", "/api/portfolio/applications?q=helene");
  check("la recherche ignore les accents", doraSearched.status === 200 && doraSearched.data?.total === 1, doraSearched);

  // Actions rapides des listes : le serveur indique à qui offrir « Marquer payé » (même règle de rôle que l'écran du secteur).
  const doraPortfolioCharges = await DO("GET", "/api/portfolio/charges?limit=200");
  const eliPortfolioCharges = await EL("GET", "/api/portfolio/charges?limit=200");
  const fannyPortfolioCharges = await FA("GET", "/api/portfolio/charges?limit=200");
  check("Dora (administratrice) peut agir sur chacun de ses frais", doraPortfolioCharges.status === 200 && (doraPortfolioCharges.data?.items ?? []).length > 0 && doraPortfolioCharges.data.items.every((row) => row.canAct === true), doraPortfolioCharges);
  check("Éli (comptable : finances en écriture) peut agir sur les mêmes frais", eliPortfolioCharges.status === 200 && (eliPortfolioCharges.data?.items ?? []).length > 0 && eliPortfolioCharges.data.items.every((row) => row.canAct === true), eliPortfolioCharges);
  check("Fanny (lectrice) ne peut agir sur aucun frais", fannyPortfolioCharges.status === 200 && (fannyPortfolioCharges.data?.items ?? []).every((row) => row.canAct !== true), fannyPortfolioCharges);
  const doraOpenCharge = (doraPortfolioCharges.data?.items ?? []).find((row) => row.status === "open" || row.status === "overdue");
  check("Dora a bien un frais à encaisser pour l'essai", !!doraOpenCharge, doraPortfolioCharges);
  const fannyPay = doraOpenCharge ? await FA("PUT", `${DR}/charges/${idOf(doraOpenCharge)}`, { status: "paid" }) : { status: 0 };
  check("et le serveur refuse si elle essaie quand même de marquer un frais payé", fannyPay.status === 403 || fannyPay.status === 404, fannyPay);

  console.log("12b bis. Journal des paiements : par date de paiement, cumulé, isolé");
  const jKind = await DO("POST", `${DR}/charges`, { propertyId: dProp, kind: doraService.kind, description: "Frais du journal", dueDate: "2020-01-15", amountCents: 100000 });
  check("un frais échu en 2020 est créé pour l'essai", jKind.status === 201, jKind);
  const J = `${DR}/charges/${idOf(jKind.data)}`;
  const paymentsBefore = await DO("GET", "/api/portfolio/payments?period=last12");
  check("Dora lit ses encaissements", paymentsBefore.status === 200 && Array.isArray(paymentsBefore.data?.rows), paymentsBefore);
  const pay1 = await DO("PUT", J, { paymentCents: 30000, paymentDate: day(-2), paymentMethod: "cheque" });
  check("un paiement partiel s'ajoute et garde sa date et son mode", pay1.status === 200 && pay1.data?.status === "pending" && pay1.data?.paidCents === 30000 && pay1.data?.payments?.length === 1 && pay1.data.payments[0].method === "cheque" && pay1.data.payments[0].paidOn.slice(0, 10) === day(-2), pay1);
  status("un paiement plus grand que le solde est refusé", await DO("PUT", J, { paymentCents: 70001, paymentDate: day(-1) }), 409, "payment_exceeds_balance");
  status("une date de paiement future est refusée", await DO("PUT", J, { paymentCents: 100, paymentDate: day(3) }), 400, "payment_in_future");
  status("un mode de paiement inconnu est refusé", await DO("PUT", J, { paymentCents: 100, paymentMethod: "bitcoin" }), 400);
  const race = await Promise.all([DO("PUT", J, { paymentCents: 10000 }), DO("PUT", J, { paymentCents: 10000 })]);
  const raceWins = race.filter((response) => response.status === 200).length;
  const afterRace = await DO("GET", J);
  if (process.env.E2E_ATOMIC_DB === "1") check("deux encaissements simultanés : le solde compte exactement ceux qui sont acceptés", raceWins >= 1 && race.every((response) => [200, 409].includes(response.status)) && afterRace.data?.paidCents === 30000 + raceWins * 10000 && afterRace.data?.payments?.length === 1 + raceWins, { status: 0, text: JSON.stringify({ race: race.map((r) => r.status), after: afterRace.data }) });
  else check("deux encaissements simultanés : jamais d'erreur (l'exactitude se vérifie sur MongoDB, E2E_ATOMIC_DB=1)", race.every((response) => [200, 409].includes(response.status)), race[0]);
  const pay2 = await DO("PUT", J, { paymentCents: 100000 - afterRace.data.paidCents, paymentDate: day(-1), paymentMethod: "transfer" });
  check("le dernier paiement solde le frais, daté du jour indiqué", pay2.data?.status === "paid" && pay2.data?.paidCents === 100000 && pay2.data?.paidAt?.slice(0, 10) === day(-1), pay2);
  const relabel = await DO("PUT", J, { description: "Frais du journal corrigé", status: "paid", paidCents: 100000 });
  check("corriger la description ne change ni la date de paiement ni le journal", relabel.data?.description === "Frais du journal corrigé" && relabel.data?.paidAt === pay2.data?.paidAt && relabel.data?.payments?.length === pay2.data?.payments?.length, relabel);
  const paymentsAfter = await DO("GET", "/api/portfolio/payments?period=last12");
  check("les encaissements augmentent du montant reçu, même si l'échéance est en 2020", paymentsAfter.data?.totalCents === paymentsBefore.data?.totalCents + 100000 && paymentsAfter.data.rows.some((row) => row.title === "Frais du journal corrigé" && row.method === "cheque" && row.day === day(-2)), paymentsAfter);
  check("le comptable voit les mêmes encaissements", paymentsAfter.data?.totalCents > 0 && (await EL("GET", "/api/portfolio/payments?period=last12")).data?.totalCents === paymentsAfter.data?.totalCents);
  const fannyPayments = await FA("GET", "/api/portfolio/payments?period=last12");
  check("la lectrice n'en voit aucun : secteur signalé refusé", fannyPayments.status === 200 && fannyPayments.data?.rows?.length === 0 && fannyPayments.data?.undated?.count === 0 && fannyPayments.data?.denied?.length > 0, fannyPayments);
  check("Alice (autre organisation) ne voit pas ce paiement", !JSON.stringify((await A("GET", "/api/portfolio/payments?period=last12")).data).includes("Frais du journal"));
  status("une période inconnue est refusée", await DO("GET", "/api/portfolio/payments?period=toujours"), 400, "invalid_period");
  const undo = await DO("PUT", J, { status: "pending" });
  check("rouvrir le frais ajoute une ligne négative, sans rien effacer", undo.data?.paidCents === 0 && !undo.data?.paidAt && undo.data?.payments?.at(-1)?.amountCents === -100000 && (await DO("GET", "/api/portfolio/payments?period=last12")).data?.totalCents === paymentsBefore.data?.totalCents, undo);
  status("un frais rouvert sans solde payé s'annule", await DO("DELETE", J), 200);
  const doraSelf = await DO("GET", "/api/user/permissions");
  check("chacun lit ses propres permissions, sans passer par le catalogue des rôles", doraSelf.status === 200 && doraSelf.data?.role === "manager" && doraSelf.data?.permissions?.length > 0 && (await DO("GET", "/api/roles")).status === 403, doraSelf);

  console.log("12c. Le statut d'un espace suit les ententes (il ne peut plus mentir)");
  const dSpaces = await DO("GET", `${DR}/spaces?limit=100`);
  const dTaken = (dSpaces.data ?? []).find((space) => space.code === "301");
  const dFree = (dSpaces.data ?? []).find((space) => space.code === "302");
  check("la chambre louée est « occupée » (calculé à partir de l'entente)", dTaken?.status === "occupied", dTaken);
  check("la chambre sans entente est « libre »", dFree?.status === "vacant", dFree);
  const liedUpdate = await DO("PUT", `${DR}/spaces/${idOf(dFree)}`, { status: "occupied" });
  check("écrire « occupé » à la main sans entente est recalculé : la chambre reste libre", liedUpdate.status === 200 && liedUpdate.data?.status === "vacant", liedUpdate);
  const liedCreate = await DO("POST", `${DR}/spaces`, { propertyId: dProp, code: "303", spaceType: "studio", capacity: 1, status: "occupied" });
  check("créer une chambre « occupée » sans entente donne une chambre libre", liedCreate.status === 201 && liedCreate.data?.status === "vacant", liedCreate);
  const emptied = await DO("PUT", `${DR}/spaces/${idOf(dTaken)}`, { status: "vacant" });
  check("écrire « libre » sur une chambre louée est recalculé : elle reste occupée", emptied.status === 200 && emptied.data?.status === "occupied", emptied);
  const blocked = await DO("PUT", `${DR}/spaces/${idOf(dFree)}`, { status: "maintenance" });
  check("« Maintenance » reste au choix de la personne", blocked.status === 200 && blocked.data?.status === "maintenance", blocked);
  const reopened = await DO("PUT", `${DR}/spaces/${idOf(dFree)}`, { status: "vacant" });
  check("après la maintenance, « libre » est recalculé à partir des ententes", reopened.status === 200 && reopened.data?.status === "vacant", reopened);
  const dReport2 = await DO("GET", "/api/portfolio/properties?limit=200");
  check("le portefeuille compte l'occupation à partir des ententes (1 chambre occupée sur 3 chambres)", (dReport2.data?.items ?? []).some((row) => row.name === "Résidence du Rapport" && row.occupiedSpaces === 1 && row.spaces === 3), dReport2);

  console.log("13. Moteur résidentiel éteint (par défaut) : rien ne change");
  const aliceWorkspaceOff = await A("GET", "/api/workspace");
  check("Alice n'a reçu aucune organisation automatique et son résidentiel n'est pas ouvert",
    aliceWorkspaceOff.status === 200 && (aliceWorkspaceOff.data?.organizations ?? []).length === 1
      && aliceWorkspaceOff.data.organizations.every((organization) => !organization.enabledSectors.includes("residential") && !organization.name.startsWith("Portefeuille de")), aliceWorkspaceOff);
  check("l'indicateur « moteur résidentiel » de l'écran Ajouter une propriété est éteint : le résidentiel garde son formulaire d'origine", aliceWorkspaceOff.data?.residentialEngine === false, aliceWorkspaceOff);
  const newcomerEmail = `secteurs-nouveau-${run}@journey.example`;
  ok("création d'un propriétaire sans organisation", await admin("POST", "/api/users", { firstName: "Nina", lastName: "Secteurs", email: newcomerEmail, password: state.password, role: "manager" }));
  const { session: D0, response: d0In } = await signIn(newcomerEmail);
  ok("il se connecte", d0In);
  const newcomer = await D0("GET", "/api/workspace");
  check("aucune organisation n'est créée pour lui : l'installation reste à faire", newcomer.status === 200 && (newcomer.data?.organizations ?? []).length === 0 && newcomer.data?.setupRequired === true, newcomer);
  status("le moteur résidentiel répond comme avant : écrans d'origine", await D0("GET", "/api/sectors/residential/properties"), 404, "sector_uses_original_screens");
  status("et l'ouverture directe du résidentiel ne crée toujours rien", await D0("GET", "/api/sectors/residential/dashboard"), 403, "not_member");
  const stillNone = await D0("GET", "/api/workspace");
  check("après ces visites, toujours aucune organisation", (stillNone.data?.organizations ?? []).length === 0, stillNone);

  console.log(`\n${passes} réussies, ${failures} échecs`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
