/**
 * Bendo - Approval workflow notifications
 *
 * The journey an owner goes through before anything is public:
 *
 *   1. the owner registers            -> administrators are told, owner gets an
 *                                        acknowledgement; sign-in is refused
 *                                        until an administrator approves;
 *   2. the owner submits a property   -> administrators get every detail;
 *                                        it is not public until approved;
 *   3. a tenant applies               -> the owner decides first, then an
 *                                        administrator takes the final decision.
 *
 * Every step raises an in-app notification (which also drives the realtime bell
 * and push) AND an email. Delivery failures are logged, never thrown: an SMTP
 * outage must not undo the decision that was just recorded.
 */

import { User } from "@/models";
import { UserRole } from "@/types";
import { emailService } from "@/lib/email-service";
import {
  NotificationPriority,
  NotificationType,
  notificationService,
} from "@/lib/notification-service";

const APP_URL = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export type Decision = "approved" | "rejected";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const fullName = (person: { firstName?: string; lastName?: string } | null | undefined) =>
  `${person?.firstName ?? ""} ${person?.lastName ?? ""}`.trim();

/** A boxed list of label/value pairs, in the style of the other alert emails. */
function detailsBox(rows: Array<[string, string | undefined | null]>): string {
  const lines = rows
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(
      ([label, value]) =>
        `<p style="margin: 5px 0;"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`,
    )
    .join("");
  return `<div style="background-color: #f9fafb; border-radius: 6px; padding: 20px; margin: 20px 0;">${lines}</div>`;
}

interface Recipient {
  _id: unknown;
  firstName?: string;
  lastName?: string;
  email?: string;
}

interface Message {
  type: NotificationType;
  priority?: NotificationPriority;
  title: string;
  /** One line for the in-app notification. */
  summary: string;
  /** HTML paragraphs placed above the details box in the email. */
  intro: string;
  details?: Array<[string, string | undefined | null]>;
  actionPath: string;
  actionLabel: string;
  data?: Record<string, unknown>;
}

async function deliver(recipient: Recipient, message: Message): Promise<void> {
  const userId = String(recipient._id);

  try {
    await notificationService.sendNotification({
      type: message.type,
      priority: message.priority ?? NotificationPriority.HIGH,
      userId,
      title: message.title,
      message: message.summary,
      // The email below carries the detail; the generic notification email
      // would only repeat a worse version of it.
      preferences: { email: false, inApp: true },
      data: { actionUrl: message.actionPath, ...message.data },
    });
  } catch (error) {
    console.error("Failed to raise approval notification:", error);
  }

  if (!recipient.email) return;
  try {
    await emailService.sendNotification(
      recipient.email,
      escapeHtml(fullName(recipient) || "there"),
      message.title,
      `${message.intro}${detailsBox(message.details ?? [])}`,
      { text: message.actionLabel, url: `${APP_URL()}${message.actionPath}` },
    );
  } catch (error) {
    console.error("Failed to email approval notification:", error);
  }
}

export async function findActiveAdmins(): Promise<Recipient[]> {
  return User.find({
    role: UserRole.ADMIN,
    isActive: true,
    deletedAt: null,
  })
    .select("_id firstName lastName email")
    .lean<Recipient[]>();
}

async function toAdmins(message: Message): Promise<void> {
  const admins = await findActiveAdmins();
  await Promise.all(admins.map((admin) => deliver(admin, message)));
}

// ---------------------------------------------------------------------------
// 1. Owner account
// ---------------------------------------------------------------------------

export async function notifyOwnerRegistered(owner: {
  _id: unknown;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}): Promise<void> {
  const name = fullName(owner);
  const ownerId = String(owner._id);

  await Promise.all([
    toAdmins({
      type: NotificationType.ACCOUNT_APPROVAL,
      title: `New owner account to approve — ${name}`,
      summary: `${name} (${owner.email}) created an owner account and is waiting for your approval`,
      intro: `<p><strong>${escapeHtml(name)}</strong> created an owner account. They cannot sign in until an administrator approves it.</p>`,
      details: [
        ["Name", name],
        ["Email", owner.email],
        ["Phone", owner.phone],
      ],
      actionPath: "/dashboard/admin/approvals",
      actionLabel: "Review the account",
      data: { userId: ownerId },
    }),
    deliverToApplicantLike(owner, {
      subject: "We received your owner account request",
      intro: `<p>Thank you for signing up. An administrator will review your account shortly and you will receive an email as soon as a decision is made. You will be able to sign in and list your properties once it is approved.</p>`,
    }),
  ]);
}

/** Plain acknowledgement email to someone who is not (yet) able to sign in. */
async function deliverToApplicantLike(
  person: { firstName?: string; lastName?: string; email?: string },
  mail: { subject: string; intro: string; action?: { text: string; url: string } },
): Promise<void> {
  if (!person.email) return;
  try {
    await emailService.sendNotification(
      person.email,
      escapeHtml(fullName(person) || "there"),
      mail.subject,
      mail.intro,
      mail.action,
    );
  } catch (error) {
    console.error("Failed to email acknowledgement:", error);
  }
}

export async function notifyOwnerAccountDecision(
  owner: Recipient,
  decision: Decision,
  notes?: string,
): Promise<void> {
  const approved = decision === "approved";
  await deliver(owner, {
    type: NotificationType.ACCOUNT_APPROVAL,
    title: approved ? "Your owner account was approved" : "Your owner account request was not approved",
    summary: approved
      ? "You can now sign in and list your properties"
      : "An administrator did not approve your account request",
    intro: approved
      ? `<p>Good news — an administrator approved your account. You can now sign in and add your first property. It will be published on the site once an administrator approves it too.</p>`
      : `<p>An administrator reviewed your account request and could not approve it.</p>${
          notes ? `<p><strong>Note:</strong> ${escapeHtml(notes)}</p>` : ""
        }`,
    actionPath: approved ? "/dashboard" : "/",
    actionLabel: approved ? "Sign in" : "Visit the site",
    data: { decision },
  });
}

// ---------------------------------------------------------------------------
// 2. Property listing
// ---------------------------------------------------------------------------

export interface PropertyForReview {
  _id: unknown;
  name: string;
  type?: string;
  description?: string;
  address?: { street?: string; city?: string; state?: string; zipCode?: string };
  units?: Array<{ rentAmount?: number; bedrooms?: number; bathrooms?: number; squareFootage?: number; images?: string[] }>;
  images?: string[];
  amenities?: Array<{ name?: string } | string>;
}

const money = (value: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(value);

export function describeProperty(property: PropertyForReview): Array<[string, string | undefined]> {
  const units = property.units ?? [];
  const rents = units.map((u) => u.rentAmount).filter((v): v is number => typeof v === "number");
  const photos =
    (property.images?.length ?? 0) +
    units.reduce((sum, unit) => sum + (unit.images?.length ?? 0), 0);
  const address = property.address;
  const amenityNames = (property.amenities ?? [])
    .map((a) => (typeof a === "string" ? a : a?.name))
    .filter(Boolean)
    .join(", ");

  return [
    ["Property", property.name],
    ["Type", property.type],
    [
      "Address",
      [address?.street, address?.city, address?.state, address?.zipCode].filter(Boolean).join(", "),
    ],
    ["Units", String(units.length)],
    [
      "Monthly rent",
      rents.length
        ? Math.min(...rents) === Math.max(...rents)
          ? money(rents[0])
          : `${money(Math.min(...rents))} – ${money(Math.max(...rents))}`
        : undefined,
    ],
    [
      "Bedrooms / bathrooms",
      units.length ? `${units[0].bedrooms ?? "?"} / ${units[0].bathrooms ?? "?"}` : undefined,
    ],
    ["Photos", String(photos)],
    ["Amenities", amenityNames || undefined],
    ["Description", property.description?.slice(0, 400)],
  ];
}

export async function notifyPropertySubmitted(
  property: PropertyForReview,
  owner: { firstName?: string; lastName?: string; email?: string },
): Promise<void> {
  const ownerName = fullName(owner) || owner.email || "An owner";
  await toAdmins({
    type: NotificationType.PROPERTY_APPROVAL,
    title: `New property to approve — ${property.name}`,
    summary: `${ownerName} submitted “${property.name}” and it is waiting for your approval`,
    intro: `<p><strong>${escapeHtml(ownerName)}</strong> submitted a property. It stays hidden from the public site until an administrator approves it.</p>`,
    details: [["Owner", `${ownerName}${owner.email ? ` — ${owner.email}` : ""}`], ...describeProperty(property)],
    actionPath: "/dashboard/admin/approvals",
    actionLabel: "Review the property",
    data: { propertyId: String(property._id) },
  });
}

export async function notifyPropertyDecision(
  property: PropertyForReview,
  owner: Recipient,
  decision: Decision,
  notes?: string,
): Promise<void> {
  const approved = decision === "approved";
  await deliver(owner, {
    type: NotificationType.PROPERTY_APPROVAL,
    title: approved
      ? `“${property.name}” is now published`
      : `“${property.name}” was not approved`,
    summary: approved
      ? "Your property is visible on the public site and can receive applications"
      : "An administrator did not approve this listing",
    intro: approved
      ? `<p>An administrator approved <strong>${escapeHtml(property.name)}</strong>. It is now visible on the public site and tenants can apply.</p>`
      : `<p>An administrator reviewed <strong>${escapeHtml(property.name)}</strong> and could not approve it.</p>${
          notes ? `<p><strong>Note:</strong> ${escapeHtml(notes)}</p>` : ""
        }`,
    actionPath: `/dashboard/properties/${String(property._id)}`,
    actionLabel: "Open the property",
    data: { propertyId: String(property._id), decision },
  });
}

// ---------------------------------------------------------------------------
// 3. Rental application: owner first, administrator last
// ---------------------------------------------------------------------------

export interface ApplicationSummary {
  id: string;
  referenceNumber?: string;
  applicantName: string;
  propertyLabel: string;
}

export async function notifyAdminsOfOwnerDecision(
  summary: ApplicationSummary,
  owner: { firstName?: string; lastName?: string },
  decision: Decision,
  notes?: string,
): Promise<void> {
  const ownerName = fullName(owner) || "The owner";
  const approved = decision === "approved";
  await toAdmins({
    type: NotificationType.RENTAL_APPLICATION,
    title: approved
      ? `Owner approved ${summary.applicantName} — your final decision is needed`
      : `Owner declined ${summary.applicantName}`,
    summary: `${summary.propertyLabel} — ${summary.referenceNumber ?? ""}`.trim(),
    intro: approved
      ? `<p><strong>${escapeHtml(ownerName)}</strong> approved the application. The final decision is yours.</p>`
      : `<p><strong>${escapeHtml(ownerName)}</strong> declined the application. Please confirm by declining it, which informs the applicant.</p>`,
    details: [
      ["Reference", summary.referenceNumber],
      ["Applicant", summary.applicantName],
      ["Property", summary.propertyLabel],
      ["Owner's note", notes],
    ],
    actionPath: `/dashboard/applications/${summary.id}`,
    actionLabel: "Open the application",
    data: { applicationId: summary.id, ownerDecision: decision },
  });
}

export async function notifyApplicantOfDecision(
  applicant: { firstName?: string; lastName?: string; email?: string },
  summary: ApplicationSummary,
  decision: Decision,
): Promise<void> {
  const approved = decision === "approved";
  await deliverToApplicantLike(applicant, {
    subject: approved
      ? `Your application was approved — ${summary.referenceNumber ?? ""}`.trim()
      : `About your application — ${summary.referenceNumber ?? ""}`.trim(),
    intro: approved
      ? `<p>Good news — your application for <strong>${escapeHtml(summary.propertyLabel)}</strong> was approved by the owner and by our team. You can now sign in to your tenant space, review and sign your lease, and pay your rent online.</p>`
      : `<p>Thank you for applying to <strong>${escapeHtml(summary.propertyLabel)}</strong>. After review we are unable to offer you this home. We wish you the best in your search.</p>`,
    action: approved
      ? { text: "Sign in", url: `${APP_URL()}/auth/signin` }
      : undefined,
  });
}

export async function notifyOwnerOfFinalDecision(
  owner: Recipient,
  summary: ApplicationSummary,
  decision: Decision,
): Promise<void> {
  const approved = decision === "approved";
  await deliver(owner, {
    type: NotificationType.RENTAL_APPLICATION,
    title: approved
      ? `${summary.applicantName} was approved for ${summary.propertyLabel}`
      : `${summary.applicantName}'s application was declined`,
    summary: approved
      ? "A draft lease was created. Review it and send it for signature."
      : "The administrator declined this application",
    intro: approved
      ? `<p>The administrator gave the final approval for <strong>${escapeHtml(summary.applicantName)}</strong>. A draft lease was created for you to review and send for signature.</p>`
      : `<p>The administrator declined the application from <strong>${escapeHtml(summary.applicantName)}</strong>.</p>`,
    actionPath: `/dashboard/applications/${summary.id}`,
    actionLabel: "Open the application",
    data: { applicationId: summary.id, decision },
  });
}
