const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

function buildArchitecturePdf(outputPath) {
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
  const DARK = "#1E293B";       // Text Charcoal
  const LIGHT_BG = "#F8FAFC";   // Off-white card
  const BORDER = "#CBD5E1";

  function addHeaderBanner(title, subtitle) {
    doc.rect(0, 0, 595.28, 105).fill(PRIMARY);
    doc.fillColor("#FFFFFF").fontSize(16).font("Helvetica-Bold").text(title, 40, 25, { width: 515 });
    if (subtitle) {
      doc.fillColor("#93C5FD").fontSize(9.5).font("Helvetica").text(subtitle, 40, 60, { width: 515 });
    }
    doc.y = 120;
  }

  function addSectionHeader(num, title) {
    doc.moveDown(0.6);
    doc.fillColor(BRAND).fontSize(13).font("Helvetica-Bold").text(`${num}. ${title.toUpperCase()}`);
    doc.strokeColor(SECONDARY).lineWidth(1.5).moveTo(40, doc.y + 3).lineTo(555, doc.y + 3).stroke();
    doc.moveDown(0.5);
    doc.fillColor(DARK).font("Helvetica").fontSize(9);
  }

  function addSubHeader(title) {
    doc.moveDown(0.3);
    doc.fillColor(SECONDARY).fontSize(10.5).font("Helvetica-Bold").text(title);
    doc.moveDown(0.2);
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

  function addBulletList(items) {
    items.forEach(item => {
      doc.fillColor(DARK).font("Helvetica").fontSize(8.5).text(`•  ${item}`, { indent: 10, width: 495 });
      doc.moveDown(0.2);
    });
    doc.moveDown(0.4);
  }

  // =========================================================================
  // PAGE 1: PRÉSENTATION ET STACK TECHNIQUE
  // =========================================================================
  addHeaderBanner("ARCHITECTURE ET GUIDE TECHNIQUE DU PROJET BENDO.CA", "PropertyPro — Guide Explicatif Complet de l'Architecture, du Code, des Données et du Déploiement");

  doc.fillColor(DARK).fontSize(9.5).font("Helvetica");
  doc.text("Projet : Bendo.ca / PropertyPro (Plateforme SaaS Immobilière)", 40, 125);
  doc.text("Auteurs : Équipe d'Ingénierie Bendo.ca | Version : 3.0.0 (Next.js 16 / React 19 / MySQL / Prisma ORM v7)", 40, 138);
  doc.y = 155;

  addSectionHeader(1, "Comment est fait le Projet (Stack Technique & Fondations)");
  doc.text(
    "Le projet Bendo.ca est développé sous la forme d’une application web moderne et robuste, construite avec des technologies éprouvées dans le monde de l'ingénierie logicielle."
  );

  addBox("Composition de la Stack Technique",
    "1. Rendu & Framework Web : Next.js 16 (App Router) avec React 19. Permet d'exécuter des React Server Components (RSC) qui chargent les données côté serveur pour des performances maximales sans spinner de chargement.\n" +
    "2. Langage de Programmation : TypeScript en mode strict. Élimine 90% des bugs d'exécution en vérifiant les types de variables à la compilation.\n" +
    "3. Base de Données Relationnelle : MySQL / MariaDB (exécuté localement sous XAMPP sur le port 3306 en développement, et hébergé sur un service Cloud Managed en production).\n" +
    "4. Couche d'Accès aux Données (ORM) : Prisma ORM v7. Sert de passerelle type-safe entre le code TypeScript et MySQL.\n" +
    "5. Authentification & Sécurité : Better Auth avec adaptateur Prisma MySQL. Gère les rôles (RBAC), les mots de passe hachés en Bcrypt et les sessions sécurisées via des cookies HTTP-Only."
  );

  // =========================================================================
  // PAGE 2: STYLE D'ARCHITECTURE - MONOLITHE MODULAIRE VS MICROSERVICES
  // =========================================================================
  doc.addPage();
  addHeaderBanner("STYLE D'ARCHITECTURE SYSTÈME", "Monolithe Modulaire vs Microservices — Justification & Choix Technique");

  addSectionHeader(2, "Le Type d'Architecture : Monolithe Modulaire (Modular Monolith)");
  doc.text(
    "Le projet Bendo.ca est conçu selon une architecture Monolithe Modulaire (Modular Monolith), et non en microservices. Ce choix a été mûrement réfléchi pour répondre aux besoins de performance et de simplicité du projet."
  );

  addBox("Pourquoi PAS les Microservices à ce stade ?",
    "Les microservices consistent à couper l'application en plusieurs petits serveurs séparés (ex: un serveur Auth, un serveur Paiement, un serveur Maintenance). Bien que populaire, cela introduit une complexité énorme :\n" +
    "• Latence Réseau : Chaque action nécessite des requêtes HTTP/gRPC entre serveurs (latence de 10 à 50 ms par appel).\n" +
    "• Complexité d'Infrastructure : Il faut gérer plusieurs bases de données, plusieurs déploiements et des outils de communication complexes (Kafka, RabbitMQ).\n" +
    "• Coûts Élevés : Nécessite plusieurs instances de serveurs et clusters cloud dès le départ."
  );

  addBox("Pourquoi le MONOLITHE MODULAIRE est le meilleur choix pour Bendo.ca",
    "1. Déploiement Simplifié : Une seule codebase unifiée sous Next.js, un seul build et un seul serveur à déployer.\n" +
    "2. Latence Égale à 0 ms : Les appels entre le frontend et la base de données se font directement en mémoire serveur.\n" +
    "3. Transactions Atomiques : Les opérations financières (ex: créer un bail + générer une facture) se font dans une transaction SQL unique.\n" +
    "4. Isolation Propre sous src/lib/services/ : Le code est découpé par domaine métier (AuthService, LeaseService, InvoiceService). Si le trafic devient massif à l'avenir, un module pourra être extrait en microservice sans tout réécrire !"
  );

  // =========================================================================
  // PAGE 3: COMMUNICATION AVEC LA BASE DE DONNÉES
  // =========================================================================
  doc.addPage();
  addHeaderBanner("COMMUNICATION AVEC LA BASE DE DONNÉES (MYSQL & PRISMA)", "Schéma Relationnel, Singleton Connection Pooling & Type-Safety");

  addSectionHeader(3, "La Communication avec la Base de Données");
  doc.text(
    "L'application interagit avec MySQL via l'ORM Prisma v7. Aucune requête texte SQL brute n'est rédigée à la main (ex: pas de 'SELECT * FROM users'), ce qui élimine totalement les risques d'injection SQL."
  );

  addBox("1. Le Schéma de Données (prisma/schema.prisma)",
    "Le fichier prisma/schema.prisma est la source de vérité unique du projet. Il définit 14 tables relationnelles interconnectées (User, Property, Unit, Tenant, Lease, Invoice, Payment, MaintenanceRequest, Document, AuditLog, etc.)."
  );

  addBox("2. Le Singleton de Connexion (src/lib/db.ts)",
    "Pour éviter que Next.js ne crée une nouvelle connexion à MySQL à chaque clic (ce qui saturerait le serveur XAMPP local), nous utilisons le pattern Singleton dans src/lib/db.ts :\n\n" +
    "import { PrismaClient } from \"@prisma/client\";\n" +
    "declare global { var _prisma: PrismaClient | undefined; }\n" +
    "export const prisma = global._prisma ?? new PrismaClient();\n" +
    "if (process.env.NODE_ENV !== \"production\") { global._prisma = prisma; }\n" +
    "export default prisma;\n\n" +
    "Ce code réutilise le pool de connexions TCP de manière optimale."
  );

  // =========================================================================
  // PAGE 4: DEV VS PROD ET WORKFLOW GIT
  // =========================================================================
  doc.addPage();
  addHeaderBanner("FONCTIONNEMENT DEV VS PROD AVEC GIT ET MYSQL", "Gestion des Bases Locales, Isolation des Données & Synchronisation");

  addSectionHeader(4, "Méthode de Fonctionnement en DEV vs PROD avec Git");

  addSubHeader("4.1 Isolation des Données en Développement (DEV)");
  doc.text(
    "En développement local, chaque développeur (ex: vous sur la branche 'sif' et votre collègue Karim sur la branche 'karim') possède sa propre base de données MySQL dans son serveur XAMPP local (port 3306).\n" +
    "• Vos données de test locales n'impactent pas celles de votre collègue.\n" +
    "• Vous pouvez tester, supprimer des utilisateurs ou simuler des impayés sans casser le travail de votre collègue."
  );

  addSubHeader("4.2 Comment les tables restent identiques grâce à Git & Master");
  addBox("Le Mécanisme de Synchronisation du Schéma",
    "1. Quand vous ou votre collègue ajoutez ou modifiez une table dans prisma/schema.prisma, vous poussez le fichier sur la branche master via Git.\n" +
    "2. L'autre développeur fait simplement : git pull origin master.\n" +
    "3. Il lance la commande dans son terminal : npx prisma db push.\n" +
    "4. Prisma compare la base MySQL locale avec le nouveau schéma et crée les nouvelles tables automatiquement sur son XAMPP sans effacer ses données de test !"
  );

  addSubHeader("4.3 En Production (PROD)");
  doc.text(
    "En Production, l'application se connecte à une base de données MySQL centrale hébergée dans le Cloud (ex: AWS RDS MySQL ou PlanetScale).\n" +
    "• Les migrations sont appliquées automatiquement lors du déploiement Cloud via la commande 'npx prisma migrate deploy'.\n" +
    "• Les données réelles des clients y sont sauvegardées et isolées des environnements de test."
  );

  // =========================================================================
  // PAGE 5: DÉPLOIEMENT & PIPELINE CI/CD
  // =========================================================================
  doc.addPage();
  addHeaderBanner("TYPE DE DÉPLOIEMENT & PIPELINE AUTOMATISÉ", "Déploiement Local XAMPP vs Production Cloud Vercel & GitHub Actions");

  addSectionHeader(5, "Le Type de Déploiement");

  addBox("1. Déploiement Local de Développement",
    "• Serveur Web : Serveur de développement Next.js (http://localhost:3000).\n" +
    "• Serveur de Base de données : MySQL / MariaDB via XAMPP Control Panel (Port 3306, bendo_db).\n" +
    "• Variables d'environnement : Fichier local .env.local contenant DATABASE_URL=\"mysql://root:@localhost:3306/bendo_db\"."
  );

  addBox("2. Déploiement Cloud de Production",
    "• Hosting Frontend & API Routes : Vercel ou conteneur Docker hébergé sur AWS EC2 / DigitalOcean.\n" +
    "• Hosting Base de Données : Instance MySQL Managed Cloud sécurisée avec sauvegardes quotidiennes.\n" +
    "• Pipeline CI/CD (GitHub Actions) :\n" +
    "  1. Vérification automatique du typage TypeScript (npx tsc --noEmit).\n" +
    "  2. Exécution de la suite de tests unitaires.\n" +
    "  3. Validation du schéma Prisma et déploiement automatique dès qu'un commit est validé sur master."
  );

  // =========================================================================
  // PAGE 6: FONCTIONNALITÉS DU PROJET
  // =========================================================================
  doc.addPage();
  addHeaderBanner("PANOPLIE DES FONCTIONNALITÉS DU PROJET BENDO.CA", "Décomposition des Portails Utilisateurs & Services Métier");

  addSectionHeader(6, "Les Fonctionnalités Clés par Rôle Utilisateur");

  addBox("Portail Propriétaires / Gestionnaires (Landlords & Managers)",
    "• Gestion du Parc Immobilier : Ajout et modification des immeubles (properties) et des logements (units).\n" +
    "• Gestion des Baux : Création, renouvellement et résiliation des contrats de location (leases).\n" +
    "• Tableau de Bord Financier : Suivi du taux d'occupation, revenus mensuels et factures en retard.\n" +
    "• Facturation Automatique : Moteur cron mensuel avec calcul automatique des pénalités de retard.\n" +
    "• Journal d'Audit (AuditLog) : Traçabilité complète de chaque action sensible réalisée sur le système."
  );

  addBox("Portail Locataires (Tenants)",
    "• Consultation 24/7 : Accès à l'appartement loué, au montant du loyer et aux dates du bail.\n" +
    "• Paiement en Ligne Multi-Passerelles : Paiement par carte bancaire via Stripe, PayPal, Paystack ou Razorpay.\n" +
    "• Quittances PDF : Téléchargement automatique des reçus officiels dès validation du paiement.\n" +
    "• Ticketing Maintenance : Soumission de demandes de réparation avec description et niveau d'urgence."
  );

  addBox("Portail Techniciens de Maintenance (Maintenance Staff)",
    "• Feed d'Interventions : Vue priorisée des tickets (URGENT, HIGH, MEDIUM, LOW).\n" +
    "• Mise à Jour du Statut : Passage des tickets de OPEN à IN_PROGRESS puis RESOLVED."
  );

  // Footer & Page Numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor("#9CA3AF").fontSize(8).font("Helvetica").text(
      `Architecture et Fonctionnement Bendo.ca (PropertyPro) v3.0.0 -- Page ${i + 1} sur ${range.count}`,
      40,
      812,
      { align: "center", width: 515 }
    );
  }

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

const pdfPath = process.argv[2] || path.join(__dirname, "../Architecture_et_Fonctionnement_Bendo_ca.pdf");
buildArchitecturePdf(pdfPath)
  .then((p) => console.log("Architecture PDF successfully created at:", p))
  .catch((e) => console.error("Error generating Architecture PDF:", e));
