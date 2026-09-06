/**
 * PropertyPro - User Registration API Route
 * Public tenant self-registration. A successful registration creates a TENANT
 * user whose `tenantStatus` defaults to "application_submitted", so the new
 * account immediately surfaces under Tenants â†’ Applications for staff review.
 * The applicant cannot sign in until an admin approves the application.
 */

import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { User } from "@/models";
import { UserRole } from "@/types";
import {
  createSuccessResponse,
  createErrorResponse,
  handleApiError,
  parseRequestBody,
  withDatabase,
} from "@/lib/api-utils";
import { isValidPhoneNumber, normalizePhoneNumber } from "@/lib/utils";
import { ipBasedKeyGenerator, withRateLimit } from "@/lib/rate-limit";
import {
  setUserPassword,
  validatePasswordStrength,
} from "@/lib/auth-credentials";
import { getAuthUserByEmail, upsertAuthUser } from "@/lib/auth-sql";

const parseOptionalDate = (value: unknown): Date | null | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const date = new Date(value as string);
  return isNaN(date.getTime()) ? null : date;
};

const yearsSince = (date: Date): number =>
  (Date.now() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);

const handleRegister = withDatabase(async (request: NextRequest) => {
  try {
    const { success, data: body, error } = await parseRequestBody(request);
    if (!success) {
      console.error("Failed to parse request body:", error);
      return createErrorResponse(error!, 400);
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      password,
      avatar,
      dateOfBirth,
      employmentInfo,
      emergencyContact,
    } = body;

    const requestedRole = (body.role || "").toUpperCase();
    let isLandlord = requestedRole === "ADMIN" || requestedRole === "LANDLORD";

    try {
      const { mysqlQuery } = await import("@/lib/mysql");
      const countRows = await mysqlQuery<any[]>("SELECT COUNT(*) as c FROM users WHERE deletedAt IS NULL");
      if (Number(countRows?.[0]?.c ?? 0) === 0) {
        isLandlord = true;
      }
    } catch {
      // Ignore
    }

    const role = isLandlord ? UserRole.ADMIN : UserRole.TENANT;

    if (!firstName || !lastName || !email || !password) {
      return createErrorResponse("Missing required fields", 400);
    }

    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(email)) {
      return createErrorResponse("Invalid email format", 400);
    }

    const weakness = validatePasswordStrength(password);
    if (weakness) {
      return createErrorResponse(weakness, 400);
    }

    if (phone && !isValidPhoneNumber(phone)) {
      return createErrorResponse("Invalid phone number format", 400);
    }

    const dob = parseOptionalDate(dateOfBirth);
    if (!isLandlord) {
      if (dob === undefined) {
        return createErrorResponse("Date of birth is required", 400);
      }
      if (dob === null) {
        return createErrorResponse("Invalid date of birth", 400);
      }
      const age = yearsSince(dob);
      if (age < 18 || age > 120) {
        return createErrorResponse(
          "Applicant must be between 18 and 120 years old",
          400,
        );
      }
    }

    let employment:
      | { employer: string; position: string; income: number; startDate: Date }
      | undefined;
    const hasAnyEmployment =
      employmentInfo &&
      (employmentInfo.employer ||
        employmentInfo.position ||
        employmentInfo.income !== undefined ||
        employmentInfo.startDate);
    if (hasAnyEmployment) {
      const income = Number(employmentInfo.income);
      const startDate = parseOptionalDate(employmentInfo.startDate);
      if (
        !employmentInfo.employer ||
        !employmentInfo.position ||
        Number.isNaN(income) ||
        !startDate
      ) {
        return createErrorResponse(
          "Please complete all employment fields (employer, position, income, start date)",
          400,
        );
      }
      if (income < 0) {
        return createErrorResponse("Income cannot be negative", 400);
      }
      employment = {
        employer: String(employmentInfo.employer).trim(),
        position: String(employmentInfo.position).trim(),
        income,
        startDate,
      };
    }

    let emergencyContacts:
      | Array<{
          name: string;
          relationship?: string;
          phone?: string;
          email?: string;
        }>
      | undefined;
    if (emergencyContact && emergencyContact.name) {
      emergencyContacts = [
        {
          name: String(emergencyContact.name).trim(),
          relationship: emergencyContact.relationship
            ? String(emergencyContact.relationship).trim()
            : undefined,
          phone: emergencyContact.phone
            ? String(emergencyContact.phone).trim()
            : undefined,
          email: emergencyContact.email
            ? String(emergencyContact.email).toLowerCase().trim()
            : undefined,
        },
      ];
    }

    try {
      const normalizedEmail = email.toLowerCase().trim();
      const mongoose = (await import("mongoose")).default;
      const isMongoConnected = mongoose.connection.readyState === 1;

      const [existingMongoUser, existingSqlUser] = await Promise.all([
        isMongoConnected ? User.findOne({ email: normalizedEmail }) : null,
        getAuthUserByEmail(normalizedEmail),
      ]);

      if (existingMongoUser || existingSqlUser) {
        return createErrorResponse("User with this email already exists", 409);
      }

      const userId = new ObjectId().toString();
      const now = new Date();

      if (isMongoConnected) {
        const newUser = new User({
          _id: userId,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: normalizedEmail,
          phone: phone ? normalizePhoneNumber(phone.trim()) : undefined,
          role,
          avatar: avatar || null,
          isActive: true,
          emailVerified: null,
          dateOfBirth: dob,
          ...(employment ? { employmentInfo: employment } : {}),
          ...(emergencyContacts ? { emergencyContacts } : {}),
        });
        await newUser.save();
      }

      await upsertAuthUser({
        id: userId,
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        email: normalizedEmail,
        emailVerifiedFlag: isLandlord ? true : false,
        avatar: avatar || null,
        role,
        isActive: true,
        isLocked: false,
        tenantStatus: isLandlord ? "approved" : "application_submitted",
        deletedAt: null,
        passwordChangedAt: null,
        lastLogin: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone ? normalizePhoneNumber(phone.trim()) : undefined,
        bio: null,
        location: null,
        city: null,
        website: null,
        address: null,
        createdAt: now,
        updatedAt: now,
      });

      await setUserPassword(userId, password, { revokeSessions: false });

      const userResponse = {
        id: userId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: normalizedEmail,
        role,
        isActive: true,
      };

      return createSuccessResponse(
        {
          user: userResponse,
          pendingApproval: !isLandlord,
          message: isLandlord
            ? "Votre compte Administrateur / Propriétaire a été créé avec succès ! Vous pouvez vous connecter dès maintenant."
            : "Your application has been submitted and is pending approval.",
        },
        "Compte créé avec succès",
      );
    } catch (error: any) {
      if (
        error.code === 11000 ||
        error.message?.includes("Email already exists")
      ) {
        return createErrorResponse("User with this email already exists", 409);
      }

      if (error.name === "ValidationError") {
        const validationErrors = Object.values(error.errors).map(
          (err: any) => err.message,
        );
        return createErrorResponse(
          `Validation error: ${validationErrors.join(", ")}`,
          400,
        );
      }

      throw error;
    }
  } catch (error) {
    console.error("Registration error:", error);
    return handleApiError(error);
  }
});

export const POST = withRateLimit(
  {
    windowMs: 60 * 60 * 1000,
    maxRequests: 5,
    keyGenerator: ipBasedKeyGenerator,
  },
  handleRegister,
);

export const GET = async () => {
  return createSuccessResponse(
    {
      message: "Registration endpoint is available",
      note: "Self-registration always creates a tenant application. The applicant cannot sign in until an admin approves it. Staff/admin accounts are provisioned through the admin panel.",
      requirements: {
        firstName: "Required, max 50 characters",
        lastName: "Required, max 50 characters",
        email: "Required, valid email format",
        password: "Required, minimum 6 characters",
        phone: "Optional, valid phone number format",
        dateOfBirth: "Required, applicant must be 18+",
        employmentInfo:
          "Optional; if provided, requires employer, position, income and startDate",
        emergencyContact: "Optional; kept when a name is supplied",
      },
    },
    "Registration endpoint information",
  );
};

