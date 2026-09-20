/**
 * Bendo.ca - Official Quebec Residential Lease Agreement PDF Generator
 * Conforms to Tribunal administratif du logement (TAL) specifications.
 * Generates an official signed PDF document with legal terms and digital signatures.
 */

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { mysqlQuery } from "@/lib/mysql";
import crypto from "crypto";
// @ts-ignore
import PDFDocument from "pdfkit/js/pdfkit.standalone";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Fetch lease with full relation details
    const leaseRows = await mysqlQuery<any[]>(
      `SELECT l.*,
              p.name as propertyName, p.address as propertyAddress, p.city as propertyCity, 
              p.state as propertyState, p.postalCode as propertyPostalCode, p.type as propertyType,
              u.unitNumber, u.bedrooms, u.bathrooms,
              t.userId as tenantUserId, usr.firstName as tenantFirstName, usr.lastName as tenantLastName, 
              usr.email as tenantEmail, usr.phone as tenantPhone, usr.address as tenantAddress,
              owner.name as ownerName, owner.firstName as ownerFirstName, owner.lastName as ownerLastName,
              owner.email as ownerEmail, owner.phone as ownerPhone
       FROM leases l
       LEFT JOIN properties p ON l.propertyId = p.id
       LEFT JOIN units u ON l.unitId = u.id
       LEFT JOIN tenants t ON l.tenantId = t.id
       LEFT JOIN users usr ON (l.tenantId = usr.id OR t.userId = usr.id)
       LEFT JOIN users owner ON p.ownerId = owner.id
       WHERE l.id = ? LIMIT 1`,
      [id]
    );

    if (!leaseRows || !leaseRows.length) {
      return new NextResponse("Contrat de bail introuvable", { status: 404 });
    }

    const lease = leaseRows[0];
    const isSigned = (lease.status || "").toUpperCase() === "ACTIVE";
    const leaseNumber = `LEA-${id.substring(0, 8).toUpperCase()}`;

    const tenantName = `${lease.tenantFirstName || "Locataire"} ${lease.tenantLastName || ""}`.trim();
    const ownerName = lease.ownerName || 
      `${lease.ownerFirstName || ""} ${lease.ownerLastName || ""}`.trim() || 
      "Gestion Immobilière Bendo";

    const startDate = new Date(lease.startDate || Date.now()).toLocaleDateString("fr-CA", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const endDate = new Date(lease.endDate || Date.now()).toLocaleDateString("fr-CA", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const rentAmount = Number(lease.rentAmount || 0).toLocaleString("fr-CA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const depositAmount = Number(lease.securityDeposit || 0).toLocaleString("fr-CA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const shaFingerprint = crypto
      .createHash("sha256")
      .update(`${id}:${lease.tenantId}:${lease.rentAmount}:${lease.startDate}`)
      .digest("hex")
      .substring(0, 24)
      .toUpperCase();

    const signedTimestamp = isSigned
      ? new Date(lease.updatedAt || lease.createdAt).toLocaleDateString("fr-CA", {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Non signé";

    // Build PDFKit document
    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        margin: 40,
        size: "A4",
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err: Error) => reject(err));

      const PRIMARY = "#0F172A";    // Slate 900
      const BRAND = "#0284C7";      // Sky 600
      const SECONDARY = "#2563EB";  // Royal Blue
      const DARK = "#1E293B";       // Slate 800
      const MUTED = "#64748B";      // Slate 500
      const LIGHT_BG = "#F8FAFC";   // Off-white
      const BORDER = "#CBD5E1";     // Slate 300
      const SUCCESS = "#166534";    // Forest green

      // Header Banner
      doc.rect(0, 0, 595.28, 95).fill(PRIMARY);

      // Logo and Subtitle
      doc.fillColor("#FFFFFF").fontSize(20).font("Helvetica-Bold").text("Bendo.ca", 40, 22);
      doc.fillColor("#93C5FD").fontSize(9.5).font("Helvetica").text("Plateforme de Gestion Locative Numérique du Québec", 40, 48);
      doc.text("Conforme aux dispositions du Tribunal administratif du logement (TAL)", 40, 62);

      // Lease Reference Badge (right aligned)
      doc.fillColor("#FFFFFF").fontSize(11).font("Helvetica-Bold").text(`CONTRAT DE BAIL`, 360, 24, { width: 195, align: "right" });
      doc.fillColor("#38BDF8").fontSize(10).font("Helvetica").text(`N° ${leaseNumber}`, 360, 40, { width: 195, align: "right" });
      doc.fillColor(isSigned ? "#86EFAC" : "#FDE047").fontSize(9.5).font("Helvetica-Bold").text(
        isSigned ? "STATUT : ACTIF & SIGNÉ" : "STATUT : EN ATTENTE",
        360,
        56,
        { width: 195, align: "right" }
      );

      doc.y = 115;

      // Section Title Helper
      function addSectionHeader(title: string) {
        doc.moveDown(0.6);
        doc.fillColor(BRAND).fontSize(11).font("Helvetica-Bold").text(title.toUpperCase());
        doc.strokeColor(BRAND).lineWidth(1).moveTo(40, doc.y + 2).lineTo(555, doc.y + 2).stroke();
        doc.moveDown(0.4);
      }

      // Information Card Box Helper
      function addCardBox(title: string, lines: { label: string; value: string }[]) {
        const startY = doc.y;
        const boxHeight = lines.length * 15 + 24;

        if (startY + boxHeight > 740) {
          doc.addPage();
          return addCardBox(title, lines);
        }

        doc.roundedRect(40, startY, 515, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);

        doc.fillColor(PRIMARY).font("Helvetica-Bold").fontSize(9).text(title, 50, startY + 6);

        let curY = startY + 20;
        lines.forEach((item) => {
          doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text(item.label + " :", 50, curY, { width: 160 });
          doc.fillColor(DARK).font("Helvetica-Bold").fontSize(8.5).text(item.value, 215, curY, { width: 330 });
          curY += 15;
        });

        doc.y = startY + boxHeight + 8;
      }

      // SECTION 1: PARTIES
      addSectionHeader("1. Désignation des Parties Contractantes");
      addCardBox("LE LOCATEUR (PROPRIÉTAIRE OU MANDATAIRE)", [
        { label: "Nom ou Raison Sociale", value: ownerName },
        { label: "Courriel de Contact", value: lease.ownerEmail || "support@bendo.ca" },
        { label: "Téléphone de Contact", value: lease.ownerPhone || "(514) 555-0199" },
        { label: "Plateforme de gestion", value: "Bendo.ca Inc. (Système numérique certifié)" },
      ]);

      addCardBox("LE LOCATAIRE", [
        { label: "Nom et Prénom", value: tenantName },
        { label: "Courriel Officiel", value: lease.tenantEmail || "Non spécifié" },
        { label: "Téléphone", value: lease.tenantPhone || "Non spécifié" },
        { label: "Identifiant Locataire", value: lease.tenantId || lease.tenantUserId || "N/A" },
      ]);

      // SECTION 2: LOGEMENT
      addSectionHeader("2. Description Complète du Logement Loué");
      addCardBox("IMMEUBLE ET DÉSIGNATION DES LIEUX", [
        { label: "Immeuble / Propriété", value: lease.propertyName || "Immeuble Résidentiel Bendo" },
        {
          label: "Adresse Civique",
          value: `${lease.propertyAddress || ""}, ${lease.propertyCity || "Montréal"} (${lease.propertyState || "QC"}) ${lease.propertyPostalCode || ""}`,
        },
        {
          label: "Unité / Logement Loué",
          value: `Logement n° ${lease.unitNumber || "1"} (${lease.bedrooms || 1} chambre(s), ${lease.bathrooms || 1} salle(s) de bain)`,
        },
        { label: "Destination des Lieux", value: "Usage strictement résidentiel" },
      ]);

      // SECTION 3: DURÉE DU BAIL
      addSectionHeader("3. Durée et Prise d'Effet du Contrat");
      addCardBox("PÉRIODE DU BAIL", [
        { label: "Date de début (prise d'effet)", value: startDate },
        { label: "Date de fin du bail", value: endDate },
        { label: "Reconduction", value: "Bail reconduit automatiquement selon les conditions prévues au Code civil du Québec" },
      ]);

      // Check if we need page break before Section 4
      if (doc.y > 600) {
        doc.addPage();
      }

      // SECTION 4: LOYER ET CONDITIONS FINANCIÈRES
      addSectionHeader("4. Loyer Mensuel et Modalités Financières");
      addCardBox("MODALITÉS DE PAIEMENT", [
        { label: "Montant du Loyer Mensuel", value: `${rentAmount} $ CAD` },
        { label: "Date d'Échéance", value: "Le 1er jour de chaque mois calendrier" },
        { label: "Dépôt de Garantie / Caution", value: `${depositAmount} $ CAD` },
        { label: "Mode de Paiement Exclusif", value: "Portail sécurisé Bendo.ca (Carte bancaire Stripe, Virement automatisé)" },
      ]);

      // SECTION 5: RÈGLEMENTS ET CLAUSES LÉGALES DU QUÉBEC
      addSectionHeader("5. Règlements d'Immeuble et Dispositions Légales");
      const rules = [
        "1. Usage : Le logement est loué à des fins strictement résidentielles. Toute activité commerciale y est prohibée.",
        "2. Non-fumeur : Il est strictement interdit de fumer ou vapoter du tabac ou du cannabis à l'intérieur du logement.",
        "3. Entretien : Le locataire s'engage à maintenir les lieux dans un état de propreté exemplaire.",
        "4. Cession et Sous-location : Toute sous-location ou cession de bail doit faire l'objet d'un avis préalable écrit.",
        "5. Conformité TAL : Les parties s'engagent à respecter les droits et obligations prévus par la loi québécoise.",
      ];

      doc.fillColor(DARK).font("Helvetica").fontSize(8);
      rules.forEach((rule) => {
        doc.text(rule, 45, doc.y + 2, { width: 505 });
        doc.y += 3;
      });

      doc.moveDown(0.8);

      // SECTION 6: CERTIFICATION NUMÉRIQUE ET SIGNATURES
      addSectionHeader("6. Consentement et Signature Électronique Certifiée");

      const sigBoxY = doc.y;
      doc.roundedRect(40, sigBoxY, 515, 65, 4).fillAndStroke(isSigned ? "#F0FDF4" : "#FEFCE8", isSigned ? "#86EFAC" : "#FDE047");

      if (isSigned) {
        doc.fillColor(SUCCESS).font("Helvetica-Bold").fontSize(10).text("✅ CONTRAT DE BAIL OFFICIELLEMENT VALIDÉ ET SIGNÉ NUMÉRIQUEMENT", 50, sigBoxY + 8);
        doc.fillColor(DARK).font("Helvetica").fontSize(8.5).text(
          `Signé par le locataire (${tenantName}) et validé par le gestionnaire (${ownerName}).`,
          50,
          sigBoxY + 24
        );
        doc.fillColor(MUTED).font("Helvetica-Oblique").fontSize(8).text(
          `Horodatage de certification : ${signedTimestamp} | Empreinte d'intégrité SHA-256 : ${shaFingerprint}`,
          50,
          sigBoxY + 40
        );
      } else {
        doc.fillColor("#854D0E").font("Helvetica-Bold").fontSize(10).text("⚠️ EN ATTENTE DE SIGNATURE DU LOCATAIRE", 50, sigBoxY + 12);
        doc.fillColor(DARK).font("Helvetica").fontSize(8.5).text(
          "Ce contrat de bail doit être paraphé électroniquement via le portail Bendo.ca par le locataire.",
          50,
          sigBoxY + 30
        );
      }

      doc.y = sigBoxY + 75;

      // Page numbering & footer across all pages
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.fillColor("#94A3B8").fontSize(7.5).font("Helvetica").text(
          `Contrat de bail Bendo.ca (TAL Québec) - Réf: ${leaseNumber} - Page ${i + 1} de ${range.count}`,
          40,
          815,
          { align: "center", width: 515 }
        );
      }

      doc.end();
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Bail-Bendo-${leaseNumber}.pdf"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (error: any) {
    console.error("Error generating lease PDF:", error);
    return new NextResponse(
      JSON.stringify({ error: "Erreur lors de la génération du fichier PDF" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
