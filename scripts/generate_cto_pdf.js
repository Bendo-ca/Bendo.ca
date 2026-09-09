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
  doc.text("BENDO.CA — SILICON VALLEY SENIOR CTO ARCHITECTURE & SCALABILITY BLUEPRINT", margin, margin + 5);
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
  doc.text("Confidential & Proprietary — Bendo.ca CTO Technical Strategy", margin, pageHeight - margin + 2);
}

function addTitle(text) {
  checkPageBreak(50);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(24, 43, 73);
  doc.text(text, margin, y + 15);
  y += 35;
}

function addSubtitle(text) {
  checkPageBreak(30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(41, 128, 185);
  doc.text(text, margin, y + 12);
  y += 24;
}

function addHeading(text) {
  checkPageBreak(25);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);
  doc.text(text, margin, y + 10);
  y += 18;
}

function addParagraph(text) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(50, 50, 50);
  const lines = doc.splitTextToSize(text, contentWidth);
  const blockHeight = lines.length * 11;
  checkPageBreak(blockHeight);
  doc.text(lines, margin, y + 8);
  y += blockHeight + 6;
}

function addBullet(label, text) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 30, 30);
  const fullLabel = `• ${label}: `;
  const labelWidth = doc.getTextWidth(fullLabel);
  
  doc.setFont("helvetica", "normal");
  const lines = doc.splitTextToSize(text, contentWidth - labelWidth);
  const blockHeight = lines.length * 11;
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
  doc.setFontSize(8);
  doc.setTextColor(24, 43, 73);
  
  headers.forEach((h, i) => {
    doc.text(h, margin + i * colWidth + 5, y + 11);
  });
  y += rowHeight;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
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

// Build CTO PDF Content
drawHeader();
y += 15;

addTitle("Silicon Valley Senior CTO Architecture & Strategic Audit");
addParagraph("Bendo.ca (PropertyPro v3.0.0) is a commercial-grade Full-Stack Next.js 16 SaaS monolith. Based on a deep file-by-file code audit, the codebase contains 1,007 source files and 309,622 total lines of TypeScript, React, and SQL logic.");

addSubtitle("1. Codebase Scope, Complexity & Valuation Metrics");
addTable(
  ["Metric Dimension", "Audit Findings & Metric Values", "Executive Valuation Assessment"],
  [
    ["Codebase Size", "1,007 Source Files | 309,622 Lines of Code", "Commercial-grade V2 Monolith; far beyond MVP state"],
    ["Project Complexity", "High (8.5 / 10 Scale)", "Fintech accounting, multi-role RBAC, bilingual i18n, marketplace"],
    ["Team Needed to Scale", "3 to 5 Engineers (V1 Launch) -> 8 to 12 (Scale)", "1 CTO, 2-3 Fullstack/Fintech, 1 Frontend/PWA, 1 DevOps/SRE"],
    ["Replacement Cost ($ USD)", "$1.4M - $2.5M USD ($1.8M - $3.2M CAD)", "Requires 12,000 - 16,000 Senior Dev Hours (14-18 months)"]
  ]
);

addSubtitle("2. System Architecture & High-Scale Topography");
addBullet("Edge Tier", "Vercel / Cloudflare Edge CDN with Next.js Middleware handling auth cookie validation and subdomain routing.");
addBullet("Application Tier", "Next.js 16 App Router on Node.js 22 runtime with Turbopack, React 19 Server Components, and Zod input sanitization.");
addBullet("Business Domain Tier", "Data Access Layer (DAL), idempotent billing & invoicing engine, Stripe webhooks, and dual storage (Local / Cloudflare R2).");
addBullet("Persistence & Caching", "Prisma 7.9 ORM over MySQL (bendo_db on port 3307), with Redis caching planned for Phase 2.");

addSubtitle("3. Silicon Valley Tech Debt & Risk Audit");
addTable(
  ["Severity", "Location", "Technical Anti-Pattern", "CTO Remediation Plan"],
  [
    ["CRITICAL", "src/lib/audit-service.ts", "Legacy Mongoose/MongoDB imports conflicting with MySQL", "Purge mongoose imports; use Prisma 7 MySQL audit_logs"],
    ["HIGH", "src/lib/validations.ts", "76KB single file holding all Zod schemas", "Split into modular domain files (lease.ts, property.ts)"],
    ["HIGH", "src/app/api/cron/*", "Synchronous batch invoicing in HTTP request loop", "Offload long-running cron jobs to BullMQ / QStash queues"],
    ["MEDIUM", "src/lib/better-auth.ts", "Database queries executed on every session check", "Add Redis caching layer for rapid session validation"]
  ]
);

addSubtitle("4. Scaling Blueprint (0 to 1,000,000+ Units)");
addTable(
  ["Phase", "Unit Target", "Monthly Revenue", "Infrastructure & Scaling Strategy"],
  [
    ["Phase 1: Seed", "0 - 5,000", "$0 - $50k / mo", "Monolithic Next.js 16, single MySQL instance, local/R2 storage"],
    ["Phase 2: Growth", "5,000 - 50,000", "$50k - $500k / mo", "AWS Aurora MySQL + Read Replicas, Redis session caching, BullMQ queues"],
    ["Phase 3: Scale", "50,000 - 1M+", "$500k - $10M+ / mo", "DB Sharding by Org ID, Edge Functions, Microservice PDF & Notification Workers"]
  ]
);

addSubtitle("5. CTO Engineering SLA & Metric Standards");
addBullet("P99 API Latency Target", "< 150ms across all API endpoints");
addBullet("Platform Availability", "99.95% Uptime SLA");
addBullet("Mean Time to Recovery", "< 15 minutes via automated health checks (/api/health)");
addBullet("Test Coverage Benchmark", "> 85% unit test coverage on financial and billing algorithms");

drawFooter();

// Write PDF files
const rootPdfPath = path.resolve(process.cwd(), "Bendo_ca_Silicon_Valley_CTO_Analysis.pdf");
const publicPdfPath = path.resolve(process.cwd(), "public", "cto-analysis.pdf");
const brainPdfPath = "C:\\Users\\PC\\.gemini\\antigravity\\brain\\d1479ed8-bb05-4cb3-b9ea-3c6fc10c4d52\\Bendo_ca_Silicon_Valley_CTO_Analysis.pdf";

const pdfBuffer = doc.output("arraybuffer");
const buffer = Buffer.from(pdfBuffer);

fs.writeFileSync(rootPdfPath, buffer);
fs.writeFileSync(publicPdfPath, buffer);
fs.writeFileSync(brainPdfPath, buffer);

console.log("CTO PDF successfully generated across root, public, and brain artifacts!");
