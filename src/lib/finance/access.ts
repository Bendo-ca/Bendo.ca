import { Types } from "mongoose";
import { Property } from "@/models";
import type { AuthenticatedAccessUser } from "@/lib/api-utils";

export const SINGLE_COMPANY_KEY = "bendo";

function userObjectId(user: AuthenticatedAccessUser): Types.ObjectId | null {
  return Types.ObjectId.isValid(user.id) ? new Types.ObjectId(user.id) : null;
}

export async function getAuthorizedPropertyIds(
  user: AuthenticatedAccessUser,
): Promise<Types.ObjectId[]> {
  const query: Record<string, unknown> = { deletedAt: null };
  if (!user.isAdmin) {
    const id = userObjectId(user);
    if (!id) return [];
    query.$or = [{ ownerId: id }, { managerId: id }];
  }
  const properties = await Property.find(query).select("_id").lean();
  return properties.map((property) => property._id);
}

export async function resolvePropertyScope(
  user: AuthenticatedAccessUser,
  requestedPropertyIds?: string[],
): Promise<Types.ObjectId[]> {
  const allowed = await getAuthorizedPropertyIds(user);
  if (!requestedPropertyIds?.length) return allowed;

  const requested = requestedPropertyIds.filter(Types.ObjectId.isValid);
  if (requested.length !== requestedPropertyIds.length) {
    throw Object.assign(new Error("Invalid property selection"), { statusCode: 400 });
  }
  const allowedSet = new Set(allowed.map(String));
  if (requested.some((id) => !allowedSet.has(id))) {
    throw Object.assign(new Error("Property access denied"), { statusCode: 403 });
  }
  return requested.map((id) => new Types.ObjectId(id));
}

export async function requirePropertyAccess(
  user: AuthenticatedAccessUser,
  propertyId: string,
): Promise<Types.ObjectId> {
  const [resolved] = await resolvePropertyScope(user, [propertyId]);
  if (!resolved) {
    throw Object.assign(new Error("Property not found"), { statusCode: 404 });
  }
  return resolved;
}
