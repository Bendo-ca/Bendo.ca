import { emailService } from "@/lib/services/email.service";
import { mysqlExecute, mysqlQuery } from "@/lib/mysql";
import { ObjectId } from "mongodb";

export interface KycData {
  documentType: "driver_license" | "passport" | "national_id" | "residence_permit";
  documentNumber: string;
  issuingCountry?: string;
  expiryDate: string;
  idFrontUrl: string;
  idBackUrl?: string | null;
  selfieUrl: string;
  proofOfOwnershipUrl?: string | null;
  status: "PENDING_VERIFICATION" | "APPROVED" | "REJECTED";
  submittedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  rejectionReason?: string | null;
}

export const ADMIN_EMAIL = "sifmarchane02@gmail.com";
export const ADMIN_ID = "6a9d8a320b6cc7a100e28e7f";

/**
 * Sends an email and creates an in-app notification when a new user signs up and submits KYC.
 */
export async function notifyAdminKycSubmission(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  kyc: KycData;
}) {
  const docTypeNames: Record<string, string> = {
    driver_license: "Permis de conduire",
    passport: "Passeport",
    national_id: "Carte nationale d'identité",
    residence_permit: "Résident permanent",
  };
  const docName = docTypeNames[user.kyc.documentType] || user.kyc.documentType;

  // 1. Create in-app notification for Admin in MySQL
  try {
    const notifId = new ObjectId().toString();
    await mysqlExecute(
      `INSERT INTO notifications (id, userId, title, message, type, isRead, dataJson, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 0, ?, NOW(3), NOW(3))`,
      [
        notifId,
        ADMIN_ID,
        "Nouvelle demande de vérification KYC",
        `L'utilisateur ${user.name} (${user.email}, ${user.role}) a soumis ses documents KYC (${docName}) pour validation.`,
        "WARNING",
        JSON.stringify({
          userId: user.id,
          userEmail: user.email,
          role: user.role,
          documentType: user.kyc.documentType,
          type: "KYC_SUBMISSION",
        }),
      ]
    );
    console.log(`[KYC] In-app notification created for admin for user ${user.email}`);
  } catch (err: any) {
    console.error("[KYC] Failed to create in-app notification for admin:", err.message);
  }

  // 2. Send email to Admin
  const adminDossierUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/dashboard/admin/users/${user.id}`;
  const emailHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h1 style="color: #1a56ff; margin: 0; font-size: 26px; font-weight: 800;">Bendo.ca</h1>
        <p style="color: #666; font-size: 14px; margin-top: 4px;">Plateforme de Gestion Immobilière</p>
      </div>

      <div style="background-color: #f8fafc; border-radius: 8px; padding: 20px; margin-bottom: 24px; border-left: 4px solid #1a56ff;">
        <h2 style="color: #0f172a; font-size: 18px; margin-top: 0; margin-bottom: 12px;">Nouvelle demande de vérification KYC</h2>
        <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0;">
          Un nouvel utilisateur vient de s'inscrire et a soumis ses pièces justificatives pour validation.
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;">
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b; width: 40%;"><strong>Nom complet :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;">${user.name}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Courriel :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;">${user.email}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Rôle demandé :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;"><strong>${user.role}</strong></td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Type de document :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;">${docName}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Numéro :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;">${user.kyc.documentNumber}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Date d'expiration :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #0f172a;">${user.kyc.expiryDate}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #64748b;"><strong>Selfie biométrique :</strong></td>
          <td style="padding: 10px; border-bottom: 1px solid #f1f5f9; color: #16a34a;">Fourni (prêt pour comparaison faciale)</td>
        </tr>
      </table>

      <div style="text-align: center; margin: 30px 0;">
        <a href="${adminDossierUrl}" style="background-color: #1a56ff; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 15px; display: inline-block;">
          Inspecter le Dossier KYC & Valider
        </a>
      </div>

      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
        Cet e-mail automatique est destiné à l'administrateur de Bendo.ca.
      </p>
    </div>
  `;

  try {
    const emailResult = await emailService.sendEmail({
      to: ADMIN_EMAIL,
      subject: `[Bendo.ca] Nouvelle demande de vérification KYC - ${user.name} (${user.role})`,
      html: emailHtml,
      text: `Nouvelle demande de vérification KYC pour ${user.name} (${user.email}, ${user.role}). Inspectez le dossier sur : ${adminDossierUrl}`,
    });
    console.log(`[KYC] Admin notification email sent to ${ADMIN_EMAIL}:`, emailResult);
  } catch (err: any) {
    console.error(`[KYC] Failed to send email to ${ADMIN_EMAIL}:`, err.message);
  }
}

/**
 * Sends an email and notification to the user when their KYC status is approved or rejected by admin.
 */
export async function notifyUserKycDecision(user: {
  id: string;
  name: string;
  email: string;
  approved: boolean;
  reason?: string;
}) {
  const loginUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/auth/signin`;

  // 1. Create in-app notification in MySQL
  try {
    const notifId = new ObjectId().toString();
    await mysqlExecute(
      `INSERT INTO notifications (id, userId, title, message, type, isRead, dataJson, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 0, ?, NOW(3), NOW(3))`,
      [
        notifId,
        user.id,
        user.approved
          ? "Votre compte Bendo.ca a été validé !"
          : "Vérification d'identité non validée",
        user.approved
          ? "Félicitations, vos documents ont été approuvés par l'administrateur. Votre compte est désormais actif."
          : `Votre demande n'a pas pu être validée. Motif : ${user.reason || "Documents non conformes"}.`,
        user.approved ? "SUCCESS" : "ERROR",
        JSON.stringify({
          approved: user.approved,
          reason: user.reason || null,
          type: "KYC_DECISION",
        }),
      ]
    );
  } catch (err: any) {
    console.error("[KYC] Failed to create user in-app notification:", err.message);
  }

  // 2. Send email to user
  const emailHtml = user.approved
    ? `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 12px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #1a56ff; margin: 0; font-size: 26px; font-weight: 800;">Bendo.ca</h1>
        </div>

        <div style="background-color: #ecfdf5; border-radius: 8px; padding: 20px; margin-bottom: 24px; border-left: 4px solid #10b981;">
          <h2 style="color: #065f46; font-size: 18px; margin-top: 0; margin-bottom: 12px;">Félicitations ${user.name} !</h2>
          <p style="color: #047857; font-size: 14px; line-height: 1.6; margin: 0;">
            Votre vérification d'identité (KYC) a été examinée et <strong>approuvée</strong> par l'administrateur.
          </p>
        </div>

        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Votre compte est désormais entièrement actif. Vous pouvez maintenant vous connecter pour accéder à votre espace, gérer vos propriétés ou soumettre vos demandes de location.
        </p>

        <div style="text-align: center; margin: 30px 0;">
          <a href="${loginUrl}" style="background-color: #10b981; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 15px; display: inline-block;">
            Se connecter à Bendo.ca
          </a>
        </div>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
          L'équipe Bendo.ca vous souhaite la bienvenue !
        </p>
      </div>
    `
    : `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 12px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #1a56ff; margin: 0; font-size: 26px; font-weight: 800;">Bendo.ca</h1>
        </div>

        <div style="background-color: #fef2f2; border-radius: 8px; padding: 20px; margin-bottom: 24px; border-left: 4px solid #ef4444;">
          <h2 style="color: #991b1b; font-size: 18px; margin-top: 0; margin-bottom: 12px;">Information sur votre vérification KYC</h2>
          <p style="color: #b91c1c; font-size: 14px; line-height: 1.6; margin: 0;">
            Bonjour ${user.name}, votre dossier de vérification d'identité n'a pas pu être validé par notre équipe.
          </p>
        </div>

        <div style="background: #f8fafc; border-radius: 8px; padding: 16px; margin-bottom: 24px; font-size: 14px;">
          <p style="margin: 0; color: #64748b;"><strong>Motif indiqué :</strong></p>
          <p style="margin: 8px 0 0; color: #0f172a;">${user.reason || "Documents flous, illisibles ou expirés."}</p>
        </div>

        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          Vous pouvez nous contacter ou soumettre à nouveau vos pièces d'identité conformes afin que notre équipe puisse réexaminer votre dossier.
        </p>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
          Support Bendo.ca — support@bendo.ca
        </p>
      </div>
    `;

  try {
    await emailService.sendEmail({
      to: user.email,
      subject: user.approved
        ? `[Bendo.ca] Votre compte a été validé avec succès !`
        : `[Bendo.ca] Information concernant votre vérification d'identité`,
      html: emailHtml,
      text: user.approved
        ? `Félicitations ${user.name} ! Votre compte Bendo.ca a été validé. Connectez-vous sur ${loginUrl}`
        : `Bonjour ${user.name}, votre vérification KYC n'a pas été validée. Motif : ${user.reason}`,
    });
    console.log(`[KYC] Decision email sent to ${user.email}`);
  } catch (err: any) {
    console.error(`[KYC] Failed to send decision email to ${user.email}:`, err.message);
  }
}
