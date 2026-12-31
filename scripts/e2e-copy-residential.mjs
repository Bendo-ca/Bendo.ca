import { verifyTestAdmin } from "./ci-mfa.mjs";
/**
 * Vérifie l'outil de copie du résidentiel d'origine vers le moteur (`npm run residential:copy`), en trois temps
 * lancés par scripts/run-copy-stage.sh (ou par la CI) :
 *
 *   PHASE=prepare  (serveur interrupteur ÉTEINT)  crée deux propriétaires avec propriété, logements, locataire, bail, factures ;
 *   PHASE=dry      (serveur interrupteur ÉTEINT)  après l'essai à blanc : rien n'a été écrit (aucune organisation, rien de visible) ;
 *   PHASE=applied  (serveur interrupteur ALLUMÉ)  après la copie : le moteur contient tout, une seule ligne par fiche, isolation, montants ;
 *   PHASE=off      (serveur interrupteur ÉTEINT)  après la copie : l'écran d'origine est intact, rien n'est doublé ;
 *   PHASE=again    (serveur interrupteur ALLUMÉ)  après une 2e copie : rien n'a été dupliqué.
 *
 * À lancer APRÈS scripts/e2e-journey.mjs (compte administrateur dans JOURNEY_STATE_FILE).
 * Ne jamais le pointer vers une vraie installation : il crée des comptes et des données.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const BASE = process.env.BASE_URL || "http://localhost:3002";
const PHASE = process.env.PHASE || "prepare";
const STATE_FILE = process.env.JOURNEY_STATE_FILE;
const COPY_STATE = process.env.COPY_STATE_FILE || "/tmp/copy-state.json";
const MAIL_FILE = process.env.MAIL_SINK_FILE;
if (!STATE_FILE || !existsSync(STATE_FILE)) throw new Error("JOURNEY_STATE_FILE (écrit par e2e-journey.mjs) est requis");
const state = JSON.parse(readFileSync(STATE_FILE, "utf8"));

let passes = 0;
let failures = 0;

function client(extraHeaders = {}) {
  const jar = new Map();
  return async function call(method, path, body, headers = {}) {
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const response = await fetch(BASE + path, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
      headers: {
        Origin: BASE,
        ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
        ...extraHeaders,
        ...headers,
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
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
    return { status: response.status, json, data: json?.data ?? json, text, error: json?.error, message: json?.message };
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
const idOf = (value) => value?.id || value?._id;
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextAddress = 200;
async function signIn(email) {
  const session = client({ "X-Forwarded-For": `203.0.113.${nextAddress++}` });
  const response = await session("POST", "/api/auth/sign-in/email", { email, password: state.password });
  return { session, response };
}

function mails() {
  if (!MAIL_FILE || !existsSync(MAIL_FILE)) return [];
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

const portfolio = async (session, view) => {
  const response = await session("GET", `/api/portfolio/${view}?limit=200`);
  return { response, items: response.data?.items ?? [] };
};

// Empreinte d'une vue du portefeuille : ce qui doit rester identique entre l'original et sa copie (hors identifiants et libellés propres à chaque source).
const day10 = (value) => (value ? String(value).slice(0, 10) : "");
const signatures = {
  // Le statut « en attente d'approbation » n'existe pas dans le moteur (propre à la vitrine publique) : il n'entre pas dans l'empreinte.
  properties: (row) => [row.name, row.address, row.spaces, row.occupiedSpaces, row.inPlaceMonthlyCents].join("|"),
  // « Ancien locataire » : l'original le déduit des baux actifs, le moteur d'une fiche archivée. L'outil archive un locataire dont tous les baux sont terminés ; un bail seulement à signer ne l'archive pas.
  occupants: (row) => [row.name, row.email, row.activeAgreements, row.propertyName].join("|"),
  agreements: (row) => [row.partyName, row.propertyName, row.rateCents, row.ratePeriod, row.status, day10(row.startDate), day10(row.endDate)].join("|"),
  charges: (row) => [row.partyName, row.propertyName, row.amountCents, row.paidCents, row.status, day10(row.dueDate)].join("|"),
  // Étape 5. Le titre d'une inspection et la catégorie d'une demande d'entretien sont propres à chaque source : hors empreinte.
  maintenance: (row) => [row.title, row.propertyName, row.spaceLabel, row.partyName, row.priority, row.costCents, row.status, day10(row.date)].join("|"),
  inspections: (row) => [row.propertyName, row.partyName, row.status, day10(row.date)].join("|"),
  documents: (row) => [row.title, row.propertyName, row.status, day10(row.date)].join("|"),
};
const VIEWS = Object.keys(signatures);
// Les quatre premières vues sont copiées en entier (aucune ligne d'origine ne reste) ; les trois dernières gardent d'origine ce qui n'a pas d'équivalent (inspection annulée).
const CORE_VIEWS = ["properties", "occupants", "agreements", "charges"];
async function snapshot(session) {
  const out = {};
  for (const view of VIEWS) out[view] = (await portfolio(session, view)).items.map(signatures[view]).sort();
  return out;
}
const noDuplicates = (rows) => {
  const refs = rows.map((row) => row.legacyRef).filter(Boolean);
  return new Set(refs).size === refs.length;
};
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function propertyPayload(name, units) {
  return {
    name,
    description: "Immeuble créé pour vérifier l'outil de copie.",
    type: "duplex", status: "available",
    address: { street: "88 rue de la Copie", city: "Montreal", state: "QC", zipCode: "H2S 1R4", country: "Canada" },
    isMultiUnit: units.length > 1, totalUnits: units.length, bedrooms: 2, bathrooms: 1, squareFootage: 780, rentAmount: units[0].rentAmount, securityDeposit: 0,
    units: units.map((unit) => ({ unitType: "apartment", bathrooms: 1, squareFootage: 780, securityDeposit: 0, status: "available", images: [], ...unit })),
    amenities: [], images: [], attachments: [], laundry: "none", furnished: false, leaseTerm: "twelve_months_plus",
  };
}

async function prepare() {
  const run = randomBytes(3).toString("hex");
  const { session: admin, response: adminIn } = await signIn(state.adminEmail);
  ok("l'administrateur se connecte", adminIn);
  const people = {
    gaetan: { email: `copie-gaetan-${run}@journey.example`, first: "Gaëtan" },
    helene: { email: `copie-helene-${run}@journey.example`, first: "Hélène" },
  };
  for (const person of Object.values(people)) {
    ok(`création du compte ${person.first}`, await admin("POST", "/api/users", { firstName: person.first, lastName: `Copie${run}`, email: person.email, password: state.password, role: "manager" }));
  }
  const { session: gaetan, response: gIn } = await signIn(people.gaetan.email);
  ok("Gaëtan se connecte", gIn);
  const { session: helene, response: hIn } = await signIn(people.helene.email);
  ok("Hélène se connecte", hIn);

  const gName = `Duplex Copie ${run}`;
  const created = await gaetan("POST", "/api/properties", propertyPayload(gName, [
    { unitNumber: "1", bedrooms: 2, rentAmount: 1400.5 },
    { unitNumber: "2", bedrooms: 1, rentAmount: 950 },
  ]));
  ok("Gaëtan crée un duplex de deux logements", created);
  const property = created.data?.property ?? created.data;
  const propertyId = idOf(property);
  const unitIds = (property?.units ?? []).map(idOf);
  check("les deux logements ont un identifiant", unitIds.length === 2 && unitIds.every(Boolean), created);

  const hName = `Maison Copie ${run}`;
  const hCreated = await helene("POST", "/api/properties", propertyPayload(hName, [{ unitNumber: "1", bedrooms: 3, rentAmount: 1800 }]));
  ok("Hélène crée une maison sans bail", hCreated);
  const hPropertyId = idOf(hCreated.data?.property ?? hCreated.data);

  const tenantEmail = `copie-locataire-${run}@journey.example`;
  ok("Gaëtan invite un locataire", await gaetan("POST", "/api/tenants/invite", { email: tenantEmail, firstName: "Inès", lastName: `Locataire${run}`, phone: "+15142345611" }));
  const invitation = await waitForMail((m) => m.to.includes(tenantEmail));
  const token = (invitation?.text || invitation?.html || "").match(/setup-password\?token=([A-Za-z0-9_-]+)/)?.[1];
  check("le locataire reçoit son invitation", Boolean(token));
  ok("le locataire choisit son mot de passe", await client({ "X-Forwarded-For": "203.0.113.99" })("POST", "/api/auth/setup-password", { token, password: state.password, confirmPassword: state.password }));
  const { response: tenantIn } = await signIn(tenantEmail);
  ok("le locataire se connecte", tenantIn);
  const tenantId = tenantIn.json?.user?.id;

  const lease = await gaetan("POST", "/api/leases", {
    propertyId, unitId: unitIds[0], tenantId,
    startDate: day(-30), endDate: day(335),
    terms: { rentAmount: 1400.5, securityDeposit: 0, lateFee: 0, utilities: [], restrictions: [] },
  });
  ok("Gaëtan établit le bail", lease);
  const leaseId = idOf(lease.data?.lease ?? lease.data);
  const { session: tenantSession } = await signIn(tenantEmail);
  ok("le locataire signe le bail", await tenantSession("POST", `/api/leases/${leaseId}/sign`, { signature: "data:image/png;base64,iVBORw0KGgo=" }));
  const signedLease = await gaetan("GET", `/api/leases/${leaseId}`);
  check("le bail est actif après la signature", /"status":\s*"active"/.test(signedLease.text || ""), signedLease);

  const invoiceIds = [];
  for (const [index, due] of [[0, -20], [1, 10]]) {
    const invoice = await gaetan("POST", "/api/invoices", {
      tenantId, propertyId, unitId: unitIds[0], leaseId, category: "rent",
      issueDate: `${day(due - 5)}T12:00:00.000Z`, dueDate: `${day(due)}T12:00:00.000Z`,
      lineItems: [{ description: `Loyer ${index + 1}`, amount: 1400.5, type: "rent", quantity: 1, unitPrice: 1400.5 }],
      subtotal: 1400.5, totalAmount: 1400.5,
    });
    ok(`Gaëtan crée la facture ${index + 1}`, invoice);
    invoiceIds.push(idOf(invoice.data?.invoice ?? invoice.data));
  }

  // Étape 5 : entretien, inspections et documents d'origine (un de chaque statut utile à vérifier).
  const gaetanId = gIn.json?.user?.id;
  const maintenanceIds = [];
  const m1 = await tenantSession("POST", "/api/maintenance", { propertyId, unitId: unitIds[0], tenantId, title: `Fuite ${run}`, description: "Le robinet de la cuisine fuit.", priority: "high", category: "Plumbing" });
  ok("le locataire crée une demande d'entretien", m1);
  maintenanceIds.push(idOf(m1.data?.request ?? m1.data?.maintenanceRequest ?? m1.data));
  const m2 = await gaetan("POST", "/api/maintenance", { propertyId, unitId: unitIds[0], tenantId, title: `Peinture ${run}`, description: "Repeindre le salon.", priority: "low", category: "Painting", estimatedCost: 80.25 });
  ok("Gaëtan crée une seconde demande, avec un coût estimé", m2);
  maintenanceIds.push(idOf(m2.data?.request ?? m2.data?.maintenanceRequest ?? m2.data));
  const inspectionIds = [];
  // L'API refuse une date prévue passée à la création : on planifie dans le futur, puis on met à jour l'état.
  const inspectionBody = (extra = {}) => ({ propertyId, tenantId, leaseId, type: "move_in", status: "scheduled", scheduledDate: `${day(1)}T12:00:00.000Z`, inspectorId: gaetanId, items: [], ...extra });
  const i1 = await gaetan("POST", "/api/inspections", inspectionBody());
  ok("Gaëtan planifie une première inspection", i1);
  const i1Id = idOf(i1.data);
  const i1Done = await gaetan("PUT", `/api/inspections/${i1Id}`, {
    status: "completed", completedDate: `${day(0)}T12:00:00.000Z`, overallCondition: "good",
    items: [{ room: "Cuisine", item: "Évier", condition: "good", requiresAttention: false }, { room: "Salon", item: "Mur", condition: "fair", requiresAttention: true }],
    tenantSignature: { signature: "data:image/png;base64,SIGNATURE-LOCATAIRE", ipAddress: "203.0.113.7" },
  });
  ok("elle est terminée (un élément à corriger, signée)", i1Done);
  inspectionIds.push(i1Id);
  const i2 = await gaetan("POST", "/api/inspections", inspectionBody({ type: "routine" }));
  ok("Gaëtan planifie une seconde inspection (qui reste planifiée)", i2);
  inspectionIds.push(idOf(i2.data));
  const i3 = await gaetan("POST", "/api/inspections", inspectionBody({ type: "maintenance" }));
  ok("Gaëtan planifie une troisième inspection", i3);
  const cancelledInspectionId = idOf(i3.data);
  const i3Cancelled = await gaetan("PUT", `/api/inspections/${cancelledInspectionId}`, { status: "cancelled" });
  check("… puis l'annule (si l'API l'accepte)", i3Cancelled.status >= 200 && i3Cancelled.status < 300, i3Cancelled);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const form = new FormData();
  form.append("files", new Blob([png], { type: "image/png" }), `bail-copie-${run}.png`);
  form.append("type", "lease");
  form.append("category", "lease");
  const upload = await gaetan("POST", `/api/leases/${leaseId}/documents/upload`, form);
  ok("Gaëtan dépose un document sur le bail", upload);

  // Étape 6 : une candidature d'origine avec des données sensibles. Elle n'est jamais copiée ; la vue n'en montre qu'un résumé.
  const application = await gaetan("POST", "/api/applications", {
    propertyId, unitId: unitIds[1], applicantId: tenantId, status: "submitted",
    applicationFee: { amount: 0, status: "waived" },
    personalInfo: { firstName: "Candice", lastName: `Postulant${run}`, email: `candice-secret-${run}@journey.example`, phone: "514-555-0177", dateOfBirth: "1991-04-05", ssn: "123-45-6789" },
    employmentInfo: { employer: "Employeur secret", income: 987654 },
    emergencyContacts: [], previousAddresses: [], documents: [],
  });
  ok("Gaëtan enregistre une candidature (données sensibles comprises)", application);
  const applicationId = idOf(application.data?.application ?? application.data);

  const before = {
    properties: (await portfolio(gaetan, "properties")).items,
    agreements: (await portfolio(gaetan, "agreements")).items,
    charges: (await portfolio(gaetan, "charges")).items,
  };
  check("avant la copie, le portefeuille de Gaëtan ne montre que l'original", before.properties.length === 1 && before.properties.every((row) => row.source === "residential"));
  check("avant la copie, le bail est visible, avec au moins les deux factures", before.agreements.length === 1 && before.charges.length >= 2);

  // Empreinte de chaque portefeuille avant la copie : la copie doit lui ressembler à l'identique (montants, statuts, dates, liens).
  const balances = before.charges.map(row => row.amountCents - row.paidCents).sort((a,b)=>a-b);
  check("non-empty financial baseline in cents",balances.length>0 && balances.every(Number.isSafeInteger) && balances.some(v=>v>0));
  const snapshots = { gaetan: await snapshot(gaetan), helene: await snapshot(helene) };
  for (const [key, email] of [["journey", state.ownerEmail], ["other", state.otherEmail]]) {
    const { session, response } = await signIn(email);
    ok(`le compte « ${key} » du parcours principal se connecte`, response);
    snapshots[key] = await snapshot(session);
  }
  check("les propriétaires du parcours principal ont bien des données d'origine à copier", snapshots.journey.properties.length >= 1 && snapshots.journey.charges.length >= 1);

  writeFileSync(COPY_STATE, JSON.stringify({
    run, gaetan: people.gaetan.email, helene: people.helene.email, gName, hName, propertyId, hPropertyId, unitIds, tenantEmail, tenantId, leaseId, invoiceIds,
    chargeCount: before.charges.length, balances, snapshots, maintenanceIds, inspectionIds, cancelledInspectionId, applicationId,
  }));
}

async function loadCopyState() {
  if (!existsSync(COPY_STATE)) throw new Error("COPY_STATE_FILE absent : lancer PHASE=prepare d'abord");
  return JSON.parse(readFileSync(COPY_STATE, "utf8"));
}

async function dry() {
  const s = await loadCopyState();
  const { session: gaetan, response } = await signIn(s.gaetan);
  ok("Gaëtan se connecte", response);
  const workspace = await gaetan("GET", "/api/workspace");
  ok("l'espace de travail répond", workspace);
  const spaces = workspace.data?.workspaces ?? [];
  check("après l'essai à blanc, aucune organisation ni espace n'a été créé pour Gaëtan", spaces.length === 0, workspace);
  const props = await portfolio(gaetan, "properties");
  check("après l'essai à blanc, le portefeuille est inchangé (une ligne, d'origine)", props.items.length === 1 && props.items[0].source === "residential", props.response);
  if (existsSync("/tmp/copy-dry.json")) {
    const report = JSON.parse(readFileSync("/tmp/copy-dry.json", "utf8"));
    check("le rapport annonce un essai à blanc", report.mode === "dry-run");
    check("le rapport compte au moins 2 propriétaires et 2 propriétés à copier", report.owners >= 2 && report.counts.properties.toCreate >= 2, { status: 0, text: JSON.stringify(report.counts) });
    check("le rapport n'a aucune erreur", report.errors.length === 0, { status: 0, text: JSON.stringify(report.errors) });
    check("le rapport ne contient ni nom ni courriel", !JSON.stringify(report).includes(s.run) && !JSON.stringify(report).includes("@journey.example"));
  }
}

async function applied() {
  const s = await loadCopyState();
  const { session: gaetan, response: gIn } = await signIn(s.gaetan);
  ok("Gaëtan se connecte (interrupteur allumé)", gIn);
  const { session: helene, response: hIn } = await signIn(s.helene);
  ok("Hélène se connecte (interrupteur allumé)", hIn);

  const props = await portfolio(gaetan, "properties");
  const mine = props.items.filter((row) => row.name === s.gName);
  check("la propriété de Gaëtan apparaît une seule fois", mine.length === 1, props.response);
  check("… et c'est la copie du moteur (l'original est masqué)", mine[0]?.source === "sector" && mine[0]?.sector === "residential");
  check("… avec ses deux logements dont un occupé", mine[0]?.spaces === 2 && mine[0]?.occupiedSpaces === 1);
  check("… et le loyer en place en cents (1 400,50 $ → 140050)", mine[0]?.inPlaceMonthlyCents === 140050);
  check("aucune ligne d'origine ne reste dans le portefeuille de Gaëtan", props.items.every((row) => row.source === "sector"));

  const occupants = await portfolio(gaetan, "occupants");
  const tenant = occupants.items.find((row) => row.email === s.tenantEmail);
  check("le locataire apparaît une seule fois, rattaché à son logement", occupants.items.filter((row) => row.email === s.tenantEmail).length === 1 && tenant?.source === "sector" && tenant?.activeAgreements === 1);

  const agreements = await portfolio(gaetan, "agreements");
  check("le bail est copié (actif, 140050 par mois)", agreements.items.length === 1 && agreements.items[0].source === "sector" && agreements.items[0].status === "active" && agreements.items[0].rateCents === 140050 && agreements.items[0].ratePeriod === "month", agreements.response);

  const charges = await portfolio(gaetan, "charges");
  check("every outstanding balance matches the legacy ledger", sameList(charges.items.map(row => row.amountCents - row.paidCents).sort((a,b)=>a-b),s.balances));
  check("toutes les factures sont copiées en frais, une seule ligne chacune", charges.items.length === s.chargeCount && charges.items.every((row) => row.source === "sector"), charges.response);
  check("… dont une en retard et au moins une ouverte", charges.items.some((row) => row.amountCents === 140050 && row.status === "overdue") && charges.items.some((row) => row.amountCents === 140050 && row.status === "open"));

  // Fidélité : les quatre vues, pour quatre propriétaires, sont identiques à ce que montrait l'original avant la copie.
  const sessions = { gaetan, helene };
  for (const [key, email] of [["journey", state.ownerEmail], ["other", state.otherEmail]]) {
    const { session, response } = await signIn(email);
    ok(`le compte « ${key} » du parcours principal se connecte (interrupteur allumé)`, response);
    sessions[key] = session;
  }
  for (const [key, session] of Object.entries(sessions)) {
    const after = await snapshot(session);
    for (const view of VIEWS) {
      const same = sameList(after[view], s.snapshots[key][view]);
      check(`copie fidèle : ${key} / ${view} (${after[view].length} ligne(s)) identique à l'original`, same, same ? undefined : { status: 0, text: `avant ${JSON.stringify(s.snapshots[key][view]).slice(0, 400)} / après ${JSON.stringify(after[view]).slice(0, 400)}` });
    }
    const rows = (await Promise.all(CORE_VIEWS.map((view) => portfolio(session, view)))).flatMap((entry) => entry.items);
    check(`aucune ligne d'origine ne double la copie pour « ${key} »`, rows.every((row) => row.source === "sector"));
    const everything = (await Promise.all(VIEWS.map((view) => portfolio(session, view)))).map((entry) => entry.items);
    check(`aucune fiche n'apparaît deux fois (même référence d'origine) pour « ${key} », entretien, inspections et documents compris`, everything.every(noDuplicates));
  }

  // Étape 5 : entretien, inspections, documents.
  const maintenance = await portfolio(gaetan, "maintenance");
  const myRequests = maintenance.items.filter((row) => s.maintenanceIds.some((id) => row.legacyRef === `MaintenanceRequest:${id}`));
  check("les deux demandes d'entretien sont copiées, une seule ligne chacune, dans le résidentiel du moteur", myRequests.length === 2 && myRequests.every((row) => row.source === "sector" && row.sector === "residential"), maintenance.response);
  const leak = myRequests.find((row) => row.title === `Fuite ${s.run}`);
  check("… la demande du locataire garde sa priorité, son logement et son locataire", leak?.priority === "high" && leak?.spaceLabel === "1" && leak?.partyName?.includes("Inès"), { status: 0, text: JSON.stringify(leak) });
  const paint = myRequests.find((row) => row.title === `Peinture ${s.run}`);
  check("… et le coût estimé en cents (80,25 $ → 8025)", paint?.costCents === 8025, { status: 0, text: JSON.stringify(paint) });
  const inspections = await portfolio(gaetan, "inspections");
  const copiedInspections = inspections.items.filter((row) => s.inspectionIds.some((id) => row.legacyRef === `Inspection:${id}`));
  check("les deux inspections (terminée, planifiée) sont copiées, une ligne chacune", copiedInspections.length === 2 && copiedInspections.every((row) => row.source === "sector"), inspections.response);
  check("… l'inspection terminée avec un élément à corriger reste « à suivre »", copiedInspections.some((row) => row.statusDetail?.fr === "À corriger" && row.status === "open"), { status: 0, text: JSON.stringify(copiedInspections) });
  if (s.cancelledInspectionId) {
    const cancelled = inspections.items.find((row) => row.legacyRef === `Inspection:${s.cancelledInspectionId}`);
    check("l'inspection annulée n'a pas d'équivalent : elle reste visible d'origine, une seule fois", cancelled?.source === "residential" && cancelled?.status === "closed" && inspections.items.filter((row) => row.legacyRef === `Inspection:${s.cancelledInspectionId}`).length === 1, { status: 0, text: JSON.stringify(cancelled) });
  }
  const documents = await portfolio(gaetan, "documents");
  check("le document du bail est copié, sans doublon d'origine", documents.items.length >= 1 && documents.items.every((row) => row.source === "sector"), documents.response);
  check("aucun lien de fichier ni signature ne figure dans les vues copiées", !/signature|203\.0\.113\.7|private\.example|https?:\/\//i.test(JSON.stringify([maintenance.items, inspections.items, documents.items])), { status: 0, text: "fuite possible dans les vues" });
  // Étape 6 : la candidature n'est pas copiée (données sensibles) ; elle reste visible d'origine, une seule fois, en résumé.
  const applications = await portfolio(gaetan, "applications");
  const myApplications = applications.items.filter((row) => row.title === `Candice Postulant${s.run}`);
  check("la candidature d'origine reste visible, une seule fois, comme ligne d'origine", myApplications.length === 1 && myApplications[0].source === "residential" && myApplications[0].status === "open", applications.response);
  // (L'API des candidatures déposées depuis le tableau de bord ne garde pas le logement : seul l'immeuble est vérifié.)
  check("… avec l'immeuble demandé", myApplications[0]?.propertyName === s.gName, { status: 0, text: JSON.stringify({ propertyName: myApplications[0]?.propertyName, attendu: s.gName }) });
  check("… sans courriel, téléphone, naissance, NAS, revenu ni employeur", !/candice-secret|514-555-0177|1991|123-45-6789|987654|Employeur secret|ssn|income|email|phone/i.test(JSON.stringify(applications.items)), { status: 0, text: "fuite possible dans la vue" });
  check("Hélène ne voit pas la candidature de Gaëtan", !JSON.stringify((await portfolio(helene, "applications")).items).includes(`Postulant${s.run}`));
  const hMaintenance = await portfolio(helene, "maintenance");
  check("Hélène ne voit aucune demande d'entretien de Gaëtan", !JSON.stringify(hMaintenance.items).includes(`Fuite ${s.run}`) && !JSON.stringify((await portfolio(helene, "documents")).items).includes(`bail-copie`) && !JSON.stringify((await portfolio(helene, "inspections")).items).includes(s.gName), hMaintenance.response);
  const forgedRecord = await gaetan("POST", "/api/sectors/residential/records", { kind: "work_order", title: "Bon forgé", status: "open", data: {}, legacyRef: "MaintenanceRequest:forged" });
  ok("l'API crée un bon de travail ordinaire", forgedRecord);
  const forgedRecordDoc = forgedRecord.data?.data ?? forgedRecord.data;
  check("… sans retenir `legacyRef` envoyé dans la requête", forgedRecordDoc && !("legacyRef" in forgedRecordDoc), forgedRecord);

  const spaces = await gaetan("GET", "/api/sectors/residential/spaces?limit=100");
  ok("le moteur liste les logements", spaces);
  const spaceList = spaces.data?.data ?? spaces.data?.items ?? spaces.json?.data ?? [];
  check("le logement loué est « occupé » et l'autre « vacant »", Array.isArray(spaceList) && spaceList.filter((space) => space.status === "occupied").length === 1 && spaceList.filter((space) => space.status === "vacant").length === 1, spaces);

  const helenesProps = await portfolio(helene, "properties");
  const hMine = helenesProps.items.filter((row) => row.name === s.hName);
  check("la maison d'Hélène est copiée dans SON organisation, sans occupant", hMine.length === 1 && hMine[0].source === "sector" && hMine[0].occupiedSpaces === 0);
  check("Hélène ne voit rien de Gaëtan", !JSON.stringify(helenesProps.items).includes(s.gName) && !JSON.stringify((await portfolio(helene, "occupants")).items).includes(s.tenantEmail));
  check("Gaëtan ne voit rien d'Hélène", !JSON.stringify(props.items).includes(s.hName));

  const gWorkspace = await gaetan("GET", "/api/workspace");
  const gOrgs = new Set((gWorkspace.data?.workspaces ?? []).map((workspace) => workspace.organizationId));
  check("Gaëtan a une seule organisation (pas de doublon)", gOrgs.size === 1, gWorkspace);

  // Les champs réservés à l'outil de copie ne s'écrivent pas par l'API ordinaire.
  const forged = await gaetan("POST", "/api/sectors/residential/parties", { kind: "tenant", name: "Occupant forgé", legacyRef: "User:forged", userId: "forged-user" });
  ok("l'API crée un occupant ordinaire", forged);
  const forgedDoc = forged.data?.data ?? forged.data;
  check("… sans retenir `legacyRef` ni `userId` envoyés dans la requête", forgedDoc && !("legacyRef" in forgedDoc) && !("userId" in forgedDoc), forged);
  const reserved = await gaetan("POST", "/api/sectors/residential/charges", { kind: "rent", description: "Frais forgé", amountCents: 100, dueDate: day(5), reference: "legacy:Invoice:forged" });
  check("le préfixe de référence « legacy: » est réservé à l'outil de copie (400)", reserved.status === 400, reserved);
  const own = await gaetan("POST", "/api/sectors/residential/charges", { kind: "rent", description: "Frais ordinaire", amountCents: 100, dueDate: day(5), reference: "MA-REF-1" });
  ok("une référence ordinaire reste acceptée", own);

  // L'original est intact : les anciens écrans voient toujours tout, aux mêmes montants.
  const legacyProps = await gaetan("GET", "/api/properties");
  check("l'écran d'origine « propriétés » montre toujours la propriété", (legacyProps.text || "").includes(s.gName), legacyProps);
  const legacyLeases = await gaetan("GET", "/api/leases");
  check("l'écran d'origine « baux » montre toujours le bail", (legacyLeases.text || "").includes(s.leaseId), legacyLeases);
  for (const invoiceId of s.invoiceIds) {
    const invoice = await gaetan("GET", `/api/invoices/${invoiceId}`);
    check("la facture d'origine est intacte (1 400,50 $, non payée)", invoice.status === 200 && /1400\.5/.test(invoice.text || "") && !/"status":\s*"paid"/.test(invoice.text || ""), invoice);
  }
}

async function off() {
  const s = await loadCopyState();
  const { session: gaetan, response } = await signIn(s.gaetan);
  ok("Gaëtan se connecte (interrupteur éteint)", response);
  const props = await portfolio(gaetan, "properties");
  check("interrupteur éteint : le portefeuille montre l'original, une seule fois", props.items.length === 1 && props.items[0].source === "residential" && props.items[0].name === s.gName, props.response);
  const charges = await portfolio(gaetan, "charges");
  check("interrupteur éteint : les factures d'origine, sans doublon", charges.items.length === s.chargeCount && charges.items.every((row) => row.source === "residential"), charges.response);
  for (const view of VIEWS) {
    const same = sameList((await portfolio(gaetan, view)).items.map(signatures[view]).sort(), s.snapshots.gaetan[view]);
    check(`interrupteur éteint : « ${view} » est exactement comme avant la copie`, same);
  }
  check("interrupteur éteint : la candidature d'origine est visible, une seule fois", (await portfolio(gaetan, "applications")).items.filter((row) => row.title === `Candice Postulant${s.run}`).length === 1);
  const engine = await gaetan("GET", "/api/sectors/residential/properties");
  check("interrupteur éteint : le moteur résidentiel reste fermé", engine.status === 404 || engine.status === 403 || engine.status === 400, engine);
}

async function again() {
  const s = await loadCopyState();
  const { session: gaetan, response } = await signIn(s.gaetan);
  ok("Gaëtan se connecte", response);
  const props = await portfolio(gaetan, "properties");
  check("après une 2e copie : toujours une seule propriété", props.items.filter((row) => row.name === s.gName).length === 1);
  check("après une 2e copie : toujours le même nombre de factures (+1 frais ordinaire), 1 bail", (await portfolio(gaetan, "charges")).items.length === s.chargeCount + 1 && (await portfolio(gaetan, "agreements")).items.length === 1);
  check("après une 2e copie : toujours 1 locataire", (await portfolio(gaetan, "occupants")).items.filter((row) => row.email === s.tenantEmail).length === 1);
  const requests = (await portfolio(gaetan, "maintenance")).items.filter((row) => [`Fuite ${s.run}`, `Peinture ${s.run}`].includes(row.title));
  check("après une 2e copie : toujours une seule ligne par demande d'entretien", requests.length === 2);
  check("après une 2e copie : toujours une seule candidature d'origine", (await portfolio(gaetan, "applications")).items.filter((row) => row.title === `Candice Postulant${s.run}`).length === 1);
  {
    const report = JSON.parse(readFileSync("/tmp/copy-again.json", "utf8"));
    const created = Object.values(report.counts).reduce((total, entry) => total + entry.toCreate, 0);
    check("le rapport de la 2e copie ne crée rien", created === 0, { status: 0, text: JSON.stringify(report.counts) });
    check("… et compte les fiches déjà copiées", report.counts.properties.existing >= 2 && report.counts.charges.existing >= 2, { status: 0, text: JSON.stringify(report.counts) });
  }
}

const phases = { prepare, dry, applied, off, again };
console.log(`Copie du résidentiel : phase « ${PHASE} » sur ${BASE}`);
if (!phases[PHASE]) throw new Error(`phase inconnue : ${PHASE}`);
phases[PHASE]()
  .then(() => {
    console.log(`\n${passes} réussies, ${failures} échecs`);
    process.exitCode = failures ? 1 : 0;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
