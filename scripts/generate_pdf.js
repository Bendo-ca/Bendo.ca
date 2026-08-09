const { jsPDF } = require("jspdf");
const fs = require("fs");
const path = require("path");

const doc = new jsPDF({
  orientation: "p",
  unit: "pt",
  format: "a4",
});

const pageWidth = doc.internal.pageSize.getWidth();
const pageHeight = doc.internal.pageSize.getHeight();
const margin = 40;
const contentWidth = pageWidth - margin * 2;
let y = margin;
let pageNumber = 1;

function checkPageBreak(neededHeight = 40) {
  if (y + neededHeight > pageHeight - margin - 20) {
    drawFooter();
    doc.addPage();
    pageNumber++;
    y = margin + 25;
    drawHeader();
  }
}

function drawHeader() {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text("BENDO.CA — COMPLETE TECHNICAL ARCHITECTURE & OPERATIONS GUIDE", margin, margin + 5);
  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, margin + 10, pageWidth - margin, margin + 10);
}

function drawFooter() {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(140, 140, 140);
  doc.setLineWidth(0.5);
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, pageHeight - margin - 10, pageWidth - margin, pageHeight - margin - 10);
  doc.text(`Page ${pageNumber}`, pageWidth - margin - 30, pageHeight - margin + 2);
  doc.text("Confidential & Proprietary — Bendo.ca / PropertyPro v3.0.0", margin, pageHeight - margin + 2);
}

function addTitle(text) {
  checkPageBreak(50);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(24, 43, 73);
  doc.text(text, margin, y + 15);
  y += 35;
}

function addSubtitle(text) {
  checkPageBreak(30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(41, 128, 185);
  doc.text(text, margin, y + 12);
  y += 24;
}

function addHeading(text) {
  checkPageBreak(25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 30, 30);
  doc.text(text, margin, y + 10);
  y += 18;
}

function addParagraph(text) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(50, 50, 50);
  const lines = doc.splitTextToSize(text, contentWidth);
  const blockHeight = lines.length * 12;
  checkPageBreak(blockHeight);
  doc.text(lines, margin, y + 8);
  y += blockHeight + 6;
}

function addBullet(label, text) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);
  const fullLabel = `• ${label}: `;
  const labelWidth = doc.getTextWidth(fullLabel);
  
  doc.setFont("helvetica", "normal");
  const lines = doc.splitTextToSize(text, contentWidth - labelWidth);
  const blockHeight = lines.length * 12;
  checkPageBreak(blockHeight);

  doc.setFont("helvetica", "bold");
  doc.text(fullLabel, margin, y + 8);
  doc.setFont("helvetica", "normal");
  doc.text(lines, margin + labelWidth, y + 8);
  y += blockHeight + 4;
}

function addTable(headers, rows) {
  const colWidth = contentWidth / headers.length;
  const rowHeight = 16;
  
  checkPageBreak((rows.length + 1) * rowHeight + 10);

  doc.setFillColor(240, 244, 248);
  doc.rect(margin, y, contentWidth, rowHeight, "F");
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(24, 43, 73);
  
  headers.forEach((h, i) => {
    doc.text(h, margin + i * colWidth + 5, y + 11);
  });
  y += rowHeight;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(50, 50, 50);

  rows.forEach((row, rowIndex) => {
    checkPageBreak(rowHeight);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    row.forEach((cell, cellIndex) => {
      const cellText = doc.splitTextToSize(String(cell), colWidth - 10)[0] || "";
      doc.text(cellText, margin + cellIndex * colWidth + 5, y + 11);
    });
    y += rowHeight;
  });
  y += 8;
}

// Build Content
drawHeader();
y += 15;

addTitle("Bendo.ca — Technical Architecture & Operations");
addParagraph("Complete documentation and reference manual for Bendo.ca (PropertyPro v3.0.0), detailing system architecture, tech stack, database schemas, local setup, security protocols, and operational workflows.");

addSubtitle("1. Executive Summary & Core Purpose");
addParagraph("Bendo.ca is an enterprise-grade Property Management SaaS designed to streamline operations for Landlords, Property Managers, Tenants, and Maintenance Teams. The system automates property listings, lease agreements, tenant onboarding, financial accounting, recurring invoicing, maintenance ticketing, and multi-channel communications.");

addSubtitle("2. Complete Technology Stack");
addTable(
  ["Layer", "Technology", "Description & Usage"],
  [
    ["Framework", "Next.js 16 (App Router)", "React 19, Turbopack, Server Actions & API Routes"],
    ["Language", "TypeScript 5.9", "Strict typing, Zod schema validation"],
    ["Database", "MySQL / MariaDB (XAMPP)", "Prisma 7.9 ORM, database: bendo_db on port 3307"],
    ["Authentication", "Better Auth (better-auth)", "Multi-role RBAC, session tokens, security policy"],
    ["Styling & UI", "Tailwind CSS v4 + Radix UI", "Responsive design, dark mode, Lucide icons"],
    ["Payments", "Stripe, PayPal, Razorpay", "Automated rent collection & webhook handling"],
    ["File Storage", "Cloudflare R2 / Local Disk", "S3-compatible bucket or local ./uploads"],
    ["Scheduler", "FullCalendar + Cron", "Lease renewals, inspections & recurring billing"]
  ]
);

addSubtitle("3. System Architecture & Core Modules");
addBullet("Properties & Units", "Supports multi-unit buildings and standalone properties, tracking square footage, bedrooms, rent rates, security deposit rules, and occupancy status.");
addBullet("Lease Management", "Drafts, activates, and tracks active/expired leases with attached documents, payment terms, and automated renewal triggers.");
addBullet("Accounting & Invoicing", "Automated invoice creation, late fee calculations, grace period enforcement, rent proration, and multi-gateway payment processing.");
addBullet("Maintenance Ticketing", "Work order dispatching with priority levels (Low, Medium, High, Urgent), assignee tracking, and status transitions.");
addBullet("Calendar & Scheduling", "FullCalendar integration for maintenance appointments, property viewings, and inspection logs.");
addBullet("Communications", "In-app tenant/landlord messaging, role-targeted broadcast announcements, email templates via Nodemailer, and browser push notifications (VAPID).");

addSubtitle("4. Database Schema & Data Models (Prisma 7)");
addParagraph("The database schema encompasses 15 core entities optimized for MySQL performance:");
addTable(
  ["Model Name", "Table Name", "Key Responsibilities"],
  [
    ["User", "users", "Accounts, authentication details, assigned roles & contact info"],
    ["Session", "sessions", "Better Auth active user sessions, tokens, and IP tracking"],
    ["Account", "accounts", "OAuth providers and password credentials"],
    ["Property", "properties", "Real estate asset metadata, address, owner association"],
    ["Unit", "units", "Individual rentable spaces, rent pricing, bedroom/bathroom stats"],
    ["Tenant", "tenants", "Tenant profiles, assigned units, emergency contacts, notes"],
    ["Lease", "leases", "Binding agreements, lease periods, deposit details, terms"],
    ["Invoice", "invoices", "Rent bills, due dates, payment status, associated lease"],
    ["Payment", "payments", "Completed transactions, Stripe payment intent IDs, methods"],
    ["MaintenanceRequest", "maintenance_requests", "Work orders, descriptions, priority, assignee links"],
    ["Document", "documents", "Uploaded lease PDFs, property media, file URLs"],
    ["AuditLog", "audit_logs", "Security audit trail tracking user actions and IP addresses"]
  ]
);

addSubtitle("5. Role-Based Access Control (RBAC) Matrix");
addTable(
  ["Role", "Dashboard Access", "Key Permissions & Scope"],
  [
    ["ADMIN", "Full Platform", "System configuration, global audit logs, first-time admin setup"],
    ["LANDLORD", "Owner Dashboard", "Full control of owned properties, leases, financial reports, tenants"],
    ["PROPERTY_MANAGER", "Manager Portal", "Day-to-day operations: maintenance, inspections, tenant support"],
    ["TENANT", "Tenant Portal", "View active lease, pay invoices, submit work orders, view notices"],
    ["MAINTENANCE", "Worker Portal", "View assigned work orders, update ticket status, upload resolution proof"],
    ["USER", "Public / General", "Unassigned default role for newly registered user accounts"]
  ]
);

addSubtitle("6. Local Development & Environment Setup Guide");
addBullet("Local Repository Path", "C:\\xampp\\htdocs\\Bendo.ca");
addBullet("Active MySQL Connection", "mysql://root:NewStrongPass123!@127.0.0.1:3307/bendo_db");
addBullet("Prisma 7 Config File", "prisma.config.mjs (handles CLI migrations & schema pushing)");
addBullet("Environment File", ".env.local (stores APP_URL, DATABASE_URL, secrets)");

addHeading("Essential Development Commands:");
addBullet("npm run dev", "Launches Next.js development server with Turbopack on http://localhost:3000.");
addBullet("npx prisma db push", "Pushes Prisma schema changes directly to XAMPP MariaDB bendo_db.");
addBullet("npx prisma generate", "Generates updated Prisma Client TypeScript types.");
addBullet("npm run seed:demo", "Populates local database with demo properties, tenants, and admin accounts.");

addSubtitle("7. Critical Security & Engineering Rules");
addBullet("Data Encryption", "Sensitive fields (e.g. SSNs, payment credentials) require DATA_ENCRYPTION_KEY in .env.local.");
addBullet("Query Scoping", "All property, tenant, and financial queries MUST be strictly scoped by ownerId or tenantId to prevent cross-tenant data exposure.");
addBullet("Financial Transactions", "Use prisma.$transaction for operations involving invoices, payment receipts, or security deposit refunds.");

drawFooter();

// Write PDF file
const targetPdfPath = path.resolve(process.cwd(), "Bendo_ca_Complete_Architecture_Guide.pdf");
const pdfBuffer = doc.output("arraybuffer");
fs.writeFileSync(targetPdfPath, Buffer.from(pdfBuffer));

console.log("PDF successfully generated at:", targetPdfPath);
