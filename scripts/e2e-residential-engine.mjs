import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * Vérifie le moteur « Résidentiel » contre un serveur démarré avec RESIDENTIAL_ENGINE_ENABLED=true :
 * organisation créée automatiquement pour chaque propriétaire (sans doublon, même en requêtes simultanées),
 * résidentiel inclus d'office (hors limite de l'abonnement), parcours complet du moteur (propriété, logement,
 * locataire, bail, loyers du mois), étanchéité entre propriétaires et cohérence avec le portefeuille.
 *
 * À lancer APRÈS scripts/e2e-journey.mjs : il réutilise le compte administrateur écrit dans JOURNEY_STATE_FILE.
 *
 *   RESIDENTIAL_ENGINE_ENABLED=true (sur le serveur)
 *   JOURNEY_STATE_FILE=/tmp/journey-state.json BASE_URL=http://localhost:3000 node scripts/e2e-residential-engine.mjs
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
const R = "/api/sectors/residential";
// Nom de famille propre à cette exécution : les noms d'organisation (« Portefeuille de … ») ne se confondent jamais entre deux essais.
const LAST = `Moteur${run}`;

async function main() {
  console.log("0. Comptes de test");
  const { session: admin, response: adminIn } = await signIn(state.adminEmail);
  ok("l'administrateur se connecte", adminIn);
  const people = {
    dora: { email: `moteur-dora-${run}@journey.example`, first: "Dora", role: "manager" },
    eric: { email: `moteur-eric-${run}@journey.example`, first: "Éric", role: "manager" },
    fanny: { email: `moteur-fanny-${run}@journey.example`, first: "Fanny", role: "manager" },
  };
  for (const person of Object.values(people)) {
    ok(`création du compte ${person.first}`, await admin("POST", "/api/users", { firstName: person.first, lastName: LAST, email: person.email, password: state.password, role: person.role }));
  }
  const sessions = {};
  for (const [key, person] of Object.entries(people)) {
    const { session, response } = await signIn(person.email);
    ok(`${person.first} se connecte`, response);
    sessions[key] = session;
  }
  const { dora, eric, fanny } = sessions;

  console.log("1. Organisation automatique");
  status("sans session, l'espace de travail est fermé", await client({ "X-Forwarded-For": "203.0.113.141" })("GET", "/api/workspace"), 401);
  const first = await dora("GET", "/api/workspace");
  ok("Dora ouvre son espace de travail", first);
  const doraOrgs = first.data?.organizations ?? [];
  check("une organisation est créée pour Dora, au résidentiel seulement", doraOrgs.length === 1 && doraOrgs[0].enabledSectors.length === 1 && doraOrgs[0].enabledSectors[0] === "residential", first);
  check("elle s'appelle « Portefeuille de Dora … », Dora en est l'administratrice, abonnement de base", doraOrgs[0]?.name === `Portefeuille de Dora ${LAST}` && doraOrgs[0]?.role === "org_owner" && doraOrgs[0]?.plan === "essential" && doraOrgs[0]?.sectorLimit === 1, first);
  check("le résidentiel est son espace actif et l'installation n'est plus à faire", first.data?.activeWorkspace?.sector === "residential" && first.data?.setupRequired === false, first);
  check("l'écran « Ajouter une propriété » est informé que le moteur est allumé (le résidentiel y ouvre son secteur)", first.data?.residentialEngine === true, first);
  const orgDora = doraOrgs[0]?.organizationId;
  const burst = await Promise.all(Array.from({ length: 6 }, () => dora("GET", "/api/workspace")));
  check("six ouvertures simultanées ne créent aucun doublon", burst.every((reply) => reply.status === 200 && reply.data?.organizations?.length === 1 && reply.data.organizations[0].organizationId === orgDora), burst[0]);
  const second = await dora("GET", "/api/workspace");
  check("rouvrir plus tard donne la même organisation", second.data?.organizations?.length === 1 && second.data.organizations[0].organizationId === orgDora, second);
  const adminList = await admin("GET", `/api/admin/organizations?search=${encodeURIComponent(`Portefeuille de Dora ${LAST}`)}`);
  check("côté administrateur, une seule organisation porte le nom de Dora", adminList.status === 200 && (adminList.data ?? []).filter((row) => row.name === `Portefeuille de Dora ${LAST}`).length === 1, adminList);

  console.log("2. Un propriétaire qui a déjà une organisation la garde");
  const ericOrg = await eric("POST", "/api/workspace", { action: "create", name: `Groupe Éric ${run}`, sectors: ["commercial"] });
  ok("Éric crée d'abord son espace commercial", ericOrg);
  const ericWs = await eric("GET", "/api/workspace");
  const ericOrgs = ericWs.data?.organizations ?? [];
  check("Éric n'a toujours qu'une organisation : le résidentiel s'y ajoute", ericOrgs.length === 1 && ericOrgs[0].organizationId === ericOrg.data?.organizationId && ericOrgs[0].enabledSectors.includes("commercial") && ericOrgs[0].enabledSectors.includes("residential"), ericWs);
  check("son espace actif reste le commercial : le résidentiel ne devient jamais l'espace par défaut", ericWs.data?.activeWorkspace?.sector === "commercial", ericWs);
  check("le résidentiel passe après les autres espaces", (ericWs.data?.workspaces ?? []).at(-1)?.sector === "residential", ericWs);

  console.log("3. L'ouverture directe du résidentiel suffit aussi");
  const fannyFirst = await fanny("GET", `${R}/properties`);
  check("Fanny, qui n'avait encore rien ouvert, reçoit son organisation et une liste vide", fannyFirst.status === 200 && Array.isArray(fannyFirst.data?.items ?? fannyFirst.data), fannyFirst);
  const fannyWs = await fanny("GET", "/api/workspace");
  check("une seule organisation pour Fanny", fannyWs.data?.organizations?.length === 1 && fannyWs.data.organizations[0].enabledSectors.includes("residential"), fannyWs);

  console.log("4. L'administrateur Bendo n'en reçoit pas (les locataires non plus : voir les tests unitaires et le parcours des locataires)");
  const adminWs = await admin("GET", "/api/workspace");
  check("l'administrateur Bendo n'a aucune organisation automatique", adminWs.status === 200 && (adminWs.data?.organizations ?? []).every((organization) => !organization.name.startsWith("Portefeuille de")), adminWs);
  status("l'administrateur Bendo n'ouvre pas le moteur résidentiel sans en être membre", await admin("GET", `${R}/properties`), 403, "not_member");
  const adminOrgSearch = await admin("GET", `/api/admin/organizations?search=${encodeURIComponent("Portefeuille de Admin")}`);
  check("aucune organisation n'a été créée au nom de l'administrateur", adminOrgSearch.status === 200 && (adminOrgSearch.data ?? []).length === 0, adminOrgSearch);

  console.log("5. Le résidentiel ne compte pas dans l'abonnement");
  status("abonnement de base : le résidentiel + un premier secteur s'ouvrent", await dora("POST", "/api/workspace", { action: "add-sector", organizationId: orgDora, sector: "commercial" }), 201);
  status("mais un deuxième secteur payant dépasse l'abonnement", await dora("POST", "/api/workspace", { action: "add-sector", organizationId: orgDora, sector: "industrial" }), 403, "sector_not_in_plan");
  const afterAdd = (await dora("GET", "/api/workspace")).data?.organizations?.[0];
  check("l'organisation de Dora compte résidentiel + commercial, limite d'un secteur payant", afterAdd?.enabledSectors?.length === 2 && afterAdd.sectorLimit === 1, afterAdd);
  status("le résidentiel reste utilisable une fois le secteur payant ouvert", await dora("GET", `${R}/dashboard`), 200);
  status("le secteur payant est utilisable", await dora("GET", "/api/sectors/commercial/dashboard"), 200);
  ok("une place achetée ouvre un deuxième secteur payant", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgDora, plan: "essential", extraSectorSlots: 1 }));
  status("le deuxième secteur payant s'ouvre", await dora("POST", "/api/workspace", { action: "add-sector", organizationId: orgDora, sector: "industrial" }), 201);
  ok("retour à l'abonnement de base", await admin("POST", "/api/workspace", { action: "set-plan", organizationId: orgDora, plan: "essential", extraSectorSlots: 0 }));
  status("après rétrogradation, le résidentiel reste ouvert", await dora("GET", `${R}/dashboard`), 200);
  status("le premier secteur payant reste ouvert", await dora("GET", "/api/sectors/commercial/dashboard"), 200);
  status("le deuxième secteur payant se ferme sans rien supprimer", await dora("GET", "/api/sectors/industrial/dashboard"), 403, "sector_not_in_plan");

  console.log("6. Parcours complet du moteur résidentiel");
  const property = await dora("POST", `${R}/properties`, { name: "Triplex rue Saint-Denis", attributes: { buildingType: "triplex", yearBuilt: 1962, parkingSpaces: 2 } });
  ok("création d'une propriété", property);
  const propertyId = idOf(property.data);
  status("un type d'immeuble inconnu est refusé", await dora("POST", `${R}/properties`, { name: "X", attributes: { buildingType: "château" } }), 400);
  const unit = await dora("POST", `${R}/spaces`, { propertyId, code: "1", spaceType: "three_and_half", listRateCents: 135000, attributes: { bedrooms: 1, bathrooms: 1, floor: "1" } });
  ok("création d'un logement 3 ½", unit);
  const unitId = idOf(unit.data);
  status("un type de logement inconnu est refusé", await dora("POST", `${R}/spaces`, { propertyId, code: "9", spaceType: "bureau" }), 400);
  const tenant = await dora("POST", `${R}/parties`, { kind: "tenant", name: "Léa Gagnon", email: "lea@example.com", attributes: { preferredLanguage: "fr" } });
  ok("création d'un locataire", tenant);
  const tenantId = idOf(tenant.data);
  status("une langue inconnue est refusée", await dora("POST", `${R}/parties`, { kind: "tenant", name: "Y", attributes: { preferredLanguage: "klingon" } }), 400);
  const lease = await dora("POST", `${R}/agreements`, { spaceId: unitId, partyId: tenantId, agreementType: "lease", status: "active", startDate: day(-200), rateCents: 135000, terms: { paymentDay: 1, includedServices: "Chauffage" } });
  ok("bail actif, sans date de fin (durée indéterminée)", lease);
  status("un statut de bail inconnu est refusé", await dora("POST", `${R}/agreements`, { spaceId: unitId, partyId: tenantId, agreementType: "lease", status: "signed", startDate: day(-5), rateCents: 100000 }), 400);
  status("un jour de paiement impossible est refusé", await dora("POST", `${R}/agreements`, { spaceId: unitId, partyId: tenantId, agreementType: "lease", status: "draft", startDate: day(-5), rateCents: 100000, terms: { paymentDay: 40 } }), 400);
  status("deux baux actifs sur le même logement se chevauchent : refusé", await dora("POST", `${R}/agreements`, { spaceId: unitId, partyId: tenantId, agreementType: "lease", status: "active", startDate: day(-30), rateCents: 100000 }), 409);
  const month = await dora("POST", `${R}/actions/generate-monthly-charges`, { month: ymOf() });
  check("le loyer du mois est généré : un frais de 1 350 $", month.status === 200 && month.data?.created === 1 && month.data?.totalCents === 135000, month);
  const again = await dora("POST", `${R}/actions/generate-monthly-charges`, { month: ymOf() });
  check("relancer le mois ne crée aucun doublon", again.status === 200 && again.data?.created === 0, again);
  status("les frais encadrés par la loi ne sont pas offerts (frais de retard)", await dora("POST", `${R}/charges`, { agreementId: idOf(lease.data), kind: "late_fee", description: "x", amountCents: 5000, dueDate: day(0) }), 400);
  status("ni le dépôt de garantie", await dora("POST", `${R}/charges`, { agreementId: idOf(lease.data), kind: "security_deposit", description: "x", amountCents: 135000, dueDate: day(0) }), 400);
  const dash = await dora("GET", `${R}/dashboard`);
  check("le tableau de bord compte 1 logement occupé sur 1, loyer en place 1 350 $", dash.status === 200 && dash.data?.occupancy?.occupiedSpaces === 1 && dash.data?.occupancy?.inPlaceMonthlyCents === 135000, dash);
  const profileSeen = await dora("GET", `${R}/properties?limit=5`);
  check("la propriété est dans la liste de Dora", (profileSeen.data?.items ?? profileSeen.data ?? []).some?.((row) => idOf(row) === propertyId), profileSeen);

  console.log("7. Étanchéité entre propriétaires");
  const ericList = await eric("GET", `${R}/properties`);
  check("Éric ne voit pas la propriété de Dora", ericList.status === 200 && !JSON.stringify(ericList.data).includes(propertyId), ericList);
  status("Éric ne peut pas la lire par son identifiant", await eric("GET", `${R}/properties/${propertyId}`), 404);
  status("Éric ne peut pas la modifier", await eric("PATCH", `${R}/properties/${propertyId}`, { name: "Pris" }), 404);
  const fannyDash = await fanny("GET", `${R}/dashboard`);
  check("Fanny a un tableau de bord vide", fannyDash.status === 200 && fannyDash.data?.counts?.properties === 0, fannyDash);
  status("sans session, le moteur résidentiel est fermé", await client({ "X-Forwarded-For": "203.0.113.142" })("GET", `${R}/properties`), 401);

  console.log("8. Cohérence avec le portefeuille et les cartes");
  const view = await dora("GET", "/api/portfolio/properties?limit=200");
  const rows = view.data?.items ?? [];
  const mine = rows.find((row) => row.id === propertyId);
  check("la propriété de Dora est dans « Mes propriétés », secteur résidentiel, source moteur", Boolean(mine) && mine.sector === "residential" && mine.source === "sector", view);
  check("le portefeuille d'Éric ne contient pas la propriété de Dora", !JSON.stringify((await eric("GET", "/api/portfolio/properties?limit=200")).data).includes(propertyId));
  const agreements = await dora("GET", "/api/portfolio/agreements?limit=200");
  check("le bail est dans le portefeuille, vocabulaire « Bail »", (agreements.data?.items ?? []).some((row) => row.sector === "residential" && row.type?.fr === "Bail"), agreements);
  const overview = await dora("GET", "/api/sectors/overview");
  check("la vue d'ensemble n'affiche pas deux cartes résidentielles", overview.status === 200 && (overview.data?.sectors ?? []).every((entry) => entry.sector !== "residential"), overview);

  console.log("9. Le résidentiel d'origine n'est pas touché");
  status("l'écran d'origine des propriétés répond toujours pour Dora", await dora("GET", "/api/properties"), 200);
  status("le tableau de bord d'origine répond toujours pour l'administrateur", await admin("GET", "/api/properties"), 200);

  console.log(`\n${passes} réussies, ${failures} échecs`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
