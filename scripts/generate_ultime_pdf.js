const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function buildUltimePdf(outputPath) {
  const doc = new PDFDocument({
    margin: 35,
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
    doc.rect(0, 0, 595.28, 100).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(15).font("Helvetica-Bold").text(title, 35, 22, { width: 525 });
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(9).font("Helvetica").text(subtitle, 35, 58, { width: 525 });
    }
    doc.y = 115;
  }

  function addChapterHeader(num, title) {
    doc.moveDown(0.5);
    doc.fillColor(BRAND).fontSize(12.5).font("Helvetica-Bold").text(`SECTION ${num} : ${title.toUpperCase()}`);
    doc.strokeColor(SECONDARY).lineWidth(1.5).moveTo(35, doc.y + 3).lineTo(560, doc.y + 3).stroke();
    doc.moveDown(0.5);
    doc.fillColor(DARK).font("Helvetica").fontSize(8.5);
  }

  function addSubHeader(title) {
    doc.moveDown(0.3);
    doc.fillColor(SECONDARY).fontSize(10).font("Helvetica-Bold").text(title);
    doc.moveDown(0.2);
    doc.fillColor(DARK).font("Helvetica").fontSize(8.5);
  }

  function addBox(title, content) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(8);
    const textHeight = doc.heightOfString(content, { width: 505 });
    const boxHeight = textHeight + (title ? 22 : 12);

    if (startY + boxHeight > 750) {
      doc.addPage();
      return addBox(title, content);
    }

    doc.roundedRect(35, startY, 525, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);
    doc.fillColor(DARK);

    let textY = startY + 5;
    if (title) {
      doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(8.5).text(title, 45, textY);
      textY += 12;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(8).text(content, 45, textY, { width: 505 });
    doc.y = startY + boxHeight + 6;
  }

  function addTable(headers, rows) {
    const startY = doc.y;
    const colWidth = 525 / headers.length;
    doc.font("Helvetica-Bold").fontSize(7.5);

    doc.rect(35, startY, 525, 16).fill(BRAND);
    headers.forEach((h, i) => {
      doc.fillColor("#FFFFFF").text(h, 40 + i * colWidth, startY + 4, { width: colWidth - 8, align: "left" });
    });

    let currentY = startY + 16;
    doc.font("Helvetica").fontSize(7.5);

    rows.forEach((row, rowIndex) => {
      const rowHeight = 15;
      if (currentY + rowHeight > 750) {
        doc.addPage();
        currentY = 40;
      }

      if (rowIndex % 2 === 1) {
        doc.rect(35, currentY, 525, rowHeight).fill("#F1F5F9");
      }
      doc.rect(35, currentY, 525, rowHeight).strokeColor(BORDER).stroke();

      row.forEach((cell, i) => {
        doc.fillColor(DARK).text(String(cell), 40 + i * colWidth, currentY + 3, { width: colWidth - 8 });
      });

      currentY += rowHeight;
    });

    doc.y = currentY + 8;
  }

  // =========================================================================
  // PAGE 1: EXECUTIVE COVER & VISION
  // =========================================================================
  addHeaderBanner("DOCUMENTATION TECHNIQUE & SPÉCIFICATION ARCHITECTURALE ULTIME DE A À Z", "Bendo.ca / PropertyPro — Guide Complet de Référence pour le Lead Architect et l'Équipe Dev");

  doc.fillColor(DARK).fontSize(9).font("Helvetica");
  doc.text("Auteurs : Équipe de Direction Technique Bendo.ca | Version : 3.0.0 (MySQL / Prisma ORM v7 / Next.js 16)", 35, 120);
  doc.text("Branches Git : master / sif | Hôte Local : XAMPP MySQL (Port 3306) | Hôte Prod : Cloud Managed MySQL", 35, 132);
  doc.y = 148;

  addChapterHeader(1, "Vision Produit & Matrice des Besoins Utilisateurs");
  addBox("Matrice des Besoins par Rôle Utilisateur",
    "• Propriétaires & Gestionnaires : Facturation automatique des loyers, quittances PDF, suivi du taux d'occupation, journal d'audit légal.\n" +
    "• Locataires : Portefeuille de paiement Stripe/PayPal/Paystack/Razorpay, portail 24/7, ticketing de maintenance et reçus téléchargeables.\n" +
    "• Techniciens : Feed d'interventions priorisé (URGENT, HIGH, MEDIUM, LOW) et mise à jour en direct du statut des réparations."
  );

  addChapterHeader(2, "Matrice des Fonctionnalités & Scores d'Importance Strategic");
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

  // =========================================================================
  // PAGE 2: ARCHITECTURE & DEV VS PROD DATA
  // =========================================================================
  doc.addPage();
  addHeaderBanner("ARCHITECTURE SYSTÈME & DONNÉES DEV VS PROD", "Choix du Monolithe Modulaire & Isolation des Données sur Master");

  addChapterHeader(3, "Style d'Architecture : Monolithe Modulaire");
  addBox("Justifications du Monolithe Modulaire (Modular Monolith)",
    "1. Déploiement Simplifié : Un seul dépôt Git, un seul build Next.js 16 et un seul serveur à administrer.\n" +
    "2. Performance Maximale : Latence réseau inter-modules égale à 0 ms (appels directs Server Components -> Prisma -> MySQL).\n" +
    "3. Transactions Atomiques : Exécution de transactions SQL multi-tables garantissant la cohérence financière.\n" +
    "4. Évolution Future : Isolation propre sous src/lib/services/ permettant d'extraire des microservices indépendants au besoin."
  );

  addChapterHeader(4, "Architecture des Données : DEV (XAMPP) vs PROD (Cloud / Master)");
  const devProdHeaders = ["Dimension", "DEV (XAMPP Local)", "PROD (Cloud / Master)"];
  const devProdRows = [
    ["Hôte Base", "Localhost (XAMPP MySQL Port 3306)", "AWS RDS MySQL / PlanetScale"],
    ["Nom Base", "bendo_db (Local sur votre PC)", "bendo_prod_db (Base centrale Cloud)"],
    ["Isolation Data", "Données de test locales par dev. Pas d'impact inter-développeurs.", "Données réelles des utilisateurs et clients sécurisées."],
    ["Source Schéma", "prisma/schema.prisma (Git Master)", "prisma/schema.prisma (Git Master)"],
    ["Commande Sync", "npx prisma db push", "npx prisma migrate deploy (CI/CD)"]
  ];
  addTable(devProdHeaders, devProdRows);

  const fluxSyncText = 
    "FLUX DE SYNCHRONISATION DU SCHÉMA EN ÉQUIPE SUR MASTER :\n" +
    "1. Vous modifiez prisma/schema.prisma sur votre ordinateur.\n" +
    "2. Vous appliquez localement : npx prisma db push (Crée les tables sur votre MySQL XAMPP).\n" +
    "3. Vous poussez les modifications sur master : git push origin master.\n" +
    "4. Votre collègue fait : git pull origin master && npx prisma db push.\n" +
    "-> Son serveur MySQL XAMPP local génère instantanément les mêmes tables sans altérer ses données de test !";
  addBox("Moteur de Synchronisation du Schéma sur Master", fluxSyncText);

  // =========================================================================
  // PAGE 3: LE GROS DIAGRAMME DE CLASSES UML (14 CLASSES)
  // =========================================================================
  doc.addPage();
  addHeaderBanner("LE GROS DIAGRAMME DE CLASSES UML COMPLET (14 CLASSES)", "Spécification Globale des Modèles, Attributs, Clés et Méthodes");

  addChapterHeader(5, "Diagramme de Classes UML Exhaustif");

  const umlTextFull = 
    "1. User : id [PK, UUID], email [Unique], name, firstName, lastName, role (ADMIN|LANDLORD|MANAGER|TENANT|MAINTENANCE), status, isActive, isLocked, phone, company, address, city, website, bio, createdAt, updatedAt\n" +
    "2. Account : id [PK], userId [FK -> User.id], providerId, accountId, password [Bcrypt Hash], accessToken, refreshToken\n" +
    "3. Session : id [PK], userId [FK -> User.id], token [Unique], expiresAt, ipAddress, userAgent\n" +
    "4. Property : id [PK], name, type, address, city, state, postalCode, country, ownerId [FK -> User.id], status (AVAILABLE|OCCUPIED|MAINTENANCE), detailsJson [LongText]\n" +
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
  addBox("Spécification Technique des 14 Classes Métier UML", umlTextFull);

  // =========================================================================
  // PAGE 4: DICTIONNAIRE DES TABLES SQL
  // =========================================================================
  doc.addPage();
  addHeaderBanner("DICTIONNAIRE TECHNIQUE DES TABLES SQL (MYSQL)", "Structure Exacte des Tables dans bendo_db (XAMPP)");

  addChapterHeader(6, "Dictionnaire Colonne par Colonne");

  addSubHeader("Table SQL : users");
  const userSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const userSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique universel de l'utilisateur"],
    ["email", "VARCHAR(255)", "UNIQUE", "NON", "None", "Courriel principal de connexion"],
    ["name", "VARCHAR(255)", "-", "OUI", "NULL", "Nom complet d'affichage"],
    ["role", "ENUM", "-", "NON", "'TENANT'", "Rôle (ADMIN, LANDLORD, MANAGER, TENANT, MAINTENANCE)"],
    ["status", "VARCHAR(50)", "-", "NON", "'ACTIVE'", "État du compte ('ACTIVE', 'DEACTIVATED')"],
    ["isActive", "TINYINT(1)", "-", "NON", "1", "Flag d'activation rapide"],
    ["isLocked", "TINYINT(1)", "-", "NON", "0", "Flag de verrouillage de sécurité"]
  ];
  addTable(userSqlHeaders, userSqlRows);

  addSubHeader("Table SQL : properties");
  const propSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const propSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique de la propriété"],
    ["name", "VARCHAR(255)", "-", "NON", "None", "Nom de l'immeuble ou de la résidence"],
    ["type", "VARCHAR(100)", "-", "NON", "'APARTMENT'", "Type de bien immobilier"],
    ["ownerId", "VARCHAR(255)", "FK", "NON", "None", "Référence vers le propriétaire (users.id)"],
    ["status", "ENUM", "-", "NON", "'AVAILABLE'", "Statut global (AVAILABLE, OCCUPIED, MAINTENANCE)"]
  ];
  addTable(propSqlHeaders, propSqlRows);

  // =========================================================================
  // PAGE 5: PROCESSUS, CODE & CHECKLIST
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CODE SOURCE CORE & WORKFLOW GIT D'ÉQUIPE", "Documentation du Code Source & Instructions de Démarrage");

  addChapterHeader(7, "Code Source des Modules Core");

  const dbCodeText = 
    "1. SINGLETON PRISMA & POOL MYSQL (src/lib/db.ts) :\n" +
    "import { PrismaClient } from \"@prisma/client\";\n" +
    "declare global { var _prisma: PrismaClient | undefined; }\n" +
    "export const prisma = global._prisma ?? new PrismaClient();\n" +
    "if (process.env.NODE_ENV !== \"production\") { global._prisma = prisma; }\n" +
    "export async function connectDB() { return prisma; }\n" +
    "export default prisma;";
  addBox("Code Source : src/lib/db.ts", dbCodeText);

  const authCodeText = 
    "2. BETTER AUTH & PRISMA ADAPTER (src/lib/better-auth.ts) :\n" +
    "import { betterAuth } from \"better-auth\";\n" +
    "import { prismaAdapter } from \"better-auth/adapters/prisma\";\n" +
    "import { prisma } from \"./db\";\n" +
    "export const auth = betterAuth({\n" +
    "  appName: \"PropertyPro\",\n" +
    "  secret: process.env.BETTER_AUTH_SECRET,\n" +
    "  baseURL: process.env.BETTER_AUTH_URL || \"http://localhost:3000\",\n" +
    "  database: prismaAdapter(prisma, { provider: \"mysql\" }),\n" +
    "  emailAndPassword: { enabled: true, disableSignUp: true },\n" +
    "});";
  addBox("Code Source : src/lib/better-auth.ts", authCodeText);

  addChapterHeader(8, "Checklist Développeur & Commande Git Quotidienne");
  addBox("Instructions de Démarrage Rapide pour l'Équipe",
    "1. Démarrez MySQL dans votre XAMPP Control Panel.\n" +
    "2. Assurez-vous d'avoir la base bendo_db dans votre phpMyAdmin.\n" +
    "3. Exécutez npx prisma db push pour appliquer la dernière version du schéma sur votre MySQL local.\n" +
    "4. Pour démarrer votre travail : git checkout sif\n" +
    "5. Pour pousser vos modifications : git add . && git commit -m \"Description\" && git push origin sif\n" +
    "6. Pour récupérer master : git pull origin master && npx prisma db push"
  );

  // Footer & Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Technique Ultime Bendo.ca (PropertyPro) v3.0.0 -- Page ${i + 1} sur ${range.count}`,
      35,
      812,
      { align: "center", width: 525 }
    );
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

const outputPath = process.argv[2] || path.join(__dirname, "../Documentation_Technique_Ultime_Bendo_ca.pdf");
buildUltimePdf(outputPath)
  .then((p) => console.log("Ultime PDF successfully created at:", p))
  .catch((e) => console.error("Error generating Ultime PDF:", e));
