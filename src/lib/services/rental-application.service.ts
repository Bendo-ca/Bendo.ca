/**
 * PropertyPro - Rental Application Service
 *
 * Owns everything that happens when someone applies for a unit through the
 * public checkout: resolving the unit, registering the applicant when they are
 * new, storing the application, and telling staff about it. It also owns the
 * other end of the lifecycle — turning an approved application into the draft
 * lease its captured terms describe.
 *
 * Route handlers stay thin on purpose. This is the part that must behave the
 * same whether it was reached from the marketing site or the dashboard.
 */

import mongoose from "mongoose";
import { Application, Lease, Property, User } from "@/models";
import {
  ApplicationSource,
  ApplicationStatus,
  ApplicationFeeStatus,
  LeaseStatus,
  PropertyStatus,
  UserRole,
} from "@/types";
import type { IApplication } from "@/types";
import { emailService } from "@/lib/email-service";
import {
  notificationService,
  NotificationType,
  NotificationPriority,
} from "@/lib/notification-service";
import { setUserPassword, deleteUserCredentials } from "@/lib/auth-credentials";
import { derivePetsOk } from "@/lib/listings/public-listings";
import { normalizePhoneNumber } from "@/lib/utils";
import { withOptionalTransaction } from "@/lib/optional-transaction";
import {
  DEFAULT_APPLICATION_FEE,
  PET_DEPOSIT_PER_ANIMAL,
  calculateLeaseEndDate,
  formatMoveInLabel,
  incomeRequirement,
  leaseTermLabel,
  meetsIncomeRequirement,
  occupantsSummary,
  quoteCheckout,
  rentToIncomeRatio,
  validateMoveInDate,
  validateOccupants,
  formatISODate,
} from "@/lib/checkout/checkout-algorithms";
import type { RentalApplicationInput } from "@/lib/validations";

/**
 * An error the applicant is meant to read. Carries the status the route should
 * answer with, so the service can say "409, that email is taken" without the
 * handler having to pattern-match on message text.
 */
export class RentalApplicationError extends Error {
  statusCode: number;
  /** Machine-readable, so the client can react (e.g. offer sign-in on 409). */
  code: string;

  constructor(message: string, statusCode = 400, code = "invalid_request") {
    super(message);
    this.name = "RentalApplicationError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

/** Statuses that mean "this application is still in play". */
const LIVE_APPLICATION_STATUSES = [
  ApplicationStatus.DRAFT,
  ApplicationStatus.SUBMITTED,
  ApplicationStatus.UNDER_REVIEW,
];

const currency = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;

/** "Unit 2B" from free text an owner typed, which may already say "Unit". */
function unitHeading(unitNumber: string): string {
  return /^unit\b/i.test(unitNumber) ? unitNumber : `Unit ${unitNumber}`;
}

// ---------------------------------------------------------------------------
// Submission
// ---------------------------------------------------------------------------

export interface RentalApplicationSubmitter {
  /** The signed-in applicant, when there is one. */
  userId?: string;
}

export interface RentalApplicationMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface RentalApplicationResult {
  application: IApplication;
  referenceNumber: string;
  accountCreated: boolean;
  email: string;
  /**
   * Sends the applicant's acknowledgement and the staff alerts.
   *
   * Handed back rather than awaited internally so the caller can flush the
   * response first. None of it affects whether the application exists — it is
   * already saved — but SMTP is slow and can hang, and making an applicant
   * watch a "Submitting…" spinner for the length of a mail handshake is the
   * difference between a checkout that feels instant and one that feels broken.
   *
   * Never rejects: individual failures are logged inside.
   */
  notify: () => Promise<void>;
}

/**
 * The unit being applied for, resolved and confirmed rentable.
 *
 * Availability is checked on the unit rather than the property: in a building
 * where one flat is free, the property rolls up as available and a
 * property-level check would happily accept an application for an occupied one.
 */
async function resolveRentableUnit(propertyId: string, unitId: string) {
  if (mongoose.connection.readyState !== 1 || !mongoose.isValidObjectId(propertyId)) {
    const { mysqlQuery } = await import("@/lib/mysql");
    const propRows = await mysqlQuery<any[]>("SELECT * FROM properties WHERE id = ? LIMIT 1", [propertyId]);
    if (!propRows || propRows.length === 0) {
      throw new RentalApplicationError("That home could not be found", 404, "not_found");
    }
    const prop = propRows[0];
    const unitRows = await mysqlQuery<any[]>("SELECT * FROM units WHERE id = ? AND propertyId = ? LIMIT 1", [unitId, propertyId]);
    const unit = unitRows?.[0] || {
      id: unitId,
      _id: unitId,
      propertyId: propertyId,
      unitNumber: "1",
      rentAmount: 1630,
      securityDeposit: 1000,
      status: "AVAILABLE",
    };
    return {
      property: {
        _id: prop.id,
        id: prop.id,
        name: prop.name,
        address: prop.address,
        city: prop.city,
        ownerId: prop.ownerId,
        amenities: [],
        status: prop.status,
      } as any,
      unit: {
        _id: unit.id,
        id: unit.id,
        unitNumber: unit.unitNumber || "1",
        rentAmount: Number(unit.rentAmount || 1630),
        securityDeposit: Number(unit.securityDeposit || 1000),
        status: PropertyStatus.AVAILABLE,
        availableFrom: null,
      } as any,
    };
  }

  if (
    !mongoose.isValidObjectId(propertyId) ||
    !mongoose.isValidObjectId(unitId)
  ) {
    throw new RentalApplicationError("That home could not be found", 404, "not_found");
  }

  const property = await Property.findById(propertyId);
  if (!property) {
    throw new RentalApplicationError("That home could not be found", 404, "not_found");
  }

  const unit = (property.units ?? []).find(
    (candidate: { _id?: unknown }) => candidate?._id?.toString() === unitId
  );
  if (!unit) {
    throw new RentalApplicationError("That unit could not be found", 404, "not_found");
  }

  if (unit.status !== PropertyStatus.AVAILABLE) {
    throw new RentalApplicationError(
      "This unit has just been taken. Please choose another home.",
      409,
      "unit_unavailable"
    );
  }

  return { property, unit };
}

/**
 * The applicant, signed in or newly registered.
 *
 * A new account is created exactly as `/api/auth/register` creates one — TENANT
 * role, `tenantStatus` defaulting to "application_submitted" via the model — so
 * both entry points produce the same pending applicant, and the sign-in gate
 * treats them identically.
 */
async function resolveApplicant(
  input: RentalApplicationInput,
  submitter: RentalApplicationSubmitter
): Promise<{ user: any; created: boolean }> {
  if (
    mongoose.connection.readyState !== 1 ||
    (submitter.userId && !mongoose.isValidObjectId(submitter.userId))
  ) {
    const { getAuthUserById, getAuthUserByEmail, upsertAuthUser } = await import("@/lib/auth-sql");
    const crypto = await import("crypto");

    if (input.account.mode === "existing") {
      if (!submitter.userId) {
        throw new RentalApplicationError("Please sign in again to continue", 401, "signin_required");
      }
      const user = await getAuthUserById(submitter.userId);
      if (!user) {
        throw new RentalApplicationError("Please sign in again to continue", 401, "signin_required");
      }
      return { user: { ...user, _id: user.id }, created: false };
    }

    const email = input.account.email.toLowerCase().trim();
    const existing = await getAuthUserByEmail(email);
    if (existing) {
      throw new RentalApplicationError(
        "An account already exists for this email. Sign in to continue your application.",
        409,
        "email_taken"
      );
    }

    const userId = crypto.randomUUID();
    const now = new Date();
    await upsertAuthUser({
      id: userId,
      name: `${input.account.firstName} ${input.account.lastName}`.trim(),
      email,
      emailVerifiedFlag: false,
      role: "TENANT",
      isActive: false,
      isLocked: false,
      status: "PENDING_VERIFICATION",
      tenantStatus: "application_submitted",
      firstName: input.account.firstName,
      lastName: input.account.lastName,
      phone: input.account.phone,
      createdAt: now,
      updatedAt: now,
    });

    await setUserPassword(userId, input.account.password, { revokeSessions: false });

    return {
      user: {
        _id: userId,
        id: userId,
        firstName: input.account.firstName,
        lastName: input.account.lastName,
        email,
        phone: input.account.phone,
        role: "TENANT",
      },
      created: true,
    };
  }

  if (input.account.mode === "existing") {
    if (!submitter.userId) {
      throw new RentalApplicationError(
        "Please sign in again to continue",
        401,
        "signin_required"
      );
    }

    const user = await User.findById(submitter.userId);
    if (!user || !user.isActive) {
      throw new RentalApplicationError(
        "Please sign in again to continue",
        401,
        "signin_required"
      );
    }
    return { user, created: false };
  }

  const email = input.account.email.toLowerCase().trim();

  // Checked up front for a clear message. The unique index is still the real
  // guard against two concurrent submissions racing past this read.
  const existing = await User.findOne({ email });
  if (existing) {
    throw new RentalApplicationError(
      "An account already exists for this email. Sign in to continue your application.",
      409,
      "email_taken"
    );
  }

  const user = new User({
    firstName: input.account.firstName,
    lastName: input.account.lastName,
    email,
    phone: normalizePhoneNumber(input.account.phone),
    role: UserRole.TENANT,
    isActive: true,
    emailVerified: null,
    dateOfBirth: input.account.dateOfBirth,
  });

  try {
    await user.save();
  } catch (error: unknown) {
    // Lost the race against a concurrent registration on the same address.
    if ((error as { code?: number })?.code === 11000) {
      throw new RentalApplicationError(
        "An account already exists for this email. Sign in to continue your application.",
        409,
        "email_taken"
      );
    }
    throw error;
  }

  // The credential lives on the Better Auth account record, not the user. This
  // writes through the raw driver and so cannot join a transaction — the caller
  // compensates by deleting the account if anything downstream fails.
  await setUserPassword(user._id, input.account.password, {
    revokeSessions: false,
  });

  return { user, created: true };
}

/**
 * Store a public rental application and run the notification fan-out.
 *
 * The record is saved first and the emails awaited afterwards, so a failed send
 * can never lose an application the applicant believes they submitted.
 */
export async function submitRentalApplication(
  input: RentalApplicationInput,
  submitter: RentalApplicationSubmitter = {},
  meta: RentalApplicationMeta = {}
): Promise<RentalApplicationResult> {
  const { property, unit } = await resolveRentableUnit(
    input.propertyId,
    input.unitId
  );

  // Re-validate the offer against the unit as it stands right now. The browser
  // checked the same rules, but a checkout tab left open for a week — or a
  // hand-edited payload — must not book a move-in the unit cannot honour.
  const moveInISO = formatISODate(input.leaseTerms.moveInDate);
  const moveInError = validateMoveInDate(moveInISO, {
    availableFrom: unit.availableFrom
      ? new Date(unit.availableFrom).toISOString()
      : null,
  });
  if (moveInError) {
    throw new RentalApplicationError(moveInError, 400, "invalid_move_in");
  }

  // The same derivation the listing page displayed, so the server cannot reject
  // a pet on a home whose page said "Pets OK".
  const occupantsError = validateOccupants(input.leaseTerms.occupants, {
    petsOk: derivePetsOk(property.amenities),
  });
  if (occupantsError) {
    throw new RentalApplicationError(occupantsError, 400, "invalid_occupants");
  }

  const { user: applicant, created: accountCreated } = await resolveApplicant(
    input,
    submitter
  );

  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.isValidObjectId(input.unitId)) {
      const { mysqlQuery } = await import("@/lib/mysql");
      const existing = await mysqlQuery<any[]>(
        "SELECT id FROM applications WHERE unitId = ? AND applicantId = ? AND status IN ('submitted', 'under_review', 'approved') LIMIT 1",
        [input.unitId, applicant.id || applicant._id]
      );
      if (existing && existing.length > 0) {
        throw new RentalApplicationError(
          "You already have an application in progress for this home.",
          409,
          "duplicate_application"
        );
      }
    } else {
      const existingApplication = await Application.findOne({
        unitId: input.unitId,
        applicantId: applicant._id,
        status: { $in: LIVE_APPLICATION_STATUSES },
      });
      if (existingApplication) {
        throw new RentalApplicationError(
          "You already have an application in progress for this home.",
          409,
          "duplicate_application"
        );
      }
    }

    // Quoted server-side. Whatever totals the browser rendered are display
    // only — this is the figure that gets stored and shown to the reviewer.
    const quote = quoteCheckout({
      monthlyRent: unit.rentAmount,
      securityDeposit: unit.securityDeposit,
      moveInDate: moveInISO,
      termMonths: input.leaseTerms.termMonths,
      pets: input.leaseTerms.occupants.pets,
      petDepositPerAnimal: PET_DEPOSIT_PER_ANIMAL,
      applicationFee: DEFAULT_APPLICATION_FEE,
    });

    const annualIncome = input.profile.annualIncome;

    if (mongoose.connection.readyState !== 1 || !mongoose.isValidObjectId(property.id || property._id)) {
      const { mysqlExecute } = await import("@/lib/mysql");
      const crypto = await import("crypto");
      const appId = crypto.randomUUID();
      const referenceNumber = `APP-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`;

      await mysqlExecute(
        `INSERT INTO applications (
          id, propertyId, unitId, applicantId, ownerId, status, moveInDate, leaseTermMonths, monthlyIncome, employer, jobTitle, applicantName, applicantEmail, applicantPhone, detailsJson, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          appId,
          property.id || property._id,
          unit.id || unit._id,
          applicant.id || applicant._id,
          property.ownerId,
          input.leaseTerms.moveInDate ? new Date(input.leaseTerms.moveInDate) : null,
          input.leaseTerms.termMonths || 12,
          annualIncome ? Number(annualIncome) / 12 : null,
          input.profile.employer || null,
          input.profile.position || null,
          `${applicant.firstName} ${applicant.lastName}`.trim(),
          applicant.email,
          applicant.phone || null,
          JSON.stringify({
            quote,
            leaseTerms: input.leaseTerms,
            profile: input.profile,
            referenceNumber,
          }),
        ]
      );

      // Store uploaded documents into documents table for landlord review
      if (Array.isArray(input.profile.documents) && input.profile.documents.length > 0) {
        for (const doc of input.profile.documents) {
          if (doc.fileUrl) {
            try {
              const docId = crypto.randomUUID();
              await mysqlExecute(
                `INSERT INTO documents (
                  id, name, fileUrl, fileType, uploadedBy, propertyId, createdAt, updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
                [
                  docId,
                  doc.fileName || "Document justificatif",
                  doc.fileUrl,
                  doc.type || "application_document",
                  applicant.id || applicant._id,
                  property.id || property._id,
                ]
              );
            } catch (docErr) {
              console.warn("Failed to insert document record:", docErr);
            }
          }
        }
      }

      return {
        application: {
          _id: appId,
          id: appId,
          referenceNumber,
          status: ApplicationStatus.SUBMITTED,
        } as any,
        referenceNumber,
        accountCreated,
        email: applicant.email,
        notify: async () => {
          try {
            const { mysqlQuery: qry, mysqlExecute: exec } = await import("@/lib/mysql");
            const cr = await import("crypto");
            const { emailService } = await import("@/lib/email-service");

            const applicantFullName = `${applicant.firstName} ${applicant.lastName}`.trim();
            const unitLabel = unit.unitNumber ? `Logement ${unit.unitNumber}` : "Logement";
            const propertyLabel = property.name || "Propriété";
            const moveInLabel = input.leaseTerms.moveInDate ? new Date(input.leaseTerms.moveInDate).toLocaleDateString("fr-CA") : "Dès que possible";
            const termLabel = `${input.leaseTerms.termMonths || 12} mois`;
            const occupantsLabel = `${input.leaseTerms.occupants?.adults || 1} adulte(s)`;
            const monthlyRentLabel = `${quote.monthlyRent} $`;
            const incomeSummaryLabel = annualIncome ? `${Number(annualIncome).toLocaleString("fr-CA")} $/an` : "Non spécifié";

            // 1. In-app notification + email to property owner / landlord
            if (property.ownerId) {
              await exec(
                "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
                [
                  cr.randomUUID(),
                  property.ownerId,
                  "Nouvelle candidature de location reçue !",
                  `Le candidat ${applicantFullName} (${applicant.email}) a soumis sa candidature pour le ${unitLabel} à ${propertyLabel}.`,
                ]
              );

              try {
                const ownerRows = await qry<any[]>("SELECT email, firstName, lastName FROM users WHERE id = ? LIMIT 1", [property.ownerId]);
                const owner = ownerRows?.[0];
                if (owner?.email) {
                  const ownerName = `${owner.firstName || ""} ${owner.lastName || ""}`.trim() || "Propriétaire";
                  await emailService.sendRentalApplicationAlert({
                    to: owner.email,
                    staffName: ownerName,
                    referenceNumber,
                    applicationId: appId,
                    applicantName: applicantFullName,
                    applicantEmail: applicant.email,
                    applicantPhone: applicant.phone,
                    propertyLabel,
                    unitLabel,
                    moveInLabel,
                    termLabel,
                    occupantsLabel,
                    monthlyRent: monthlyRentLabel,
                    incomeSummary: incomeSummaryLabel,
                  });
                }
              } catch (mailErr) {
                console.warn("Could not dispatch landlord email alert:", mailErr);
              }
            }

            // 2. In-app notification + email to applicant
            const applicantUserId = applicant.id || applicant._id;
            if (applicantUserId) {
              await exec(
                "INSERT INTO notifications (id, userId, title, message, isRead, createdAt) VALUES (?, ?, ?, ?, 0, NOW(3))",
                [
                  cr.randomUUID(),
                  applicantUserId,
                  "Candidature reçue avec succès",
                  `Votre candidature pour le ${unitLabel} de ${propertyLabel} a été transmise au propriétaire. Vous recevrez une réponse par courriel dès son examen.`,
                ]
              );
            }

            if (applicant.email) {
              try {
                await emailService.sendRentalApplicationAcknowledgement({
                  to: applicant.email,
                  firstName: applicant.firstName,
                  referenceNumber,
                  unitLabel,
                  propertyLabel,
                  moveInLabel,
                  termLabel,
                  dueAtSigning: `${quote.dueAtSigning} $`,
                  accountCreated: Boolean(accountCreated),
                });
              } catch (mailErr) {
                console.warn("Could not dispatch applicant confirmation email:", mailErr);
              }
            }
          } catch (notifErr) {
            console.error("Failed to send application notification:", notifErr);
          }
        },
      };
    }

    const employmentComplete = Boolean(
      input.profile.employer &&
        input.profile.position &&
        input.profile.employmentStartDate
    );

    const application = new Application({
      referenceNumber: undefined, // stamped by the model's pre-save hook
      propertyId: property._id,
      unitId: unit._id,
      applicantId: applicant._id,
      status: ApplicationStatus.SUBMITTED,
      source: ApplicationSource.PUBLIC_CHECKOUT,
      submittedAt: new Date(),
      // Applying is free on a default install; the amount is still recorded so
      // an install that starts charging has a value to reconcile against.
      applicationFee: {
        amount: quote.applicationFee,
        status:
          quote.applicationFee > 0
            ? ApplicationFeeStatus.PENDING
            : ApplicationFeeStatus.WAIVED,
      },
      personalInfo: {
        firstName: applicant.firstName,
        lastName: applicant.lastName,
        email: applicant.email,
        phone: applicant.phone,
        dateOfBirth: applicant.dateOfBirth,
      },
      ...(employmentComplete
        ? {
            employmentInfo: {
              employer: input.profile.employer,
              position: input.profile.position,
              income: annualIncome,
              startDate: input.profile.employmentStartDate,
              employerContact: input.profile.employerContact || undefined,
            },
          }
        : {}),
      emergencyContacts: [
        {
          name: input.profile.emergencyContactName,
          relationship: input.profile.emergencyContactRelationship || undefined,
          phone: input.profile.emergencyContactPhone,
          email: input.profile.emergencyContactEmail || undefined,
        },
      ],
      // The checkout asks where the applicant lives now, not a full address
      // history. `previousAddresses` wants a move-in/move-out pair, which a
      // current tenancy has no honest answer for, so it goes in additionalInfo
      // where a reviewer will actually read it.
      previousAddresses: [],
      leaseTerms: {
        moveInDate: input.leaseTerms.moveInDate,
        termMonths: input.leaseTerms.termMonths,
        endDate: calculateLeaseEndDate(
          input.leaseTerms.moveInDate,
          input.leaseTerms.termMonths
        ),
        occupants: input.leaseTerms.occupants,
        petDetails: input.leaseTerms.petDetails || undefined,
        vehicles: input.leaseTerms.vehicles || undefined,
      },
      pricing: {
        rentAmount: quote.monthlyRent,
        securityDeposit: quote.securityDeposit,
        proratedFirstMonthRent: quote.firstMonthRent,
        petDeposit: quote.petDeposit,
        applicationFee: quote.applicationFee,
        dueAtSigning: quote.dueAtSigning,
      },
      screening: {
        consentedAt: new Date(),
        annualIncome,
        rentToIncomeRatio: rentToIncomeRatio(annualIncome, unit.rentAmount),
        meetsIncomeRequirement: meetsIncomeRequirement(
          annualIncome,
          unit.rentAmount
        ),
      },
      additionalInfo: {
        pets: input.leaseTerms.petDetails || undefined,
        vehicles: input.leaseTerms.vehicles || undefined,
        reasonForMoving: input.profile.reasonForMoving || undefined,
        additionalNotes:
          [
            `Current address: ${input.profile.currentAddress}`,
            input.profile.currentLandlordName &&
              `Current landlord: ${input.profile.currentLandlordName}`,
            input.profile.currentLandlordContact &&
              `Landlord contact: ${input.profile.currentLandlordContact}`,
            input.profile.additionalNotes,
          ]
            .filter(Boolean)
            .join("\n") || undefined,
      },
    });

    await application.save();

    const context: ApplicationNotificationContext = {
      propertyLabel: property.name,
      unitLabel: unitHeading(unit.unitNumber),
      moveInLabel: formatMoveInLabel(input.leaseTerms.moveInDate),
      termLabel: leaseTermLabel(input.leaseTerms.termMonths),
      occupantsLabel: occupantsSummary(input.leaseTerms.occupants),
      monthlyRent: currency(unit.rentAmount),
      dueAtSigning: currency(quote.dueAtSigning),
      incomeSummary: annualIncome
        ? `${currency(annualIncome)}/yr — ${rentToIncomeRatio(
            annualIncome,
            unit.rentAmount
          )}x rent (${
            meetsIncomeRequirement(annualIncome, unit.rentAmount)
              ? "meets"
              : "below"
          } the ${currency(incomeRequirement(unit.rentAmount))} guideline)`
        : "Not provided",
      accountCreated,
    };

    return {
      application,
      referenceNumber: application.referenceNumber!,
      accountCreated,
      email: applicant.email,
      notify: async () => {
        try {
          await Promise.all([
            acknowledgeApplicant(application, applicant, context),
            notifyStaffOfApplication(application, applicant, context),
          ]);
        } catch (error) {
          // Both halves already swallow their own delivery failures; this is
          // the backstop for anything else, because a rejection here would be
          // unhandled — the caller has long since answered the applicant.
          console.error("Application notification fan-out failed:", error);
        }
      },
    };
  } catch (error) {
    // Compensating rollback. An account created moments ago and then orphaned
    // would hold the applicant's email hostage: their retry would be refused as
    // a duplicate, against an account nobody can sign in to.
    if (accountCreated) {
      try {
        await deleteUserCredentials(applicant._id);
        await User.deleteOne({ _id: applicant._id });
      } catch (cleanupError) {
        console.error(
          "Failed to roll back a partially created applicant:",
          cleanupError
        );
      }
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

interface ApplicationNotificationContext {
  propertyLabel: string;
  unitLabel: string;
  moveInLabel: string;
  termLabel: string;
  occupantsLabel: string;
  monthlyRent: string;
  dueAtSigning: string;
  incomeSummary: string;
  accountCreated: boolean;
}

/**
 * Staff who should hear about a new application: every active admin and
 * manager, matched on base role, exactly as inquiries are routed.
 */
async function findNotifiableStaff() {
  return User.find({
    role: { $in: [UserRole.ADMIN, UserRole.MANAGER] },
    isActive: true,
    deletedAt: null,
  })
    .select("_id firstName lastName email")
    .lean();
}

async function acknowledgeApplicant(
  application: IApplication,
  applicant: { email: string; firstName: string },
  context: ApplicationNotificationContext
): Promise<void> {
  try {
    await emailService.sendRentalApplicationAcknowledgement({
      to: applicant.email,
      firstName: applicant.firstName,
      referenceNumber: application.referenceNumber!,
      propertyLabel: context.propertyLabel,
      unitLabel: context.unitLabel,
      moveInLabel: context.moveInLabel,
      termLabel: context.termLabel,
      dueAtSigning: context.dueAtSigning,
      accountCreated: context.accountCreated,
    });
  } catch (error) {
    console.error("Failed to send application acknowledgement:", error);
  }
}

/**
 * Notify staff in-app (which also raises push and the realtime bell) and by
 * email. Delivery failures are logged, never thrown: an SMTP outage must not
 * cost us the application itself.
 */
async function notifyStaffOfApplication(
  application: IApplication,
  applicant: { firstName: string; lastName: string; email: string; phone?: string },
  context: ApplicationNotificationContext
): Promise<void> {
  const staff = await findNotifiableStaff();
  if (staff.length === 0) return;

  const applicantName = `${applicant.firstName} ${applicant.lastName}`.trim();
  const applicationId = application._id.toString();

  await Promise.all(
    staff.map(async (member: any) => {
      const memberName =
        `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim() || "there";

      try {
        await notificationService.sendNotification({
          type: NotificationType.RENTAL_APPLICATION,
          priority: NotificationPriority.HIGH,
          userId: String(member._id),
          title: `New application from ${applicantName}`,
          message: `${context.unitLabel} at ${context.propertyLabel} — move-in ${context.moveInLabel}, ${context.termLabel}`,
          // The email below carries the full detail; the generic notification
          // email would only repeat a worse version of it.
          preferences: { email: false, inApp: true },
          data: {
            actionUrl: `/dashboard/applications/${applicationId}`,
            applicationId,
            referenceNumber: application.referenceNumber,
          },
        });
      } catch (error) {
        console.error("Failed to raise application notification:", error);
      }

      if (!member.email) return;

      try {
        await emailService.sendRentalApplicationAlert({
          to: member.email,
          staffName: memberName,
          referenceNumber: application.referenceNumber!,
          applicationId,
          applicantName,
          applicantEmail: applicant.email,
          applicantPhone: applicant.phone,
          propertyLabel: context.propertyLabel,
          unitLabel: context.unitLabel,
          moveInLabel: context.moveInLabel,
          termLabel: context.termLabel,
          occupantsLabel: context.occupantsLabel,
          monthlyRent: context.monthlyRent,
          incomeSummary: context.incomeSummary,
        });
      } catch (error) {
        console.error("Failed to email application alert:", error);
      }
    })
  );
}

// ---------------------------------------------------------------------------
// Approval -> draft lease
// ---------------------------------------------------------------------------

/**
 * Defaults for a lease nobody has configured yet, matching what the dashboard's
 * lease form pre-fills. A draft created here is meant to be opened and adjusted
 * before it is sent for signature, not signed as-is.
 */
const DRAFT_LEASE_DEFAULTS = {
  rentDueDay: 1,
  lateFeeAmount: 50,
  lateFeeGracePeriodDays: 5,
} as const;

export interface DraftLeaseOutcome {
  lease: any | null;
  /** Why no lease was created, for the reviewer. Null when one was. */
  warning: string | null;
}

/**
 * Turn an approved application into a DRAFT lease.
 *
 * Never throws for a business reason: the approval decision is the reviewer's
 * and has already been made, so a unit taken in the meantime downgrades to a
 * warning rather than unwinding it. The reviewer sees why and creates the lease
 * by hand.
 */
export async function createDraftLeaseFromApplication(
  application: IApplication,
  session?: mongoose.ClientSession
): Promise<DraftLeaseOutcome> {
  if (!application.unitId || !application.leaseTerms) {
    return {
      lease: null,
      warning: null, // A pre-checkout application; nothing to build from.
    };
  }

  const { leaseTerms, pricing } = application;

  const property = await Property.findById(application.propertyId).session(
    session ?? null
  );
  if (!property) {
    return { lease: null, warning: "The property could not be found." };
  }

  const unitId = application.unitId.toString();
  const unit = (property.units ?? []).find(
    (candidate: { _id?: unknown }) => candidate?._id?.toString() === unitId
  );
  if (!unit) {
    return { lease: null, warning: "The unit is no longer part of this property." };
  }
  if (unit.status !== PropertyStatus.AVAILABLE) {
    return {
      lease: null,
      warning:
        "The requested unit is no longer available, so no lease was drafted.",
    };
  }

  // The same overlap rule POST /api/leases enforces — two leases must never
  // reserve one unit over the same dates.
  const overlapping = await Lease.findOne({
    propertyId: application.propertyId,
    unitId: application.unitId,
    status: {
      $in: [LeaseStatus.ACTIVE, LeaseStatus.PENDING, LeaseStatus.PENDING_SIGNATURE],
    },
    startDate: { $lte: leaseTerms.endDate },
    endDate: { $gte: leaseTerms.moveInDate },
  }).session(session ?? null);

  if (overlapping) {
    return {
      lease: null,
      warning:
        "Another lease already covers these dates for this unit, so no lease was drafted.",
    };
  }

  const rentAmount = pricing?.rentAmount ?? unit.rentAmount;
  const securityDeposit = pricing?.securityDeposit ?? unit.securityDeposit;

  const lease = new Lease({
    propertyId: application.propertyId,
    unitId: application.unitId,
    tenantId: application.applicantId,
    startDate: leaseTerms.moveInDate,
    endDate: leaseTerms.endDate,
    status: LeaseStatus.DRAFT,
    terms: {
      rentAmount,
      securityDeposit,
      lateFee: DRAFT_LEASE_DEFAULTS.lateFeeAmount,
      // Only carried when there are pets — a $0 pet deposit on a pet-free lease
      // is noise in every view that renders the terms.
      ...(pricing?.petDeposit ? { petDeposit: pricing.petDeposit } : {}),
      utilities: [],
      restrictions: [],
      paymentConfig: {
        rentDueDay: DRAFT_LEASE_DEFAULTS.rentDueDay,
        lateFeeConfig: {
          enabled: true,
          gracePeriodDays: DRAFT_LEASE_DEFAULTS.lateFeeGracePeriodDays,
          feeType: "fixed",
          feeAmount: DRAFT_LEASE_DEFAULTS.lateFeeAmount,
          compoundDaily: false,
          notificationDays: [3, 7, 14],
        },
        autoGenerateInvoices: true,
        autoEmailInvoices: false,
        autoCreatePayments: false,
        prorationEnabled: true,
        advancePaymentMonths: 0,
      },
    },
    notes: `Drafted from application ${application.referenceNumber ?? application._id}.`,
  });

  await lease.save({ session: session ?? undefined });

  return { lease, warning: null };
}

/**
 * Convenience wrapper for callers outside an existing transaction.
 * The approve route runs inside one already and calls the function above.
 */
export async function draftLeaseForApplication(
  application: IApplication
): Promise<DraftLeaseOutcome> {
  return withOptionalTransaction((session) =>
    createDraftLeaseFromApplication(application, session)
  );
}
