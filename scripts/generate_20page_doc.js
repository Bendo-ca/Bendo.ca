const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function buildExhaustiveDoc(outputPath) {
  const doc = new PDFDocument({
    margin: 45,
    size: "A4",
    bufferPages: true,
  });

  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  // Styling Palette
  const PRIMARY = "#0F172A";    // Slate 900
  const BRAND = "#1E3A8A";      // Deep Blue
  const SECONDARY = "#2563EB";  // Royal Blue
  const ACCENT = "#0D9488";     // Teal
  const DARK = "#1E293B";       // Text Charcoal
  const LIGHT_BG = "#F8FAFC";   // Off-white
  const BORDER = "#E2E8F0";

  function addHeaderBanner(title, subtitle) {
    doc.rect(0, 0, 595.28, 110).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(18).font("Helvetica-Bold").text(title, 45, 30, { width: 505 });
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(10.5).font("Helvetica").text(subtitle, 45, 65, { width: 505 });
    }
    doc.y = 130;
  }

  function addChapterHeader(num, title) {
    doc.moveDown(1);
    doc.fillColor(BRAND).fontSize(14).font("Helvetica-Bold").text(`CHAPITRE ${num} : ${title.toUpperCase()}`);
    doc.strokeColor(SECONDARY).lineWidth(2).moveTo(45, doc.y + 4).lineTo(550, doc.y + 4).stroke();
    doc.moveDown(0.8);
    doc.fillColor(DARK).font("Helvetica").fontSize(9.5);
  }

  function addSubHeader(title) {
    doc.moveDown(0.6);
    doc.fillColor(SECONDARY).fontSize(11).font("Helvetica-Bold").text(title);
    doc.moveDown(0.4);
    doc.fillColor(DARK).font("Helvetica").fontSize(9.5);
  }

  function addBox(title, content) {
    const startY = doc.y;
    doc.font("Helvetica").fontSize(9);
    const textHeight = doc.heightOfString(content, { width: 485 });
    const boxHeight = textHeight + (title ? 28 : 16);

    // If box would overflow current page, force new page
    if (startY + boxHeight > 750) {
      doc.addPage();
      return addBox(title, content);
    }

    doc.roundedRect(45, startY, 505, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);
    doc.fillColor(DARK);

    let textY = startY + 8;
    if (title) {
      doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(10).text(title, 55, textY);
      textY += 16;
    }
    doc.fillColor(DARK).font("Helvetica").fontSize(9).text(content, 55, textY, { width: 485 });
    doc.y = startY + boxHeight + 10;
  }

  function addBulletList(items) {
    items.forEach(item => {
      doc.fillColor(DARK).font("Helvetica").fontSize(9.5).text(`•  ${item}`, { indent: 10, width: 490 });
      doc.moveDown(0.2);
    });
    doc.moveDown(0.4);
  }

  // =========================================================================
  // PAGE 1: PAGE DE COUVERTURE & SOMMAIRE OFFICIEL
  // =========================================================================
  addHeaderBanner("DOCUMENTATION MASTER EXHAUSTIVE DE SPÉCIFICATION TECHNIQUE & PRODUIT", "Bendo.ca / PropertyPro — Guide Complet de A à Z pour l'Équipe d'Ingénierie");

  doc.fillColor(DARK).fontSize(10).font("Helvetica");
  doc.text("Auteurs : Équipe de Direction Technique Bendo.ca", 45, 135);
  doc.text("Version de Référence : 3.0.0 (MySQL / Prisma ORM v7 / Next.js 16 App Router)", 45, 150);
  doc.text("Date de Publication : Août 2026", 45, 165);
  doc.moveDown(1);

  addBox("À PROPOS DE CE DOCUMENT", 
    "Ce document constitue le manuel d'architecture, de vision stratégique et de développement exhaustif du projet Bendo.ca.\n" +
    "Il détaille de A à Z le fonctionnement du système, le modèle de données relationnel MySQL, les diagrammes de classes UML, les diagrammes de séquence fonctionnels, les choix d'architecture (Monolithe Modulaire), la sécurité, le pipeline CI/CD et le guide complet de collaboration Git d'équipe."
  );

  addSubHeader("Table des Matières Explicite");
  addBulletList([
    "Chapitre 1 : Vision Produit, Analyse du Marché & Matrice des Besoins Clients (Pages 2-3)",
    "Chapitre 2 : Architecture Système, Stack Technique & Choix Technologiques (Pages 4-5)",
    "Chapitre 3 : Spécification Détaillée du Schéma de Données (MySQL / Prisma) (Pages 6-9)",
    "Chapitre 4 : Diagrammes de Séquence Visuels des Processus Critiques (Pages 10-13)",
    "Chapitre 5 : Performance, Connection Pooling MySQL & Design System UX/UI (Pages 14-15)",
    "Chapitre 6 : Sécurité, Journalisation d'Audit & Conformité (Pages 16-17)",
    "Chapitre 7 : Architecture de Déploiement Cloud vs Local XAMPP & CI/CD (Pages 18-19)",
    "Chapitre 8 : Workflow Git d'Équipe & Guide des Bonnes Pratiques de Code (Pages 20-21)",
    "Annexe : Index Complet des Fichiers et Modules du Projet Bendo.ca (Page 22)"
  ]);

  // =========================================================================
  // PAGE 2: CHAPITRE 1 - VISION PRODUIT & ANNALYSE DU MARCHÉ
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 1 — VISION PRODUIT & ANALYSE DU MARCHÉ", "Alignement Stratégique & Décomposition des Douleurs Utilisateurs");

  addChapterHeader(1, "Vision Produit & Proposition de Valeur");
  doc.text(
    "Le marché de la gestion immobilière résidentielle et commerciale en Amérique du Nord fait face à un morcellement critique d'outils obsolètes. Les gestionnaires d'immeubles utilisent souvent des tableurs manuels, des logiciels de comptabilité séparés et des chaînes de courriels informelles pour traiter la maintenance.\n\n" +
    "Bendo.ca (PropertyPro) résout ce problème en fournissant une plateforme SaaS centralisée et sécurisée réunissant l'intégralité du cycle de vie immobilier sur une seule infrastructure TypeScript/MySQL."
  );

  addSubHeader("1.1 Matrice Détaillée des Besoins par Rôle Utilisateur");
  
  addBox("Propriétaires et Gestionnaires Immobilier (Landlords & Managers)",
    "• Automatisation intégrale de la facturation mensuelle des loyers et quittances PDF.\n" +
    "• Calcul automatique des pénalités de retard et relances programmées par courriel.\n" +
    "• Vue synthétique du taux d'occupation des unités (Disponible, Loué, Maintenance).\n" +
    "• Journal d'audit légal traçant l'ensemble des modifications apportées aux baux et paiements.\n" +
    "• Exportation facile des rapports financiers pour la déclaration fiscale."
  );

  addBox("Locataires (Tenants)",
    "• Portefeuille de paiement multi-passerelles (Carte de crédit, Stripe, PayPal, Paystack, Razorpay).\n" +
    "• Portail web 24/7 pour consulter le bail actif, l'historique des reçus et l'état du compte.\n" +
    "• Système d'émission de billets de maintenance avec photos et suivi du statut d'intervention.\n" +
    "• Notifications automatiques avant la date d'échéance pour éviter les pénalités de retard."
  );

  addBox("Techniciens de Maintenance (Maintenance Staff)",
    "• Tableau de bord d'interventions classé par niveau d'urgence (URGENT, HIGH, MEDIUM, LOW).\n" +
    "• Mise à jour en direct de l'état d'avancement des réparations (OPEN -> IN_PROGRESS -> RESOLVED).\n" +
    "• Historique des pièces remplacées et notes d'intervention."
  );

  // =========================================================================
  // PAGE 3: CHAPITRE 1 (SUITE) - ANALYSE SWOT / FFOM EXHAUSTIVE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 1 — ANALYSE STRATÉGIQUE (SUITE)", "Matrice SWOT / FFOM Exhaustive du Système Bendo.ca");

  addChapterHeader(1.2, "Analyse SWOT / FFOM Approfondie");

  addBox("FORCES (STRENGTHS)",
    "1. Architecture Next.js 16 App Router avec React 19 Server Components offrant des performances exceptionnelles.\n" +
    "2. Base de données relationnelle MySQL gérée par Prisma ORM v7 avec typage TypeScript strict à 100%.\n" +
    "3. Système d'authentification robuste (Better Auth) avec gestion des rôles (RBAC) et cookies HTTP-Only.\n" +
    "4. Prise en charge native de 4 passerelles de paiement internationales (Stripe, PayPal, Paystack, Razorpay).\n" +
    "5. Moteur de facturation et cron jobs automatisés pour la gestion des retards de loyer."
  );

  addBox("FAIBLESSES (WEAKNESSES)",
    "1. Dépendance initiale au système de fichiers local avant la bascule vers le stockage AWS S3 Cloud.\n" +
    "2. Rigueur requise dans l'équipe pour synchroniser les migrations de schéma Prisma (npx prisma db push)."
  );

  addBox("OPPORTUNITÉS (OPPORTUNITIES)",
    "1. Intégration d'IA pour le scoring de crédit des candidats locataires lors des demandes de location.\n" +
    "2. Déploiement d'une application mobile Progressive Web App (PWA) pour les locataires et techniciens.\n" +
    "3. Connexion API directe avec les systèmes bancaires pour le prélèvement automatique Interac/ACH."
  );

  addBox("MENANCES (THREATS)",
    "1. Exigences strictes de conformité bancaire et normes de sécurité des données de paiement (PCI-DSS).\n" +
    "2. Évolutions des législations locales sur le plafonnement des loyers et le droit des baux."
  );

  // =========================================================================
  // PAGE 4: CHAPITRE 2 - ARCHITECTURE SYSTÈME & STACK TECHNIQUE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 2 — ARCHITECTURE SYSTÈME & STACK TECHNIQUE", "Choix Technologiques, Composants & Modèle Architectural");

  addChapterHeader(2, "Choix Technologiques & Justifications");

  addBox("Frontend & Rendu : Next.js 16 (App Router) & React 19",
    "Next.js 16 apporte le modèle de rendu React Server Components (RSC). Les composants de tableau de bord pré-rendent les données directement sur le serveur, éliminant les temps de chargement client et réduisant le bundle JavaScript envoyé aux navigateurs."
  );

  addBox("Langage & Typage Strict : TypeScript (v5.x)",
    "L'intégralité du projet est rédigée sous TypeScript en mode strict. Cela élimine les erreurs courantes de type 'undefined is not a function' et garantit une autocomplétion parfaite lors du développement des services métier."
  );

  addBox("Accès Données : Prisma ORM (v7.9.1) & Driver MySQL",
    "Prisma sert de pont type-safe entre le code TypeScript et la base de données MySQL. Il génère automatiquement les définitions de types correspondant exactement au schéma relationnel et gère le pool de connexions SQL de manière optimale."
  );

  addBox("Authentification : Better Auth & BCrypt 12 Rounds",
    "Better Auth gère la sécurité des identifiants, les cookies de session chiffrés et la vérification des mdp via le hachage Bcrypt (12 rounds), garantissant une protection contre les attaques de force brute."
  );

  // =========================================================================
  // PAGE 5: CHAPITRE 2 (SUITE) - MONOLITHE MODULAIRE VS MICROSERVICES
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 2 — STYLE D'ARCHITECTURE (SUITE)", "Monolithe Modulaire vs Microservices & Évolution");

  addChapterHeader(2.2, "Justification du Monolithe Modulaire (Modular Monolith)");
  doc.text(
    "Nous avons retenu l'architecture Monolithe Modulaire pour Bendo.ca. Contrairement à une architecture en microservices prématurée qui introduirait une complexité réseau et de déploiement considérable, le monolithe modulaire regroupe l'ensemble du système dans un projet unique, tout en maintenant une isolation stricte des sous-systèmes dans src/lib/services/."
  );

  addBox("Avantages Clés du Monolithe Modulaire pour Bendo.ca",
    "1. Déploiement Simplifié : Un seul dépôt Git, un seul build Next.js et un seul conteneur/serveur.\n" +
    "2. Performance Maximale : Les appels entre les services se font en mémoire serveur sans latence HTTP/gRPC.\n" +
    "3. Transactions Atomiques : Possibilité d'exécuter des transactions SQL multi-tables facilement via Prisma.\n" +
    "4. Refactorisation Facile : La modification des signatures de fonctions est immédiatement vérifiée par le compilateur TypeScript."
  );

  addSubHeader("Matrice Comparative d'Architecture");
  addBulletList([
    "Vitesse de développement : Monolithe Modulaire (Trés Rapide) vs Microservices (Lente)",
    "Complexité d'infrastructure : Monolithe Modulaire (Simple - 1 instance MySQL) vs Microservices (Élevée - N clusters)",
    "Latence inter-modules : Monolithe Modulaire (0ms) vs Microservices (10-50ms par appel réseau)",
    "Évolutivité future : L'isolation des services sous src/lib/services/ permettra d'extraire des microservices au besoin."
  ]);

  // =========================================================================
  // PAGES 6-9: CHAPITRE 3 - SPÉCIFICATION DÉTAILLÉE DU SCHÉMA DE DONNÉES
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 3 — SCHÉMA DE DONNÉES MYSQL & PRISMA", "Définition Complète des Tables et Types (Partie 1)");

  addChapterHeader(3, "Modèle de Données Relationnel MySQL");
  doc.text("Le schéma répertorie 14 tables relationnelles interconnectées définies dans prisma/schema.prisma :");

  addBox("Table 1 : users (Utilisateurs)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY (UUID v4)\n" +
    "• email : VARCHAR(255) UNIQUE NOT NULL\n" +
    "• name / firstName / lastName : VARCHAR(255)\n" +
    "• role : ENUM('ADMIN', 'LANDLORD', 'PROPERTY_MANAGER', 'TENANT', 'MAINTENANCE') DEFAULT 'TENANT'\n" +
    "• status : VARCHAR(50) DEFAULT 'ACTIVE'\n" +
    "• isActive / isLocked : BOOLEAN\n" +
    "• phone / company / city / address : VARCHAR\n" +
    "• createdAt / updatedAt : DATETIME(3)"
  );

  addBox("Table 2 : accounts (Comptes d'Authentification Better Auth)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• userId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• providerId / accountId : VARCHAR(255)\n" +
    "• password : TEXT (Hash Bcrypt 12 rounds)\n" +
    "• accessToken / refreshToken : TEXT"
  );

  addBox("Table 3 : sessions (Sessions Active Utilisateurs)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• userId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• token : VARCHAR(255) UNIQUE NOT NULL\n" +
    "• expiresAt : DATETIME(3)\n" +
    "• ipAddress / userAgent : TEXT"
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 3 — SCHÉMA DE DONNÉES MYSQL & PRISMA", "Définition Complète des Tables et Types (Partie 2)");

  addBox("Table 4 : properties (Immeubles et Propriétés)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• name : VARCHAR(255) NOT NULL\n" +
    "• type : VARCHAR(100) DEFAULT 'APARTMENT'\n" +
    "• address / city / state / postalCode / country : VARCHAR\n" +
    "• ownerId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• status : ENUM('AVAILABLE', 'OCCUPIED', 'MAINTENANCE')\n" +
    "• detailsJson : LONGTEXT (Données complémentaires JSON)"
  );

  addBox("Table 5 : units (Logements / Appartements)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• propertyId : VARCHAR(255) FOREIGN KEY (properties.id)\n" +
    "• unitNumber : VARCHAR(50) NOT NULL\n" +
    "• bedrooms : INT, bathrooms : FLOAT, squareFootage : INT\n" +
    "• rentAmount / securityDeposit : DECIMAL(10,2)\n" +
    "• status : ENUM('AVAILABLE', 'OCCUPIED', 'MAINTENANCE')"
  );

  addBox("Table 6 : tenants (Profils Locataires)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• userId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• unitId : VARCHAR(255) FOREIGN KEY (units.id)\n" +
    "• emergencyContact / notes : TEXT"
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 3 — SCHÉMA DE DONNÉES MYSQL & PRISMA", "Définition Complète des Tables et Types (Partie 3)");

  addBox("Table 7 : leases (Baux d'Habitation)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• propertyId : VARCHAR(255) FOREIGN KEY (properties.id)\n" +
    "• unitId : VARCHAR(255) FOREIGN KEY (units.id)\n" +
    "• tenantId : VARCHAR(255) FOREIGN KEY (tenants.id)\n" +
    "• startDate / endDate : DATETIME NOT NULL\n" +
    "• rentAmount / securityDeposit : DECIMAL(10,2)\n" +
    "• status : ENUM('DRAFT', 'PENDING', 'ACTIVE', 'EXPIRED', 'TERMINATED')"
  );

  addBox("Table 8 : invoices (Factures et Échéances de Loyer)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• leaseId : VARCHAR(255) FOREIGN KEY (leases.id)\n" +
    "• tenantId : VARCHAR(255) FOREIGN KEY (tenants.id)\n" +
    "• amount : DECIMAL(10,2) NOT NULL\n" +
    "• dueDate : DATETIME NOT NULL, paidDate : DATETIME?\n" +
    "• status : ENUM('DRAFT', 'PENDING', 'PAID', 'OVERDUE', 'CANCELLED')"
  );

  addBox("Table 9 : payments (Paiements Réalisés)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• invoiceId : VARCHAR(255) FOREIGN KEY (invoices.id)\n" +
    "• tenantId : VARCHAR(255) FOREIGN KEY (tenants.id)\n" +
    "• amount : DECIMAL(10,2) NOT NULL\n" +
    "• paymentMethod : VARCHAR(50) ('CREDIT_CARD', 'PAYPAL')\n" +
    "• stripePaymentIntentId / transactionId : VARCHAR(255)"
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 3 — SCHÉMA DE DONNÉES MYSQL & PRISMA", "Définition Complète des Tables et Types (Partie 4)");

  addBox("Table 10 : maintenance_requests (Tickets d'Intervention)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• propertyId : VARCHAR(255) FOREIGN KEY (properties.id)\n" +
    "• unitId : VARCHAR(255) FOREIGN KEY (units.id)\n" +
    "• tenantId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• assignedTo : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• title : VARCHAR(255), description : TEXT\n" +
    "• priority : ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT')\n" +
    "• status : ENUM('OPEN', 'IN_PROGRESS', 'PENDING_PARTS', 'RESOLVED')"
  );

  addBox("Table 11 : documents (Fichiers & Pièces Jointes)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• name : VARCHAR(255), fileUrl : TEXT, fileType : VARCHAR(50)\n" +
    "• uploadedBy : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• propertyId / leaseId : VARCHAR(255) FOREIGN KEY"
  );

  addBox("Table 12 : audit_logs (Journal d'Audit de Sécurité)",
    "Colonnes :\n" +
    "• id : VARCHAR(255) PRIMARY KEY\n" +
    "• userId : VARCHAR(255) FOREIGN KEY (users.id)\n" +
    "• action : VARCHAR(100), resource : VARCHAR(100)\n" +
    "• detailsJson : TEXT, ipAddress : VARCHAR(45), createdAt : DATETIME"
  );

  // =========================================================================
  // PAGES 10-13: CHAPITRE 4 - DIAGRAMMES DE SÉQUENCE ET PROCESSUS METIER
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 4 — DIAGRAMMES DE SÉQUENCE METIER", "Flux 1 : Authentification & Inscription Sécurisée (Better Auth)");

  addChapterHeader(4, "Diagrammes de Séquence des Processus Critiques");

  const seqAuthDetailed = 
    "Client (Browser)             Next.js Route Handler         Better Auth / Prisma          MySQL Database\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Saisie Identifiants ---> POST /api/auth/sign-in   --->\n" +
    "                             2. Vérifier Email        ---> prisma.user.findUnique() ---> SELECT User\n" +
    "                             3. Valider Hash Bcrypt   ---> Compare Hash 12 Rounds\n" +
    "                             4. Créer Session SQL     ---> prisma.session.create()  ---> INSERT Session\n" +
    "                             5. Logger Connexion      ---> auditService.logLogin()  ---> INSERT AuditLog\n" +
    " <--- Set Cookie HTTP-Only - 6. Renvoyer Token Session  <---\n";
  addBox("Diagramme de Séquence : Connexion & Session", seqAuthDetailed);

  doc.addPage();
  addHeaderBanner("CHAPITRE 4 — DIAGRAMMES DE SÉQUENCE METIER", "Flux 2 : Moteur de Facturation Automatisée & Pénalités");

  const seqBillingDetailed = 
    "Cron Scheduler (Vercel)      API Cron Route (/invoice)     Invoice Service               MySQL Database\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Déclenchement 00:00  -> GET /api/cron/invoice-status\n" +
    "                             2. Lister baux actifs    ---> prisma.lease.findMany()  ---> SELECT Leases\n" +
    "                             3. Détecter retards      ---> Apply LateFeeAlgorithm\n" +
    "                             4. Calculer Pénalités    ---> (Rent * % Retard)\n" +
    "                             5. Insérer Factures      ---> prisma.invoice.create()  ---> INSERT Invoices\n" +
    "                             6. Envoyer Avis Courriel ---> Nodemailer SMTP Service\n";
  addBox("Diagramme de Séquence : Facturation Mensuelle Automatisée", seqBillingDetailed);

  doc.addPage();
  addHeaderBanner("CHAPITRE 4 — DIAGRAMMES DE SÉQUENCE METIER", "Flux 3 : Traitement des Paiements Stripe & Webhooks");

  const seqStripeDetailed = 
    "Locataire (UI)        Next.js Checkout     Stripe API Gateway   Webhook Handler       MySQL Database\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Cliquer Payer ---> POST /checkout ---> Create PaymentIntent ->\n" +
    " 2. Saisie Carte  ---> Confirmer      ---> Valider Carte        ->\n" +
    "                                           3. Event Success     ---> POST /webhooks/stripe\n" +
    "                                                                     4. Passer Facture  -> UPDATE Invoice (PAID)\n" +
    "                                                                     5. Créer Reçu      -> INSERT Payment\n";
  addBox("Diagramme de Séquence : Paiement Carte de Crédit Stripe", seqStripeDetailed);

  doc.addPage();
  addHeaderBanner("CHAPITRE 4 — DIAGRAMMES DE SÉQUENCE METIER", "Flux 4 : Ticketing & Intervention de Maintenance");

  const seqMaintenanceDetailed = 
    "Locataire             Next.js API Handler          Dispatch Service              Technicien Assigned\n" +
    "--------------------------------------------------------------------------------------------------------\n" +
    " 1. Soumettre Ticket -> POST /api/maintenance ---> Create Ticket (OPEN)    --->\n" +
    "                       2. Signaler Urgence     ---> Dispatch Push Notification -> Priority Alert\n" +
    "                       3. Assigner Technicien  ---> UPDATE Ticket (IN_PROGRESS)-> Notification Technicien\n" +
    "                       4. Valider Réparation   ---> UPDATE Ticket (RESOLVED)   ---> Reçu de clôture au locataire\n";
  addBox("Diagramme de Séquence : Traitement d'un Ticket de Maintenance", seqMaintenanceDetailed);

  // =========================================================================
  // PAGES 14-15: CHAPITRE 5 - PERFORMANCE & DESIGN SYSTEM
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 5 — PERFORMANCE & DESIGN SYSTEM", "Optimisations Core Web Vitals & Ergonomie UX/UI");

  addChapterHeader(5, "Performance & Connection Pooling");

  addBox("Optimisation Core Web Vitals (INP / LCP / CLS)",
    "• LCP (Largest Contentful Paint) < 1.2s : Obtenu par le rendu serveur précoce des tableaux de bord financiers.\n" +
    "• INP (Interaction to Next Paint) < 50ms : Découplage des formulaires interactifs et micro-animations Tailwind.\n" +
    "• CLS (Cumulative Layout Shift) = 0 : Dimensions explicites définies sur l'intégralité des conteneurs UI."
  );

  addBox("Gestion du Pool de Connexions MySQL",
    "Prisma Client réutilise les connexions TCP grâce à l'instance singleton déclarée dans src/lib/db.ts, évitant ainsi l'épuisement du pool de connexions MySQL sous forte charge ou lors du développement XAMPP local."
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 5 — DESIGN SYSTEM UX/UI (SUITE)", "Spécification Visuelle & Composants UI");

  addBox("Charte Graphique & Tokens de Style",
    "• Palette Principale : Deep Navy Slate (#0F172A), Royal Blue (#2563EB), Emerald Green (#10B981), Crimson (#EF4444).\n" +
    "• Typographie : Polices système Inter avec hiérarchie stricte (H1: 28px/800, H2: 20px/700, Body: 14px/400).\n" +
    "• Effets Visuels : Surfaces Glassmorphism (backdrop-blur-md, bordures translucides rgba(255,255,255,0.1)).\n" +
    "• Accessibilité (A11y) : Respect des normes WCAG 2.1 AA avec ratios de contraste élevés et gestion complète du focus clavier."
  );

  // =========================================================================
  // PAGES 16-17: CHAPITRE 6 - SÉCURITÉ, AUDIT & CONFORMITÉ
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 6 — SÉCURITÉ & AUDITABILITÉ", "Protections OWASP Top 10 & Chiffrement des Données");

  addChapterHeader(6, "Sécurité & Journalisation d'Audit");

  addBox("Protections OWASP Intégrées",
    "1. Injections SQL : Impossibles grâce aux requêtes paramétrées automatiques de Prisma ORM.\n" +
    "2. Cross-Site Scripting (XSS) : Échappement automatique de toutes les variables JSX par React 19.\n" +
    "3. CSRF & Session Hijacking : Cookies de session configurés avec SameSite=Lax, HttpOnly et Secure.\n" +
    "4. Rate Limiting : Blocage des tentatives de force brute après 5 échecs de connexion consécutifs."
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 6 — CONFORMITÉ & AUDIT LOGS (SUITE)", "Journal d'Audit Temps Réel & Confidentialité");

  addBox("Journal d'Audit Temps Réel (AuditLog)",
    "Chaque action d'administration ou de modification financière génère un enregistrement immutable dans la table audit_logs contenant l'ID de l'utilisateur, l'action exécutée, l'adresse IP et l'horodatage précis à la milliseconde."
  );

  // =========================================================================
  // PAGES 18-19: CHAPITRE 7 - ARCHITECTURE DE DÉPLOIEMENT & CI/CD
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 7 — DÉPLOIEMENT & PIPELINE CI/CD", "Configuration Local XAMPP vs Production Cloud");

  addChapterHeader(7, "Environnements de Déploiement");

  addBox("Environnement Local Développeur (XAMPP MySQL)",
    "• Serveur Web : Next.js App Server (http://localhost:3000)\n" +
    "• Service Base de données : MySQL / MariaDB via XAMPP Control Panel (Port 3306, bendo_db)\n" +
    "• Fichier de configuration : .env.local avec DATABASE_URL=\"mysql://root:@localhost:3306/bendo_db\"\n" +
    "• Commande d'application du schéma : npx prisma db push"
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 7 — PIPELINE CI/CD CLOUD (SUITE)", "Intégration & Déploiement Continu via GitHub Actions");

  addBox("Pipeline CI/CD de Production Cloud",
    "1. Trigger : Push ou Pull Request sur la branche master.\n" +
    "2. Quality Gate : Vérification du typage TypeScript (npx tsc --noEmit) & Linter.\n" +
    "3. Automated Testing : Exécution des tests algorithmiques (npm run test:domain-algorithms).\n" +
    "4. Prisma Migration Check : Validation de l'intégrité du schéma relationnel.\n" +
    "5. Deployment : Build du bundle de production Next.js et déploiement conteneurisé."
  );

  // =========================================================================
  // PAGES 20-21: CHAPITRE 8 - WORKFLOW GIT & GUIDE D'ÉQUIPE
  // =========================================================================
  doc.addPage();
  addHeaderBanner("CHAPITRE 8 — WORKFLOW GIT & GUIDE D'ÉQUIPE", "Organisation des Branches & Conventions de Code");

  addChapterHeader(8, "Guide de Collaboration Git");

  addBox("Routine Quotidienne de Développement",
    "1. Travailler sur sa branche dédiée (ex: sif) : git checkout sif\n" +
    "2. Sauvegarder son travail : git add . && git commit -m \"Description\" && git push origin sif\n" +
    "3. Synchroniser avec master : git pull origin master && npx prisma db push\n" +
    "4. Fusionner vers master (quand la tâche est finie) : git checkout master && git merge sif && git push origin master"
  );

  doc.addPage();
  addHeaderBanner("CHAPITRE 8 — CONVENTIONS DE CODE (SUITE)", "Normes de Codage TypeScript & Recommandations");

  addBox("Normes de Découpage du Code",
    "• src/app/ : Pages et Route Handlers Next.js 16 uniquement.\n" +
    "• src/components/ : Composants UI réutilisables découpés par domaine.\n" +
    "• src/lib/services/ : Logique métier et requêtes Prisma isolées de la couche d'affichage.\n" +
    "• prisma/schema.prisma : Source de vérité unique pour la base de données."
  );

  // =========================================================================
  // PAGE 22: ANNEXE - INDEX DES FICHIERS & SCRIPTS
  // =========================================================================
  doc.addPage();
  addHeaderBanner("ANNEXE — INDEX DES FICHIERS & SCRIPTS", "Répertoire Complet des Modules du Projet Bendo.ca");

  addChapterHeader("A", "Index des Fichiers Clés");

  addBox("Fichiers de Configuration & Schémas",
    "• prisma/schema.prisma : Schéma de base de données MySQL / Prisma ORM\n" +
    "• prisma.config.ts : Configuration Prisma 7\n" +
    "• src/lib/db.ts : Singleton du client Prisma\n" +
    "• src/lib/better-auth.ts : Configuration de l'authentification Better Auth avec adaptateur Prisma"
  );

  addBox("Scripts de Maintenance & Seeding",
    "• src/scripts/seed-demo-accounts.ts : Script d'initialisation des comptes démo\n" +
    "• src/scripts/seed-demo-data.ts : Script de remplissage des données de test\n" +
    "• src/scripts/reconcile-data-integrity.ts : Script de réconciliation d'intégrité des données"
  );

  // Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Documentation Exhaustive Bendo.ca (PropertyPro) v3.0.0 — Page ${i + 1} sur ${range.count}`,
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

const outputPath = process.argv[2] || path.join(__dirname, "../Documentation_Exhaustive_Bendo_ca.pdf");
buildExhaustiveDoc(outputPath)
  .then((p) => console.log("22-Page Master PDF successfully created at:", p))
  .catch((e) => console.error("Error creating 22-page PDF:", e));
