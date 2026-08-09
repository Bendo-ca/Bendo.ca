const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function generateMasterPdf(outputPath) {
  const doc = new PDFDocument({
    margin: 45,
    size: "A4",
    bufferPages: true,
  });

  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  // Colors
  const PRIMARY = "#1E3A8A";
  const SECONDARY = "#2563EB";
  const ACCENT = "#0D9488";
  const DARK = "#1F2937";
  const LIGHT_BG = "#F8FAFC";
  const BORDER = "#E2E8F0";

  function addHeader(title, subtitle) {
    doc.rect(0, 0, 595.28, 115).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(20).font("Helvetica-Bold").text(title, 45, 30);
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(11).font("Helvetica").text(subtitle, 45, 65);
    }
    doc.y = 135;
  }

  function addSectionTitle(title) {
    doc.moveDown(0.8);
    doc.fillColor(PRIMARY).fontSize(15).font("Helvetica-Bold").text(title);
    doc.strokeColor(SECONDARY).lineWidth(2).moveTo(45, doc.y + 3).lineTo(550, doc.y + 3).stroke();
    doc.moveDown(0.6);
    doc.fillColor(DARK).font("Helvetica").fontSize(9.5);
  }

  function addSubTitle(title) {
    doc.moveDown(0.5);
    doc.fillColor(SECONDARY).fontSize(11.5).font("Helvetica-Bold").text(title);
    doc.moveDown(0.3);
    doc.fillColor(DARK).font("Helvetica").fontSize(9.5);
  }

  function addBox(content, title = null) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(9);
    const textHeight = doc.heightOfString(content, { width: 485 });
    const boxHeight = textHeight + (title ? 30 : 18);

    doc.roundedRect(45, startY, 505, boxHeight, 5).fillAndStroke(LIGHT_BG, BORDER);
    doc.fillColor(DARK);

    let textY = startY + 8;
    if (title) {
      doc.fillColor(PRIMARY).font("Helvetica-Bold").fontSize(10).text(title, 55, textY);
      textY += 16;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(9).text(content, 55, textY, { width: 485 });
    doc.y = startY + boxHeight + 8;
  }

  // PAGE 1: Vision, SWOT & Client Needs
  addHeader("DOCUMENT DE VISION & STRATEGIQUE", "Bendo.ca / PropertyPro -- Analyse Exhaustive, Architecture & Strategie");

  doc.fillColor(DARK).fontSize(9.5).font("Helvetica");
  doc.text("Auteurs: Equipe d'Ingenierie Bendo.ca | Version: 3.0.0 (MySQL / Prisma / Next.js 16) | Date: Aout 2026", 45, 125);
  doc.y = 145;

  addSectionTitle("1. Vision Produit & Analyse des Besoins Clients");
  doc.text(
    "Bendo.ca (PropertyPro) est une plateforme SaaS ultra-moderne de gestion immobiliere concue pour resoudre les defis majeurs des gestionnaires, propriétaires, locataires et techniciens.\n\n" +
    "• COTE PROPRIETAIRES / GESTIONNAIRES: Automatisation complete des quittances, facturation des loyers, calcul automatique des penalites de retard, suivi du taux d'occupation et exports comptables conformes.\n" +
    "• COTE LOCATAIRES: Paiement en 1 clic (Stripe, PayPal, Paystack, Razorpay), portail 24/7 pour baux et factures, ticketing de maintenance temps reel et notifications automatiques.\n" +
    "• COTE TECHNICIENS: Feed d'interventions priorise (URGENT, HIGH, MEDIUM, LOW), suivi des tickets sur le terrain (OPEN -> IN_PROGRESS -> RESOLVED) et historique des pieces."
  );

  addSectionTitle("2. Analyse SWOT / FFOM Strategique");
  const swotText = 
    "FORCES (Strengths):\n" +
    "• Stack ultra-moderne Next.js 16 (App Router) + React 19 + TypeScript.\n" +
    "• Base relationnelle MySQL performante avec typage strict Prisma ORM v7.\n" +
    "• Securite avancee avec Better Auth, cookies HTTP-Only et RBAC (5 roles).\n\n" +
    "FAIBLESSES (Weaknesses):\n" +
    "• Synchronisation necessaire des migrations Prisma en equipe (npx prisma db push).\n\n" +
    "OPPORTUNITES (Opportunities):\n" +
    "• Integration de modules d'IA pour predire les impayes de loyers.\n" +
    "• Application mobile PWA native pour locataires et techniciens.\n\n" +
    "MENACES (Threats):\n" +
    "• Conformite PCI-DSS pour le traitement securise des paiements par carte.";
  addBox(swotText, "Analyse SWOT de la Plateforme");

  // PAGE 2: Architecture Monolithe Modulaire vs Microservices & Performance
  doc.addPage();
  addHeader("CHOIX D'ARCHITECTURE & PERFORMANCE", "Monolithe Modulaire vs Microservices & UX/UI");

  addSectionTitle("3. Style d'Architecture: Monolithe Modulaire vs Microservices");
  const archText = 
    "POURQUOI LE MONOLITHE MODULAIRE (MODULAR MONOLITH) POUR BENDO.CA ?\n" +
    "1. Deploiement Simplifie: Une seule codebase unifiee (Frontend + API Routes + Prisma ORM).\n" +
    "2. Performance Maximale: Zero latence reseau inter-services (appels directs Server Components -> Database).\n" +
    "3. Frais d'Infrastructure Reduits: Un seul serveur Node.js / Vercel + instance MySQL Managed.\n" +
    "4. Evolution Future: La separation claire dans src/lib/services/ permet de decoupler des microservices independants a l'avenir si le volume d'utilisateurs l'exige.";
  addBox(archText, "Choix d'Architecture Strategique");

  addSectionTitle("4. Performance, UX/UI & Core Web Vitals");
  doc.text(
    "• React Server Components (RSC): Pre-rendu serveur des donnees pour un chargement instantane sans spinner.\n" +
    "• Glassmorphic UI & Tailwind CSS v4: Design moderne, cartes en verre depoli, mode sombre/clair et responsive mobile-first.\n" +
    "• Core Web Vitals (INP/LCP): Composants Radix UI hautement optimises pour une reactivite maximale.\n" +
    "• Connection Pooling MySQL: Utilisation du moteur d'execution Prisma pour reutiliser les connexions sans saturer MySQL."
  );

  // PAGE 3: Modeles UML et Diagrammes de Sequence
  doc.addPage();
  addHeader("MODELE DE DONNEES & DIAGRAMMES DE SEQUENCE", "UML, Tables MySQL & Processus Critiques");

  addSectionTitle("5. Diagramme de Classes UML & Tables MySQL");
  const umlText = 
    "CLASSES PRINCIPALES ET RELATIONS:\n" +
    "• User (id, email, name, role, status, phone, company) 1 <---> N Property\n" +
    "• Property (id, name, type, address, city, ownerId, status) 1 <---> N Unit\n" +
    "• Unit (id, propertyId, unitNumber, bedrooms, bathrooms, rentAmount, status) 1 <---> N Lease\n" +
    "• Lease (id, unitId, tenantId, startDate, endDate, rentAmount, status) 1 <---> N Invoice\n" +
    "• Invoice (id, leaseId, tenantId, amount, dueDate, paidDate, status) 1 <---> N Payment\n" +
    "• Payment (id, invoiceId, amount, paymentMethod, stripePaymentIntentId, status)\n" +
    "• MaintenanceRequest (id, propertyId, unitId, tenantId, priority, status, assignedTo)";
  addBox(umlText, "Structure du Schéma Prisma / MySQL");

  addSectionTitle("6. Diagrammes de Sequence des Processus Critiques");
  const seqAuth = 
    "AUTHENTIFICATION (BETTER AUTH):\n" +
    "Client Browser ---> POST /api/auth/sign-in ---> Verify Password ---> Create Session in MySQL ---> Return HTTP Cookie\n\n" +
    "FACTURATION AUTOMATIQUE (CRON JOBS):\n" +
    "Cron Scheduler ---> GET /api/cron/invoice-status ---> Fetch Leases ---> Apply Late Fees ---> Insert Invoice ---> Email Notice\n\n" +
    "PAIEMENT STRIPE & WEBHOOKS:\n" +
    "Tenant UI ---> Create PaymentIntent ---> Process Payment ---> Stripe Webhook ---> Update Invoice & Insert Payment\n\n" +
    "TICKETING MAINTENANCE:\n" +
    "Tenant ---> Create Ticket (OPEN) ---> Assign Tech (IN_PROGRESS) ---> Tech Resolves (RESOLVED) ---> Notify Tenant";
  addBox(seqAuth, "Flux de Séquence Métier");

  // PAGE 4: Deploiement, CI/CD & Workflow Git
  doc.addPage();
  addHeader("DEPLOIEMENT & WORKFLOW GIT D'EQUIPE", "Pipeline CI/CD, Setup XAMPP & Organisation Git");

  addSectionTitle("7. Architecture de Deploiement & Pipeline CI/CD");
  const deployText = 
    "DEVELOPPEMENT LOCAL (XAMPP):\n" +
    "• Serveur Web: Next.js App Server (http://localhost:3000)\n" +
    "• Base de Données: MySQL / MariaDB via XAMPP Control Panel (Port 3306, bendo_db)\n" +
    "• Commandes Sync: npx prisma db push & npx prisma generate\n\n" +
    "PRODUCTION CLOUD (VERCEL / DOCKER):\n" +
    "• Hosting: Vercel / AWS EC2 / Conteneur Docker\n" +
    "• Database Managed: AWS RDS MySQL / PlanetScale / DigitalOcean MySQL\n" +
    "• Pipeline CI/CD (GitHub Actions):\n" +
    "  1. Type Check TypeScript (npx tsc --noEmit)\n" +
    "  2. Unit Tests (npm run test:domain-algorithms)\n" +
    "  3. Prisma Schema Migration Check\n" +
    "  4. Automatic Cloud Deployment";
  addBox(deployText, "Deploiement Local vs Cloud Production");

  addSectionTitle("8. Guide des Commandes Git d'Equipe");
  const gitGuide = 
    "• Branche Principale: master (toujours stable et prête pour la prod).\n" +
    "• Branche de Fonctionnalite: sif (votre espace de dev isole).\n\n" +
    "ROUTINE QUOTIDIENNE:\n" +
    "1. Coder sur votre branche: git checkout sif\n" +
    "2. Pousser votre travail: git add . && git commit -m \"Description\" && git push origin sif\n" +
    "3. Synchroniser avec master: git pull origin master && npx prisma db push\n" +
    "4. Publier vers master (une fois fini): git checkout master && git merge sif && git push origin master";
  addBox(gitGuide, "Guide des Commandes Git");

  // Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Master Bendo.ca (PropertyPro) v3.0.0 -- Page ${i + 1} sur ${range.count}`,
      45,
      810,
      { align: "center", width: 505 }
    );
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

const pdfPath = process.argv[2] || path.join(__dirname, "../Documentation_Master_Bendo_ca.pdf");
generateMasterPdf(pdfPath)
  .then((p) => console.log("Master PDF successfully created at:", p))
  .catch((e) => console.error("Error generating Master PDF:", e));
