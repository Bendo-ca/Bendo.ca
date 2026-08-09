const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function buildUltimatumPdf(outputPath) {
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
    doc.rect(0, 0, 595.28, 110).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(17).font("Helvetica-Bold").text(title, 40, 28, { width: 515 });
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(10).font("Helvetica").text(subtitle, 40, 65, { width: 515 });
    }
    doc.y = 125;
  }

  function addChapterHeader(num, title) {
    doc.moveDown(0.6);
    doc.fillColor(BRAND).fontSize(14).font("Helvetica-Bold").text(`CHAPITRE ${num} : ${title.toUpperCase()}`);
    doc.strokeColor(SECONDARY).lineWidth(2).moveTo(40, doc.y + 3).lineTo(555, doc.y + 3).stroke();
    doc.moveDown(0.6);
    doc.fillColor(DARK).font("Helvetica").fontSize(9);
  }

  function addSubHeader(title) {
    doc.moveDown(0.4);
    doc.fillColor(SECONDARY).fontSize(11).font("Helvetica-Bold").text(title);
    doc.moveDown(0.3);
    doc.fillColor(DARK).font("Helvetica").fontSize(9);
  }

  function addBox(title, content) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(8.5);
    const textHeight = doc.heightOfString(content, { width: 495 });
    const boxHeight = textHeight + (title ? 26 : 14);

    if (startY + boxHeight > 750) {
      doc.addPage();
      return addBox(title, content);
    }

    doc.roundedRect(40, startY, 515, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);
    doc.fillColor(DARK);

    let textY = startY + 6;
    if (title) {
      doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9.5).text(title, 50, textY);
      textY += 14;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(8.5).text(content, 50, textY, { width: 495 });
    doc.y = startY + boxHeight + 8;
  }

  function addTable(headers, rows) {
    const startY = doc.y;
    const colWidth = 515 / headers.length;
    doc.font("Helvetica-Bold").fontSize(8.5);

    // Header row
    doc.rect(40, startY, 515, 20).fill(BRAND);
    headers.forEach((h, i) => {
      doc.fillColor("#FFFFFF").text(h, 45 + i * colWidth, startY + 5, { width: colWidth - 10, align: "left" });
    });

    let currentY = startY + 20;
    doc.font("Helvetica").fontSize(8);

    rows.forEach((row, rowIndex) => {
      const rowHeight = 18;
      if (currentY + rowHeight > 750) {
        doc.addPage();
        currentY = 50;
      }

      if (rowIndex % 2 === 1) {
        doc.rect(40, currentY, 515, rowHeight).fill("#F1F5F9");
      }
      doc.rect(40, currentY, 515, rowHeight).strokeColor(BORDER).stroke();

      row.forEach((cell, i) => {
        doc.fillColor(DARK).text(String(cell), 45 + i * colWidth, currentY + 4, { width: colWidth - 10 });
      });

      currentY += rowHeight;
    });

    doc.y = currentY + 10;
  }

  // =========================================================================
  // PAGE 1: COVER & EXECUTIVE SUMMARY
  // =========================================================================
  addHeaderBanner("SPÉCIFICATION ARCHITECTURALE & PRODUIT ULTIMATUM DE A À Z", "Bendo.ca / PropertyPro — Guide Complet de Référence pour l'Équipe Dev & Lead Architect");

  doc.fillColor(DARK).fontSize(9.5).font("Helvetica");
  doc.text("Auteurs : Équipe de Direction Technique Bendo.ca | Version : 3.0.0 (MySQL / Prisma ORM v7 / Next.js 16)", 40, 125);
  doc.text("Branche Git : master / sif | Hôte Local : XAMPP MySQL (Port 3306) | Hôte Prod : Cloud Managed MySQL", 40, 138);
  doc.y = 155;

  addChapterHeader(1, "Matrice des Fonctionnalités & Scores d'Importance Strategic");
  doc.text("Ce tableau récapitule l'intégralité des modules métier classés par ordre de priorité et d'importance stratégique :");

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
  // PAGE 2: ARCHITECTURE DATA DEV VS PROD
  // =========================================================================
  doc.addPage();
  addHeaderBanner("ARCHITECTURE DES DONNÉES : DEV VS PROD", "Fonctionnement de l'Isolation des Données & Migrations Git");

  addChapterHeader(2, "Gestion des Données entre Développement et Production");
  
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
    "FLUX DE SYNCHRONISATION ENTRE DEV ET PROD :\n" +
    "1. Vous modifiez ou ajoutez un modèle dans prisma/schema.prisma.\n" +
    "2. Vous appliquez sur votre XAMPP local : npx prisma db push.\n" +
    "3. Vous poussez les modifications sur master : git push origin master.\n" +
    "4. Votre collègue fait : git pull origin master && npx prisma db push (Son MySQL XAMPP se met à jour !)\n" +
    "5. La Production applique la migration automatiquement lors du build CI/CD cloud.";
  addBox("Explication du Flux de Données & Migrations", fluxText);

  // =========================================================================
  // PAGE 3: LE GROS DIAGRAMME DE CLASSES UML
  // =========================================================================
  doc.addPage();
  addHeaderBanner("LE GROS DIAGRAMME DE CLASSES UML COMPLET", "Classes Métier, Attributs, Enums et Associations (14 Classes)");

  addChapterHeader(3, "Modèle de Classes UML & Schéma Relationnel");

  const umlUser = 
    "Class User (Acteur du Système)\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    "- id: String [PK, UUID v4]\n" +
    "- email: String [Unique, NotNull]\n" +
    "- name, firstName, lastName: String?\n" +
    "- role: Enum (ADMIN | LANDLORD | PROPERTY_MANAGER | TENANT | MAINTENANCE)\n" +
    "- status: String ('ACTIVE' | 'DEACTIVATED')\n" +
    "- isActive: Boolean [Default: true], isLocked: Boolean [Default: false], lockedUntil: DateTime?\n" +
    "- failedLoginAttempts: Int [Default: 0], tenantStatus: String?\n" +
    "- phone, company, address, city, website, bio: String?\n" +
    "- createdAt, updatedAt: DateTime\n" +
    "+ authenticate(password: String): Boolean | + lockAccount(): Void | + resetFailedAttempts(): Void";
  addBox("Classe Utilisateur (User)", umlUser);

  const umlPropUnit = 
    "Classes Property & Unit (Immeubles & Logements)\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    "Property: id [PK], name, type, address, city, ownerId [FK -> User.id], status (AVAILABLE|OCCUPIED|MAINTENANCE), detailsJson [LongText]\n" +
    "Unit: id [PK], propertyId [FK -> Property.id], unitNumber, bedrooms, bathrooms, rentAmount [Decimal], securityDeposit [Decimal], status\n" +
    "Relation: Property (1) <---> (N) Unit";
  addBox("Classes Immobilier (Property & Unit)", umlPropUnit);

  const umlLeaseInvoicePayment = 
    "Classes Lease, Invoice & Payment (Finance & Contrats)\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    "Lease: id [PK], propertyId [FK], unitId [FK], tenantId [FK -> Tenant.id], startDate, endDate, rentAmount [Decimal], status (DRAFT|PENDING|ACTIVE|EXPIRED|TERMINATED)\n" +
    "Invoice: id [PK], leaseId [FK], tenantId [FK], amount [Decimal], dueDate, paidDate?, status (DRAFT|PENDING|PAID|OVERDUE|CANCELLED)\n" +
    "Payment: id [PK], invoiceId [FK], tenantId [FK], amount [Decimal], paymentMethod ('CREDIT_CARD'|'PAYPAL'), stripePaymentIntentId, transactionId, status\n" +
    "Relation: Lease (1) <---> (N) Invoice (1) <---> (N) Payment";
  addBox("Classes Financières (Lease, Invoice & Payment)", umlLeaseInvoicePayment);

  // =========================================================================
  // PAGE 4: DICTIONNAIRE TECHNIQUE DES TABLES SQL
  // =========================================================================
  doc.addPage();
  addHeaderBanner("DICTIONNAIRE TECHNIQUE DES TABLES SQL", "Structure Détaillée des Tables MySQL dans XAMPP");

  addChapterHeader(4, "Dictionnaire des Colonnes MySQL");

  addSubHeader("Table : users");
  const userSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const userSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique de l'utilisateur"],
    ["email", "VARCHAR(255)", "UNIQUE", "NON", "None", "Courriel principal de connexion"],
    ["name", "VARCHAR(255)", "-", "OUI", "NULL", "Nom complet d'affichage"],
    ["role", "ENUM", "-", "NON", "'TENANT'", "Rôle d'accès (ADMIN, LANDLORD, MANAGER, TENANT, MAINTENANCE)"],
    ["status", "VARCHAR(50)", "-", "NON", "'ACTIVE'", "État du compte ('ACTIVE', 'DEACTIVATED')"],
    ["isActive", "TINYINT(1)", "-", "NON", "1", "Flag d'activation rapide"],
    ["isLocked", "TINYINT(1)", "-", "NON", "0", "Flag de verrouillage de sécurité"],
    ["failedLoginAttempts", "INT", "-", "NON", "0", "Compteur de tentatives manquées"]
  ];
  addTable(userSqlHeaders, userSqlRows);

  addSubHeader("Table : properties");
  const propSqlHeaders = ["Champ", "Type SQL", "Clé", "Null", "Défaut", "Description"];
  const propSqlRows = [
    ["id", "VARCHAR(255)", "PK", "NON", "UUID", "Identifiant unique de la propriété"],
    ["name", "VARCHAR(255)", "-", "NON", "None", "Nom de l'immeuble ou de la résidence"],
    ["type", "VARCHAR(100)", "-", "NON", "'APARTMENT'", "Type de bien immobilier"],
    ["ownerId", "VARCHAR(255)", "FK", "NON", "None", "Référence vers le propriétaire (users.id)"],
    ["status", "ENUM", "-", "NON", "'AVAILABLE'", "Statut (AVAILABLE, OCCUPIED, MAINTENANCE)"],
    ["detailsJson", "LONGTEXT", "-", "OUI", "NULL", "Équipements et métadonnées JSON"]
  ];
  addTable(propSqlHeaders, propSqlRows);

  // =========================================================================
  // PAGE 5: CODE & DOCUMENTATION DES MODULES
  // =========================================================================
  doc.addPage();
  addHeaderBanner("DOCUMENTATION TECHNIQUE & CODE DES SERVICES", "Exploration des Fichiers Clés sous src/lib/");

  addChapterHeader(5, "Code & Documentation des Services Core");

  const dbCode = 
    "1. SYSTEME DE CONNEXION MYSQL PRISMA (src/lib/db.ts)\n" +
    "Garantit la réutilisation du pool de connexions MySQL sans épuiser le serveur XAMPP :\n\n" +
    "import { PrismaClient } from \"@prisma/client\";\n\n" +
    "declare global {\n" +
    "  var _prisma: PrismaClient | undefined;\n" +
    "}\n\n" +
    "export const prisma =\n" +
    "  global._prisma ??\n" +
    "  new PrismaClient({\n" +
    "    log: process.env.NODE_ENV === \"development\" ? [\"query\", \"error\", \"warn\"] : [\"error\"],\n" +
    "  });\n\n" +
    "if (process.env.NODE_ENV !== \"production\") {\n" +
    "  global._prisma = prisma;\n" +
    "}\n\n" +
    "export async function connectDB() {\n" +
    "  return prisma;\n" +
    "}\n" +
    "export default prisma;";
  addBox("Code Source : src/lib/db.ts", dbCode);

  const authCode = 
    "2. CONFIGURATION BETTER AUTH (src/lib/better-auth.ts)\n" +
    "Pilote la sécurité, les sessions et l'adaptateur Prisma MySQL :\n\n" +
    "import { betterAuth } from \"better-auth\";\n" +
    "import { prismaAdapter } from \"better-auth/adapters/prisma\";\n" +
    "import { prisma } from \"./db\";\n\n" +
    "export const auth = betterAuth({\n" +
    "  appName: \"PropertyPro\",\n" +
    "  secret: process.env.BETTER_AUTH_SECRET,\n" +
    "  baseURL: process.env.BETTER_AUTH_URL || \"http://localhost:3000\",\n" +
    "  database: prismaAdapter(prisma, {\n" +
    "    provider: \"mysql\",\n" +
    "  }),\n" +
    "  emailAndPassword: {\n" +
    "    enabled: true,\n" +
    "    disableSignUp: true,\n" +
    "  },\n" +
    "});";
  addBox("Code Source : src/lib/better-auth.ts", authCode);

  // Footer & Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Ultimatum Bendo.ca (PropertyPro) v3.0.0 -- Page ${i + 1} sur ${range.count}`,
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

const outputPath = process.argv[2] || path.join(__dirname, "../Documentation_Master_Ultimatum_Bendo_ca.pdf");
buildUltimatumPdf(outputPath)
  .then((p) => console.log("Ultimatum PDF generated successfully at:", p))
  .catch((e) => console.error("Error generating Ultimatum PDF:", e));
