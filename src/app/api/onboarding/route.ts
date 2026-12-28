import { NextRequest } from "next/server";
import { createErrorResponse, createSuccessResponse, type AuthenticatedAccessUser, withAccessAndDB } from "@/lib/api-utils";
import OrganizationOnboarding from "@/models/OrganizationOnboarding";
import { nextOnboardingStep } from "@/lib/platform/onboarding";
import { EMAIL_PATTERN } from "@/lib/validation-email";

export const dynamic = "force-dynamic";

function responseFor(record: { organizationName?: string; legalName?: string; businessEmail?: string; countryCode?: string; baseCurrency?: string; organizationComplete: boolean; industries: string[]; portfolioComplete: boolean; subscriptionAuthorized: boolean; importComplete: boolean; estimatedProperties?: number; estimatedUnits?: number }) {
  return { organizationName: record.organizationName ?? "", legalName: record.legalName ?? "", businessEmail: record.businessEmail ?? "", countryCode: record.countryCode, baseCurrency: record.baseCurrency, industries: record.industries, estimatedProperties: record.estimatedProperties, estimatedUnits: record.estimatedUnits, nextStep: nextOnboardingStep(record) };
}

export const GET = withAccessAndDB({})(async (user: AuthenticatedAccessUser) => {
  if (!user.isManager && !user.isAdmin) return createErrorResponse("Insufficient permissions", 403);
  const record = await OrganizationOnboarding.findOne({ creatorId: user.id, active: true }).lean();
  return createSuccessResponse(record ? responseFor(record) : { organizationName: "", nextStep: "organization" });
});

export const POST = withAccessAndDB({})(async (user: AuthenticatedAccessUser, request: NextRequest) => {
  if (!user.isManager && !user.isAdmin) return createErrorResponse("Insufficient permissions", 403);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return createErrorResponse("Invalid request", 400);
  const input = body as Record<string, unknown>;
  if (input.step === "industries") {
    if (!Array.isArray(input.industries) || input.industries.length !== 1 || input.industries[0] !== "residential") return createErrorResponse("Only the residential industry is currently available", 400);
    const record = await OrganizationOnboarding.findOneAndUpdate({ creatorId: user.id, active: true, organizationComplete: true }, { $set: { industries: ["residential"] } }, { new: true, runValidators: true }).lean();
    return record ? createSuccessResponse(responseFor(record)) : createErrorResponse("Complete organization information first", 409);
  }
  if (input.step === "portfolio") {
    const { properties, units } = input;
    if (typeof properties !== "number" || !Number.isSafeInteger(properties) || properties < 0 || properties > 1000000 || typeof units !== "number" || !Number.isSafeInteger(units) || units < 0 || units > 10000000) return createErrorResponse("Provide valid portfolio estimates", 400);
    const record = await OrganizationOnboarding.findOneAndUpdate({ creatorId: user.id, active: true, organizationComplete: true, industries: "residential" }, { $set: { estimatedProperties: properties, estimatedUnits: units, portfolioComplete: true } }, { new: true, runValidators: true }).lean();
    return record ? createSuccessResponse(responseFor(record)) : createErrorResponse("Complete earlier onboarding steps first", 409);
  }
  if (input.step !== "organization" || typeof input.name !== "string") return createErrorResponse("Invalid onboarding step", 400);
  const name = input.name.trim();
  if (name.length < 2 || name.length > 160) return createErrorResponse("Organization name must be between 2 and 160 characters", 400);
  if (input.legalName !== undefined && typeof input.legalName !== "string") return createErrorResponse("Invalid legal name", 400);
  const legalName = typeof input.legalName === "string" ? input.legalName.trim() : "";
  if (legalName.length > 255) return createErrorResponse("Legal name is too long", 400);
  const businessEmail = typeof input.businessEmail === "string" ? input.businessEmail.trim().toLowerCase() : "";
  if (businessEmail.length > 254 || !EMAIL_PATTERN.test(businessEmail)) return createErrorResponse("Provide a valid business email", 400);
  const countryCode = typeof input.countryCode === "string" ? input.countryCode.trim().toUpperCase() : "";
  const baseCurrency = typeof input.baseCurrency === "string" ? input.baseCurrency.trim().toUpperCase() : "";
  if (countryCode !== "CA" || baseCurrency !== "CAD") return createErrorResponse("Only Canada and CAD are currently supported", 400);
  // The unique active-draft index is required before accepting concurrent upserts.
  // Fail closed if index creation fails instead of silently creating duplicates.
  await OrganizationOnboarding.init();
  const record = await OrganizationOnboarding.findOneAndUpdate(
    { creatorId: user.id, active: true },
    { $set: { organizationName: name, legalName, businessEmail, countryCode, baseCurrency, organizationComplete: true }, $setOnInsert: { creatorId: user.id } },
    { upsert: true, new: true, runValidators: true },
  ).lean();
  return createSuccessResponse(responseFor(record));
});
