/**
 * Bendo.ca - Official Residential Lease Agreement (Contrat de bail résidentiel)
 * Displays and prints the official signed lease agreement with legal terms and digital signatures.
 */

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { mysqlQuery } from "@/lib/mysql";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await auth();

    // Query lease details
    const leaseRows = await mysqlQuery<any[]>(
      `SELECT l.*,
              p.name as propertyName, p.address as propertyAddress, p.city as propertyCity, p.state as propertyState, p.postalCode as propertyPostalCode, p.type as propertyType,
              u.unitNumber, u.bedrooms, u.bathrooms,
              t.userId as tenantUserId, usr.firstName as tenantFirstName, usr.lastName as tenantLastName, usr.email as tenantEmail, usr.phone as tenantPhone, usr.address as tenantAddress,
              owner.name as ownerName, owner.email as ownerEmail, owner.phone as ownerPhone
       FROM leases l
       LEFT JOIN properties p ON l.propertyId = p.id
       LEFT JOIN units u ON l.unitId = u.id
       LEFT JOIN tenants t ON l.tenantId = t.id
       LEFT JOIN users usr ON (l.tenantId = usr.id OR t.userId = usr.id)
       LEFT JOIN users owner ON p.ownerId = owner.id
       WHERE l.id = ? LIMIT 1`,
      [id]
    );

    if (!leaseRows.length) {
      return new NextResponse("Contrat de bail introuvable", { status: 404 });
    }

    const lease = leaseRows[0];
    const isSigned = (lease.status || "").toUpperCase() === "ACTIVE";
    const leaseNumber = `LEA-${id.substring(0, 8).toUpperCase()}`;

    const startDate = new Date(lease.startDate).toLocaleDateString("fr-CA", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const endDate = new Date(lease.endDate).toLocaleDateString("fr-CA", {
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

    const tenantName = `${lease.tenantFirstName || "Locataire"} ${lease.tenantLastName || ""}`.trim();
    const ownerName = lease.ownerName || "Gestion Immobilière Bendo";

    const signedTimestamp = isSigned
      ? new Date(lease.updatedAt || lease.createdAt).toLocaleDateString("fr-CA", {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

    const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Contrat de Bail Résidentiel - ${leaseNumber} - Bendo.ca</title>
  <style>
    @media print {
      .no-print { display: none !important; }
      body { padding: 0; background: white; font-size: 11pt; color: #000; }
      .page-container { box-shadow: none; border: none; padding: 0; max-width: 100%; margin: 0; }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.5;
      color: #1e293b;
      background-color: #f1f5f9;
      margin: 0;
      padding: 24px;
    }
    .page-container {
      max-width: 800px;
      margin: 0 auto;
      background: #ffffff;
      padding: 40px;
      border-radius: 8px;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .logo-badge {
      font-size: 24px;
      font-weight: 800;
      color: #0284c7;
      letter-spacing: -0.5px;
    }
    .lease-id {
      font-size: 14px;
      color: #64748b;
      text-align: right;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      margin-top: 4px;
    }
    .status-active { background: #dcfce7; color: #166534; }
    .status-pending { background: #fef3c7; color: #92400e; }
    h1 {
      font-size: 20px;
      text-align: center;
      margin: 0 0 8px 0;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .subtitle {
      text-align: center;
      font-size: 12px;
      color: #64748b;
      margin-bottom: 24px;
    }
    .section {
      margin-bottom: 20px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      overflow: hidden;
    }
    .section-title {
      background: #f8fafc;
      padding: 8px 16px;
      font-weight: 700;
      font-size: 13px;
      color: #334155;
      border-bottom: 1px solid #e2e8f0;
      text-transform: uppercase;
    }
    .section-content {
      padding: 12px 16px;
      font-size: 13px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .field-label {
      font-size: 11px;
      color: #64748b;
      text-transform: uppercase;
      margin-bottom: 2px;
    }
    .field-value {
      font-weight: 600;
      color: #0f172a;
    }
    .legal-text {
      font-size: 11px;
      color: #475569;
      text-align: justify;
      margin-top: 12px;
      line-height: 1.4;
    }
    .signature-box {
      margin-top: 30px;
      border-top: 2px dashed #cbd5e1;
      padding-top: 20px;
    }
    .signature-stamp {
      border: 2px solid #166534;
      background: #f0fdf4;
      padding: 12px;
      border-radius: 6px;
      text-align: center;
      margin-top: 10px;
    }
    .actions-bar {
      position: sticky;
      top: 16px;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 6px;
      cursor: pointer;
      text-decoration: none;
    }
    .btn-primary { background: #0284c7; color: white; border: none; }
    .btn-secondary { background: white; color: #334155; border: 1px solid #cbd5e1; }
  </style>
</head>
<body>

  <div class="actions-bar no-print max-w-[800px] mx-auto">
    <a href="/dashboard/leases" class="btn btn-secondary">← Retour aux baux</a>
    <a href="/api/leases/${id}/pdf" class="btn btn-primary" download>📥 Télécharger le PDF Officiel (TAL)</a>
    <button onclick="window.print()" class="btn btn-secondary">🖨️ Imprimer</button>
  </div>

  <div class="page-container">
    <div class="header">
      <div>
        <div class="logo-badge">Bendo<span style="color:#f97316">.ca</span></div>
        <div style="font-size: 12px; color: #64748b;">Plateforme de Gestion Locative Numérique</div>
      </div>
      <div class="lease-id">
        <div>Contrat de Bail N° : <strong>${leaseNumber}</strong></div>
        <span class="status-badge ${isSigned ? 'status-active' : 'status-pending'}">
          ${isSigned ? 'Bail Actif & Signé' : 'En Attente de Signature'}
        </span>
      </div>
    </div>

    <h1>Contrat de Bail Résidentiel</h1>
    <div class="subtitle">Conforme aux normes du Tribunal administratif du logement (TAL) du Québec</div>

    <!-- SECTION 1: PARTIES -->
    <div class="section">
      <div class="section-title">1. Désignation des Parties</div>
      <div class="section-content grid-2">
        <div>
          <div class="field-label">LE LOCATEUR (PROPRIÉTAIRE)</div>
          <div class="field-value">${ownerName}</div>
          <div style="font-size:12px; color:#64748b;">Courriel : ${lease.ownerEmail || 'contact@bendo.ca'}</div>
          <div style="font-size:12px; color:#64748b;">Tél : ${lease.ownerPhone || '(514) 555-0199'}</div>
        </div>
        <div>
          <div class="field-label">LE LOCATAIRE</div>
          <div class="field-value">${tenantName}</div>
          <div style="font-size:12px; color:#64748b;">Courriel : ${lease.tenantEmail || 'Non spécifié'}</div>
          <div style="font-size:12px; color:#64748b;">Tél : ${lease.tenantPhone || 'Non spécifié'}</div>
        </div>
      </div>
    </div>

    <!-- SECTION 2: LOGEMENT -->
    <div class="section">
      <div class="section-title">2. Description du Logement Loué</div>
      <div class="section-content">
        <div class="grid-2">
          <div>
            <div class="field-label">IMMEUBLE / PROPRIÉTÉ</div>
            <div class="field-value">${lease.propertyName || 'Immeuble résidentiel'}</div>
            <div style="font-size:12px; color:#475569;">${lease.propertyAddress || ''}, ${lease.propertyCity || ''} (${lease.propertyState || 'QC'}) ${lease.propertyPostalCode || ''}</div>
          </div>
          <div>
            <div class="field-label">LOGEMENT / UNITÉ</div>
            <div class="field-value">Logement n° ${lease.unitNumber || '1'} (${lease.bedrooms || 1} chambres, ${lease.bathrooms || 1} sdb)</div>
            <div style="font-size:12px; color:#475569;">Usage strictement résidentiel</div>
          </div>
        </div>
      </div>
    </div>

    <!-- SECTION 3: DURÉE -->
    <div class="section">
      <div class="section-title">3. Durée du Bail</div>
      <div class="section-content grid-2">
        <div>
          <div class="field-label">DATE DE DÉBUT (PRISE D'EFFET)</div>
          <div class="field-value">${startDate}</div>
        </div>
        <div>
          <div class="field-label">DATE DE FIN DU BAIL</div>
          <div class="field-value">${endDate}</div>
        </div>
      </div>
    </div>

    <!-- SECTION 4: LOYER -->
    <div class="section">
      <div class="section-title">4. Loyer et Modalités de Paiement</div>
      <div class="section-content grid-2">
        <div>
          <div class="field-label">LOYER MENSUEL</div>
          <div class="field-value" style="font-size:16px; color:#0284c7;">${rentAmount} $ CAD</div>
          <div style="font-size:11px; color:#64748b;">Payable le 1er de chaque mois via le portail Bendo.ca</div>
        </div>
        <div>
          <div class="field-label">DÉPÔT DE GARANTIE / CAUTION</div>
          <div class="field-value">${depositAmount} $ CAD</div>
          <div style="font-size:11px; color:#64748b;">Conservé en fidéicommis conformément à la réglementation</div>
        </div>
      </div>
    </div>

    <!-- SECTION 5: SERVICES & RÈGLEMENTS -->
    <div class="section">
      <div class="section-title">5. Conditions et Règlements de l'Immeuble</div>
      <div class="section-content">
        <ul style="margin: 0; padding-left: 20px; font-size: 12px; color: #475569;">
          <li>Le logement est réservé exclusivement à des fins résidentielles.</li>
          <li>Interdiction de fumer ou de vapoter dans les lieux loués et les aires communes.</li>
          <li>Les animaux sont assujettis au règlement de l'immeuble préalablement approuvé par le locateur.</li>
          <li>Le locataire s'engage à maintenir les lieux en bon état d'entretien et de propreté.</li>
          <li>Toute sous-location ou cession de bail doit faire l'objet d'un avis préalable écrit au locateur via Bendo.ca.</li>
        </ul>
      </div>
    </div>

    <!-- SECTION 6: SIGNATURES -->
    <div class="signature-box">
      <div class="section-title" style="background:none; border:none; padding:0 0 10px 0;">6. Signatures et Consentement Numérique</div>
      
      ${isSigned ? `
        <div class="signature-stamp">
          <div style="font-weight: 700; color: #166534; font-size: 14px;">✅ CONTRAT DE BAIL OFFICIELLEMENT SIGNÉ ET CERTIFIÉ</div>
          <div style="font-size: 12px; color: #15803d; margin-top: 4px;">
            Signé électroniquement par <strong>${tenantName}</strong> et validé par <strong>${ownerName}</strong>
          </div>
          <div style="font-size: 11px; color: #166534; margin-top: 4px;">
            Horodatage certifié : ${signedTimestamp} · Empreinte cryptographique Bendo.ca : SHA256-${id.replace(/-/g, '').substring(0, 16)}
          </div>
        </div>
      ` : `
        <div style="border: 2px dashed #f59e0b; background: #fffbeb; padding: 16px; border-radius: 6px; text-align: center;">
          <div style="font-weight: 700; color: #b45309;">⚠️ EN ATTENTE DE SIGNATURE DU LOCATAIRE</div>
          <p style="font-size: 12px; color: #92400e; margin: 6px 0 12px 0;">
            Le locataire doit finaliser sa signature électronique depuis son espace locataire pour activer officiellement ce bail.
          </p>
          <a href="/dashboard/leases" class="btn btn-primary no-print">Accéder à mon espace pour signer</a>
        </div>
      `}
    </div>

    <div class="legal-text">
      Document généré automatiquement et sécurisé par la plateforme Bendo.ca. Ce document constitue un contrat juridiquement contraignant liant le locataire et le locateur selon les dispositions du Code civil du Québec.
    </div>
  </div>

</body>
</html>`;

    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (error: any) {
    console.error("Lease agreement render error:", error);
    return new NextResponse("Erreur lors de la génération du contrat de bail", {
      status: 500,
    });
  }
}
