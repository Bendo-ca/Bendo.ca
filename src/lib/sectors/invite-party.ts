import "server-only";

import mongoose from "mongoose";
import { getAuthUserByEmail } from "@/lib/auth-sql";
import { emailService } from "@/lib/email-service";
import { createPartyLinkToken, createTenantInvitation } from "@/lib/invitation-utils";
import { splitPersonName } from "@/lib/portal/model";
import { EMAIL_PATTERN } from "@/lib/validation-email";
import { User } from "@/models";
import SectorAgreement from "@/models/SectorAgreement";
import SectorParty from "@/models/SectorParty";
import type { ActionDef } from "./actions";

type Doc = Record<string, unknown>;

/**
 * « Inviter au portail » : donne à un occupant (locataire, résident, étudiant, client…) un accès à son espace pour voir son
 * entente et ses frais. Le compte n'est jamais créé ni relié sans que la personne agisse :
 *  - pas de compte pour ce courriel : une invitation (24 h) lui est envoyée ; elle choisit son mot de passe, et son nouveau
 *    compte est relié à la fiche ;
 *  - un compte de locataire existe déjà : une demande de rattachement (7 jours) lui est envoyée ; elle doit se connecter avec
 *    ce compte et confirmer. Un compte du personnel (propriétaire, administrateur) ne peut pas être relié.
 * Le rôle exigé est celui de la zone « occupation » en écriture ; un employé limité à certains immeubles n'invite que les
 * occupants qui ont une entente dans ces immeubles.
 */
export const invitePartyAction: ActionDef = {
  async run(ctx, _profile, body) {
    const rawId = typeof body.partyId === "string" ? body.partyId : "";
    if (!mongoose.isValidObjectId(rawId)) return { error: "invalid_party", status: 400 };
    const org = { organizationId: new mongoose.Types.ObjectId(ctx.organizationId), sector: ctx.sector };
    const party = (await SectorParty.findOne({ _id: rawId, ...org }).lean()) as Doc | null;
    if (!party) return { error: "party_not_found", status: 404 };
    if (ctx.propertyScope) {
      const scope = ctx.propertyScope.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
      const inScope = await SectorAgreement.exists({ ...org, partyId: party._id as mongoose.Types.ObjectId, propertyId: { $in: scope } });
      if (!inScope) return { error: "party_not_found", status: 404 };
    }
    if (party.status === "archived") return { error: "party_archived", status: 409 };
    if (party.userId) return { error: "already_linked", status: 409 };

    const email = typeof party.email === "string" ? party.email.trim().toLowerCase() : "";
    if (!email) return { error: "email_required", status: 400 };
    if (!EMAIL_PATTERN.test(email)) return { error: "invalid_email", status: 400 };

    const ref = { organizationId: ctx.organizationId, partyId: String(party._id), sector: ctx.sector };
    const name = String(party.name ?? "").trim() || email;
    const inviterName = `${ctx.user.firstName ?? ""} ${ctx.user.lastName ?? ""}`.trim() || ctx.organizationName;

    const [authUser, profile] = await Promise.all([getAuthUserByEmail(email), User.findOne({ email }).select("role isActive").lean()]);
    if (authUser || profile) {
      const role = String(authUser?.role ?? profile?.role ?? "");
      if (role !== "tenant") return { error: "email_belongs_to_staff", status: 409 };
      if (authUser?.isActive === false || profile?.isActive === false) return { error: "account_inactive", status: 409 };
      const created = await createPartyLinkToken(email, ctx.user.id, ref);
      if (!created.success || !created.token) return { error: "invitation_failed", status: 500 };
      const emailSent = await emailService.sendPortalLinkRequest(email, name, created.token, inviterName, ctx.organizationName).catch(() => false);
      return { status: 201, data: { mode: "link_request", emailSent } };
    }

    const { firstName, lastName } = splitPersonName(name);
    const phone = typeof party.phone === "string" && party.phone.trim() ? party.phone.trim() : undefined;
    const created = await createTenantInvitation(email, { firstName, lastName, phone }, ctx.user.id, ref);
    if (!created.success || !created.token) return { error: "invitation_failed", status: 500 };
    const emailSent = await emailService.sendTenantInvitation(email, name, created.token, inviterName).catch(() => false);
    return { status: 201, data: { mode: "new_account", emailSent } };
  },
};
