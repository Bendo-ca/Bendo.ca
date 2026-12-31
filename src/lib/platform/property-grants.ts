export const PROPERTY_ROLES = [
  "property_owner",
  "tenant",
  "contractor",
  "maintenance_technician",
  "participant",
] as const;
export type PropertyRole = (typeof PROPERTY_ROLES)[number];

export function isPropertyRole(value: unknown): value is PropertyRole {
  return (
    typeof value === "string" &&
    (PROPERTY_ROLES as readonly string[]).includes(value)
  );
}

// No implicit wildcard, organization membership or platform inheritance.
export function propertyGrantKey(
  organizationId: string,
  propertyId: string,
  userId: string,
) {
  if (
    ![organizationId, propertyId].every(
      (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id),
    ) ||
    typeof userId !== "string" ||
    !userId.trim() ||
    userId.length > 128
  )
    return null;
  return JSON.stringify([
    organizationId.toLowerCase(),
    propertyId.toLowerCase(),
    userId,
  ]);
}
