const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function buildCompleteMasterPdf(outputPath) {
  const doc = new PDFDocument({
    margin: 40,
    size: "A4",
    bufferPages: true,
  });

  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  const PRIMARY = "#0F172A";    // Slate 900
  const BRAND = "#1E3A8A";      // Deep Navy Blue
  const SECONDARY = "#2563EB";  // Royal Blue
  const ACCENT = "#0D9488";     // Teal
  const DARK = "#1E293B";       // Body Text
  const LIGHT_BG = "#F8FAFC";   // Card BG
  const BORDER = "#CBD5E1";

  function addHeaderBanner(title, subtitle) {
    doc.rect(0, 0, 595.28, 105).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(16).font("Helvetica-Bold").text(title, 40, 26, { width: 515 });
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(9.5).font("Helvetica").text(subtitle, 40, 62, { width: 515 });
    }
    doc.y = 120;
  }

  function addChapterHeader(num, title) {
    doc.moveDown(0.6);
    doc.fillColor(BRAND).fontSize(13).font("Helvetica-Bold").text(`CHAPITRE ${num} : ${title.toUpperCase()}`);
    doc.strokeColor(SECONDARY).lineWidth(2).moveTo(40, doc.y + 3).lineTo(555, doc.y + 3).stroke();
    doc.moveDown(0.5);
    doc.fillColor(DARK).font("Helvetica").fontSize(9);
  }

  function addSubHeader(title) {
    doc.moveDown(0.4);
    doc.fillColor(SECONDARY).fontSize(10.5).font("Helvetica-Bold").text(title);
    doc.moveDown(0.3);
    doc.fillColor(DARK).font("Helvetica").fontSize(9);
  }

  function addBox(title, content) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(8.5);
    const textHeight = doc.heightOfString(content, { width: 495 });
    const boxHeight = textHeight + (title ? 24 : 14);

    if (startY + boxHeight > 740) {
      doc.addPage();
      return addBox(title, content);
    }

    doc.roundedRect(40, startY, 515, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);
    doc.fillColor(DARK);

    let textY = startY + 6;
    if (title) {
      doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9).text(title, 50, textY);
      textY += 13;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(8.5).text(content, 50, textY, { width: 495 });
    doc.y = startY + boxHeight + 8;
  }

  function addTable(headers, rows) {
    const startY = doc.y;
    const colWidth = 515 / headers.length;
    doc.font("Helvetica-Bold").fontSize(8);

    doc.rect(40, startY, 515, 18).fill(BRAND);
    headers.forEach((h, i) => {
      doc.fillColor("#FFFFFF").text(h, 45 + i * colWidth, startY + 4, { width: colWidth - 10, align: "left" });
    });

    let currentY = startY + 18;
    doc.font("Helvetica").fontSize(7.5);

    rows.forEach((row, rowIndex) => {
      const rowHeight = 16;
      if (currentY + rowHeight > 740) {
        doc.addPage();
        currentY = 45;
      }

      if (rowIndex % 2 === 1) {
        doc.rect(40, currentY, 515, rowHeight).fill("#F1F5F9");
      }
      doc.rect(40, currentY, 515, rowHeight).strokeColor(BORDER).stroke();

      row.forEach((cell, i) => {
        doc.fillColor(DARK).text(String(cell), 45 + i * colWidth, currentY + 3, { width: colWidth - 10 });
      });

      currentY += rowHeight;
    });

    doc.y = currentY + 8;
  }

  // =========================================================================
  // PAGE 1: COUVERTURE & SOMMAIRE UNIFIÉ
  // =========================================================================
  addHeaderBanner("DOCUMENTATION MASTER SPÉCIFICATION UNIFIÉE DE A À Z", "Bendo.ca / PropertyPro — Manuel Global : Vision, Matrice de Scores, UML, Tables SQL, Dev/Prod & Code");

  doc.fillColor(DARK).fontSize(9.5).font("Helvetica");
  doc.text("Auteurs : Équipe de Direction & Lead Architecture Bendo.ca | Version : 3.0.0 (MySQL / Prisma / Next.js 16)", 40, 125);
  doc.text("Branche Git : master / sif | Hôte Local : XAMPP MySQL (Port 3306) | Hôte Prod : Cloud Managed MySQL", 40, 138);
  doc.y = 155;

  addBox("À PROPOS DU MANUEL MASTER UNIFIÉ", 
    "Ce document regroupe L'INTÉGRALITÉ des analyses stratégiques, diagrammes et spécifications de Bendo.ca.\n" +
    "Il réunit la vision produit, l'analyse SWOT, la matrice des fonctionnalités avec scores d'importance (1-10), le schéma de données Dev vs Prod sur Master, le grand diagramme de classes UML (14 classes), le dictionnaire des tables SQL, les diagrammes de séquence, le guide Git et le code des services."
  );

  addChapterHeader(1, "Vision Produit & Besoins Clients");
  addBox("Matrice des Besoins Utilisateurs",
    "• Propriétaires & Gestionnaires : Facturation automatique des loyers, quittances PDF, suivi d'occupation, journal d'audit légal.\n" +
    "• Locataires : Portail 24/7, paiements Stripe/PayPal/Paystack/Razorpay, ticketing de maintenance et notifications.\n" +
    "• Techniciens : Feed d'interventions priorisé (URGENT, HIGH, MEDIUM, LOW) et suivi du statut (OPEN -> IN_PROGRESS -> RESOLVED)."
  );

  // =========================================================================
  // PAGE 2: MATRICE DES SCORES D'IMPORTANCE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("MATRICE DES FONCTIONNALITÉS & SCORES D'IMPORTANCE", "Hiérarchisation Stratégique des Modules Bendo.ca");

  addChapterHeader(2, "Matrice de Scores d'Importance (1 à 10)");
  const featureHeaders = ["ID", "Module", "Priorité", "Score", "Valeur", "Effort", "Statut"];
  const featureRows = [
    ["F-01", "Authentification RBAC & Sessions", "P1 - Crise", "10 / 10", "Haute", "Moyen", "Complété"],
    ["F-02", "Schéma & Migration MySQL (Prisma)", "P1 - Crise", "10 / 10", "Haute", "Moyen", "Complété"],
    ["F-03", "Gestion Immeubles & Unités", "P1 - Crise", "9.5 / 10", "Haute", "Moyen", "Complété"],
    ["F-04", "Gestion Cycle de Vie des Baux", "P1 - Crise", "9.5 / 10", "Haute", "Élevé", "Complété"],
    ["F-05", "Facturation Automatique & Retards", "P1 - Crise", "9.0 / 10", "Haute", "Élevé", "Complété"],
    ["F-06", "Paiements Multi-Passerelles (Stripe)", "P2 - Majeur", "8.5 / 10", "Haute", "Élevé", "Complété"],
    ["F-07", "Ticketing & Maintenance", "P2 - Majeur", "8.0 / 10", "Moyenne", "Moyen", "Complété"],
    ["F-08", "Génération Reçus PDF & Quittances", "P2 - Majeur", "7.5 / 10", "Moyenne", "Faible", "Complété"],
    ["F-09", "Journal d'Audit de Sécurité", "P3 - Qualité", "7.0 / 10", "Moyenne", "Faible", "Complété"],
  ];
  addTable(featureHeaders, featureRows);

  addChapterHeader(2.2, "Analyse Strategique SWOT / FFOM");
  addBox("Analyse SWOT Synthétique",
    "FORCES : Stack Next.js 16 + React 19, typage Prisma ORM v7, Better Auth RBAC, paiements Stripe/PayPal.\n" +
    "FAIBLESSES : Synchronisation requise des migrations Prisma (npx prisma db push) entre développeurs.\n" +
    "OPPORTUNITÉS : Scoring de crédit locataire via IA, application PWA mobile native.\n" +
    "MENACES : Exigences de sécurité bancaire et conformité PCI-DSS."
  );

  // =========================================================================
  // PAGE 3: DEV VS PROD DATA ARCHITECTURE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("ARCHITECTURE DES DONNÉES : DEV VS PROD SUR MASTER", "Gestion de l'Isolation des Données & Flux des Migrations Git");

  addChapterHeader(3, "Comparaison & Isolation des Données");
  const devProdHeaders = ["Dimension", "DEV (XAMPP Local)", "PROD (Cloud / Master)"];
  const devProdRows = [
    ["Hôte Base", "Localhost (XAMPP MySQL Port 3306)", "AWS RDS MySQL / PlanetScale"],
    ["Nom Base", "bendo_db (Local sur votre PC)", "bendo_prod_db (Base centrale Cloud)"],
    ["Isolation Data", "Données de test locales par dev. Pas d'impact inter-dev.", "Données réelles utilisateurs et clients sécurisées."],
    ["Source Schéma", "prisma/schema.prisma (Git Master)", "prisma/schema.prisma (Git Master)"],
    ["Commande Sync", "npx prisma db push", "npx prisma migrate deploy (CI/CD)"],
    ["Data Seeding", "npm run seed:demo-data (Données de test)", "Désactivé en production (Sécurité)"]
  ];
  addTable(devProdHeaders, devProdRows);

  const fluxText = 
    "FLUX DE SYNCHRONISATION ENTRE DEVELOPPEURS SUR MASTER :\n" +
    "1. Vous modifiez prisma/schema.prisma sur votre ordinateur.\n" +
    "2. Vous appliquez la modification sur votre XAMPP local : npx prisma db push.\n" +
    "3. Vous poussez sur master : git push origin master.\n" +
    "4. Votre collègue fait : git pull origin master && npx prisma db push.\n" +
    "-> Son serveur MySQL XAMPP local crée immédiatement les mêmes tables sans écraser ses données de test !";
  addBox("Mécanisme de Synchronisation du Schéma sur Master", fluxText);

  // =========================================================================
  // PAGE 4: LE GROS DIAGRAMME DE CLASSES UML
  // =========================================================================
  doc.addPage();
  addHeaderBanner("LE GROS DIAGRAMME DE CLASSES UML COMPLET (14 CLASSES)", "Représentation Globale des Modèles, Attributs et Méthodes");

  addChapterHeader(4, "Structure des Classes et Relations");

  const umlClassDetails = 
    "1. User : id [PK], email [Unique], name, firstName, lastName, role (ADMIN|LANDLORD|MANAGER|TENANT|MAINTENANCE), status, isActive, isLocked, phone, company, address, city, website, bio, createdAt, updatedAt\n" +
    "2. Account : id [PK], userId [FK -> User.id], providerId, accountId, password [Bcrypt Hash], accessToken, refreshToken\n" +
    "3. Session : id [PK], userId [FK -> User.id], token [Unique], expiresAt, ipAddress, userAgent\n" +
    "4. Property : id [PK], name, type, address, city, state, postalCode, country, ownerId [FK -> User.id], status (AVAILABLE|OCCUPIED|MAINTENANCE), detailsJson\n" +
    "5. Unit : id [PK], propertyId [FK -> Property.id], unitNumber, bedrooms, bathrooms, squareFootage, rentAmount [Decimal], securityDeposit [Decimal], status\n" +
    "6. Tenant : id [PK], userId [FK -> User.id], unitId [FK -> Unit.id], emergencyContact, notes\n" +
    "7. Lease : id [PK], propertyId [FK], unitId [FK], tenantId [FK -> Tenant.id], startDate, endDate, rentAmount [Decimal], securityDeposit [Decimal], status (DRAFT|PENDING|ACTIVE|EXPIRED|TERMINATED)\n" +
    "8. Invoice : id [PK], leaseId [FK], tenantId [FK], amount [Decimal], dueDate, paidDate?, status (DRAFT|PENDING|PAID|OVERDUE|CANCELLED)\n" +
    "9. Payment : id [PK], invoiceId [FK], tenantId [FK], amount [Decimal], paymentMethod ('CREDIT_CARD'|'PAYPAL'), stripePaymentIntentId, transactionId, status\n" +
    "10. MaintenanceRequest : id [PK], propertyId [FK], unitId [FK], tenantId [FK -> User.id], assignedTo [FK -> User.id], title, description, priority (LOW|MEDIUM|HIGH|URGENT), status (OPEN|IN_PROGRESS|RESOLVED)\n" +
    "11. Document : id [PK], name, fileUrl, fileType, uploadedBy [FK -> User.id], propertyId [FK], leaseId [FK]\n" +
    "12. AuditLog : id [PK], userId [FK -> User.id], action, resource, detailsJson, ipAddress, createdAt\n" +
    "13. Verification : id [PK], identifier, value, expiresAt\n" +
    "14. SystemSetting : id [PK], key [Unique], value, description";
  addBox("Spécification Technique des 14 Classes UML", umlClassDetails);

  // =========================================================================
  // PAGE 5: DICTIONNAIRE DES TABLES SQL
  // =========================================================================
  doc.addPage();
  addHeaderBanner("DICTIONNAIRE TECHNIQUE DES TABLES SQL (MYSQL)", "Structure Exacte des Tables dans XAMPP");

  addChapterHeader(5, "Dictionnaire Colonne par Colonne");

  addSubHeader("Table SQL : users");
  const userSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const userSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique de l'utilisateur"],
    ["email", "VARCHAR(255)", "UNIQUE", "NON", "None", "Courriel principal de connexion"],
    ["name", "VARCHAR(255)", "-", "OUI", "NULL", "Nom complet d'affichage"],
    ["role", "ENUM", "-", "NON", "'TENANT'", "Rôle d'accès (ADMIN, LANDLORD, MANAGER, TENANT, MAINTENANCE)"],
    ["status", "VARCHAR(50)", "-", "NON", "'ACTIVE'", "État du compte ('ACTIVE', 'DEACTIVATED')"],
    ["isActive", "TINYINT(1)", "-", "NON", "1", "Flag d'activation rapide"],
    ["isLocked", "TINYINT(1)", "-", "NON", "0", "Verrouillage suite échecs connexion"]
  ];
  addTable(userSqlHeaders, userSqlRows);

  addSubHeader("Table SQL : properties");
  const propSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const propSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique de la propriété"],
    ["name", "VARCHAR(255)", "-", "NON", "None", "Nom de l'immeuble"],
    ["type", "VARCHAR(100)", "-", "NON", "'APARTMENT'", "Type de bien immobilier"],
    ["ownerId", "VARCHAR(255)", "FK", "NON", "None", "Référence vers le propriétaire (users.id)"],
    ["status", "ENUM", "-", "NON", "'AVAILABLE'", "Statut (AVAILABLE, OCCUPIED, MAINTENANCE)"]
  ];
  addTable(propSqlHeaders, propSqlRows);

  // =========================================================================
  // PAGE 6: DIAGRAMMES DE SÉQUENCE & CODE DE SOURCE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("DIAGRAMMES DE SÉQUENCE & DOCUMENTATION DU CODE", "Processus Métier et Implémentation sous src/lib/");

  addChapterHeader(6, "Diagramme de Séquence : Facturation & Paiement Stripe");
  const seqText = 
    "Locataire (UI)        Next.js Route Handler       Stripe Webhook Handler       MySQL Database\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Payer Loyers ---> POST /api/payments     ---> Create PaymentIntent   --->\n" +
    " 2. Valider Carte---> Stripe PaymentGateway  ---> Webhook PaymentSuccess ---> UPDATE Invoice (PAID)\n" +
    "                                                                             ---> INSERT Payment";
  addBox("Flux de Paiement Carte de Crédit Stripe", seqText);

  addChapterHeader(6.2, "Documentation du Code Source Core");
  const dbCodeText = 
    "SINGLETON PRISMA (src/lib/db.ts) :\n" +
    "import { PrismaClient } from \"@prisma/client\";\n" +
    "declare global { var _prisma: PrismaClient | undefined; }\n" +
    "export const prisma = global._prisma ?? new PrismaClient();\n" +
    "if (process.env.NODE_ENV !== \"production\") { global._prisma = prisma; }\n" +
    "export async function connectDB() { return prisma; }";
  addBox("Code Source : src/lib/db.ts", dbCodeText);

  // Footer & Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Master Complete Bendo.ca (PropertyPro) v3.0.0 -- Page ${i + 1} sur ${range.count}`,
      40,
      810,
      { align: "center", width: 515 }
    );
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

const outputPath = process.argv[2] || path.join(__dirname, "../Documentation_Master_Complete_Bendo_ca.pdf");
buildCompleteMasterPdf(outputPath)
  .then((p) => console.log("Complete Master PDF successfully created at:", p))
  .catch((e) => console.error("Error generating Complete Master PDF:", e));
