const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function createPdfDocumentation(outputPath) {
  const doc = new PDFDocument({
    margin: 50,
    size: "A4",
    bufferPages: true,
  });

  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  // Palette de couleurs
  const PRIMARY = "#1E3A8A";   // Deep Blue
  const SECONDARY = "#2563EB"; // Royal Blue
  const ACCENT = "#0D9488";    // Teal
  const DARK = "#1F2937";      // Charcoal Body Text
  const LIGHT_BG = "#F3F4F6";  // Light Gray
  const CARD_BG = "#F8FAFC";   // Card Background
  const BORDER_COLOR = "#E2E8F0";

  // Helpers
  function addHeader(title, subtitle) {
    doc.rect(0, 0, 595.28, 120).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(22).font("Helvetica-Bold").text(title, 50, 35);
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(12).font("Helvetica").text(subtitle, 50, 70);
    }
    doc.y = 140;
  }

  function addSectionTitle(title) {
    doc.moveDown(1);
    doc.fillColor(PRIMARY).fontSize(16).font("Helvetica-Bold").text(title);
    doc.strokeColor(SECONDARY).lineWidth(2).moveTo(50, doc.y + 3).lineTo(545, doc.y + 3).stroke();
    doc.moveDown(0.8);
    doc.fillColor(DARK).font("Helvetica").fontSize(10);
  }

  function addSubTitle(title) {
    doc.moveDown(0.6);
    doc.fillColor(SECONDARY).fontSize(12).font("Helvetica-Bold").text(title);
    doc.moveDown(0.4);
    doc.fillColor(DARK).font("Helvetica").fontSize(10);
  }

  function addBox(content, title = null) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(9.5);
    const textHeight = doc.heightOfString(content, { width: 475 });
    const boxHeight = textHeight + (title ? 35 : 20);

    // Background
    doc.roundedRect(50, startY, 495, boxHeight, 6).fillAndStroke(CARD_BG, BORDER_COLOR);
    doc.fillColor(DARK);

    let textY = startY + 10;
    if (title) {
      doc.fillColor(PRIMARY).font("Helvetica-Bold").fontSize(10.5).text(title, 60, textY);
      textY += 18;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(9.5).text(content, 60, textY, { width: 475 });
    doc.y = startY + boxHeight + 10;
  }

  // PAGE 1 : Couverture & Table des Matières
  addHeader("DOCUMENTATION TECHNIQUE & VISION", "Bendo.ca / PropertyPro — Guide d'Architecture & Déploiement");

  doc.fillColor(DARK).fontSize(10).font("Helvetica");
  doc.text("Auteurs : Équipe d'Ingénierie Bendo.ca", 50, 140);
  doc.text("Version : 3.0.0 (MySQL / Prisma ORM / Next.js 16)", 50, 155);
  doc.text("Date : Août 2026", 50, 170);

  addSectionTitle("1. Vision du Produit & Proposition de Valeur");
  doc.text(
    "Bendo.ca (PropertyPro) est une solution SaaS de gestion immobilière moderne conçue pour automatiser les baux, la facturation des loyers, la maintenance et les communications entre propriétaires, gestionnaires et locataires.\n\n" +
    "• Gestion multi-acteurs : Rôles dédiés (ADMIN, LANDLORD, PROPERTY_MANAGER, TENANT, MAINTENANCE).\n" +
    "• Automatisation financière : Facturation automatique des loyers, calcul des pénalités de retard et reçus PDF.\n" +
    "• Intégration de paiements : Prise en charge native de Stripe, PayPal, Paystack et Razorpay.\n" +
    "• Gestion de maintenance : Ticketing temps réel avec niveaux de priorité et assignation."
  );

  addSectionTitle("2. Stack Technique & Architecture Globale");
  doc.text(
    "• Frontend : Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI, FullCalendar.\n" +
    "• Backend : Next.js Route Handlers, Server Actions, Node.js.\n" +
    "• Authentification : Better Auth avec adaptateur Prisma (Cookies HTTP-Only & Bcrypt).\n" +
    "• Base de données : MySQL / MariaDB via Prisma ORM v7.\n" +
    "• Stockage & Services : AWS S3 / Stockage local, Nodemailer, Google Maps / Leaflet."
  );

  // PAGE 2 : Diagramme de Classes UML
  doc.addPage();
  addHeader("DIAGRAMME DE CLASSES UML", "Architecture Modèle & Relations de Données (Prisma / MySQL)");

  addSectionTitle("3. Schéma des Classes Principales");
  
  const classUser = 
    "User (Utilisateur)\n" +
    "--------------------------------------------------\n" +
    "- id: String (UUID, PK)\n" +
    "- email: String (Unique)\n" +
    "- name: String?\n" +
    "- role: Role (ADMIN | LANDLORD | PROPERTY_MANAGER | TENANT | MAINTENANCE)\n" +
    "- status: String (ACTIVE | DEACTIVATED)\n" +
    "- phone: String?\n" +
    "- createdAt / updatedAt: DateTime\n" +
    "+ authenticate(): Boolean\n" +
    "+ getAssignedProperties(): Property[]";
  addBox(classUser, "Classe User");

  const classPropertyUnit = 
    "Property & Unit (Immeubles & Unités)\n" +
    "--------------------------------------------------\n" +
    "Property: id, name, type, address, city, ownerId, status, detailsJson\n" +
    "Unit: id, propertyId, unitNumber, bedrooms, bathrooms, rentAmount, securityDeposit, status\n" +
    "Relations: Property (1) <---> (N) Unit";
  addBox(classPropertyUnit, "Classes Property & Unit");

  const classLeaseInvoice = 
    "Lease, Invoice & Payment (Finance & Contrats)\n" +
    "--------------------------------------------------\n" +
    "Lease: id, propertyId, unitId, tenantId, startDate, endDate, rentAmount, status\n" +
    "Invoice: id, leaseId, tenantId, amount, dueDate, paidDate, status\n" +
    "Payment: id, invoiceId, tenantId, amount, paymentMethod, stripePaymentIntentId, status\n" +
    "Relations: Lease (1) <---> (N) Invoice (1) <---> (N) Payment";
  addBox(classLeaseInvoice, "Classes Lease, Invoice & Payment");

  // PAGE 3 : Diagrammes de Séquence Processus Critiques
  doc.addPage();
  addHeader("DIAGRAMMES DE SÉQUENCE", "Processus Métier Critiques du Système");

  addSectionTitle("4.1 Processus d'Authentification & Session");
  const seqAuth = 
    "Client (Browser)             Next.js API Handler           Better Auth / Prisma          MySQL DB\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Submit Credentials --->  POST /api/auth/sign-in   --->\n" +
    "                             2. Verify Password       --->  prisma.account.find()   ---> SELECT Account\n" +
    "                             3. Create Session        --->  prisma.session.create() ---> INSERT Session\n" +
    " <--- Set HTTP Cookie <---   4. Return Session Token  <---\n";
  addBox(seqAuth, "Séquence : Connexion Utilisateur & Session");

  addSectionTitle("4.2 Processus de Facturation Automatique & Cron");
  const seqBilling = 
    "Cron Scheduler               API Cron Route                Invoice Service               MySQL DB\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Trigger Daily (00:00) -> GET /api/cron/invoice-status\n" +
    "                             2. Fetch Active Leases   --->  prisma.lease.findMany() ---> SELECT Leases\n" +
    "                             3. Calculate Late Fees   --->  Apply LateFeeAlgorithm\n" +
    "                             4. Generate Monthly Invoice -> prisma.invoice.create()  ---> INSERT Invoice\n" +
    "                             5. Send Email Reminder   --->  Nodemailer SMTP Service\n";
  addBox(seqBilling, "Séquence : Génération Automatique des Factures de Loyer");

  // PAGE 4 : Paiements & Maintenance
  doc.addPage();
  addHeader("DIAGRAMMES DE SÉQUENCE (SUITE)", "Flux de Paiement Stripe & Tickets de Maintenance");

  addSectionTitle("4.3 Processus de Paiement Stripe");
  const seqPayment = 
    "Locataire (UI)        Next.js Route        Stripe API           Webhook Handler       MySQL DB\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Pay Invoice  ---> POST /checkout  ---> Create PaymentIntent ->\n" +
    " 2. Enter Card   ---> Submit Payment  ---> Process Payment     ->\n" +
    "                                           3. Send Webhook      ---> POST /api/webhooks/stripe\n" +
    "                                                                     4. Update Invoice  -> UPDATE Invoice\n" +
    "                                                                     5. Create Payment  -> INSERT Payment\n";
  addBox(seqPayment, "Séquence : Paiement en Ligne via Stripe");

  addSectionTitle("4.4 Cycle de Vie d'une Demande de Maintenance");
  const seqMaintenance = 
    "Locataire             API Handler                  Service Dispatcher            Technicien\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Create Ticket ->  POST /api/maintenance    ---> Create Ticket (OPEN)     --->\n" +
    "                      2. Assign Technician     ---> Update Ticket (IN_PROGRESS) -> Notify Tech (Email/Push)\n" +
    "                      3. Mark Resolved         ---> Update Ticket (RESOLVED) ---> Notify Tenant\n";
  addBox(seqMaintenance, "Séquence : Ticketing de Maintenance");

  // PAGE 5 : Architecture de Déploiement & CI/CD
  doc.addPage();
  addHeader("ARCHITECTURE DE DÉPLOIEMENT", "Environnements Local XAMPP vs Production Cloud");

  addSectionTitle("5. Architecture de Déploiement & Pipeline CI/CD");
  const deployText = 
    "ENVIRONNEMENT DE DÉVELOPPEMENT LOCAL (XAMPP)\n" +
    "• Serveur Web Local : Next.js App Server (http://localhost:3000)\n" +
    "• Base de Données : MySQL / MariaDB via XAMPP Control Panel (Port 3306, bendo_db)\n" +
    "• Gestionnaire ORM : Prisma CLI (npx prisma db push & npx prisma generate)\n\n" +
    "ENVIRONNEMENT DE PRODUCTION (CLOUD CONTENEURISÉ)\n" +
    "• Hosting Frontend & API : Vercel / AWS EC2 / Conteneurs Docker\n" +
    "• Base de Données Managed : AWS RDS MySQL / PlanetScale / DigitalOcean MySQL\n" +
    "• Variable d'Environnement : DATABASE_URL=\"mysql://user:pass@host:3306/bendo_db\"\n\n" +
    "PIPELINE CI/CD (GITHUB ACTIONS)\n" +
    "1. Checkout & Cache Node Modules\n" +
    "2. Quality Gate : Type Check (npx tsc --noEmit) & Linting (npm run lint)\n" +
    "3. Unit & Domain Tests : Execution des tests algorithmiques (npm run test:domain-algorithms)\n" +
    "4. Database Migration Check : Validation du schéma Prisma\n" +
    "5. Automated Deployment : Push vers l'environnement de Staging / Production";
  addBox(deployText, "Déploiement et Intégration Continue (CI/CD)");

  addSectionTitle("6. Guide de Collaboration Git");
  const gitGuide = 
    "• Branche Principale : master (toujours stable et prête pour le déploiement).\n" +
    "• Branche de Fonctionnalité : sif (travail isolé du développeur).\n" +
    "• Pousser sur sa branche : git push origin sif\n" +
    "• Récupérer les nouveautés de master : git pull origin master && npx prisma db push\n" +
    "• Fusionner vers master : git checkout master && git merge sif && git push origin master";
  addBox(gitGuide, "Guide des Commandes Git d'Équipe");

  // Footer & Numérotation de pages
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Bendo.ca (PropertyPro) v3.0.0 — Page ${i + 1} sur ${range.count}`,
      50,
      810,
      { align: "center", width: 495 }
    );
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

const targetPath = process.argv[2] || path.join(__dirname, "../Documentation_Technique_Bendo_ca.pdf");
createPdfDocumentation(targetPath)
  .then((p) => console.log("PDF generated successfully at:", p))
  .catch((e) => console.error("Error generating PDF:", e));
