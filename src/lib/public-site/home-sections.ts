import { defaultSections } from "./home-defaults";

export type HomeSections = typeof defaultSections;
export type SectionId = keyof HomeSections;
export const sectionIds = Object.keys(defaultSections) as SectionId[];
export type SectionCopy = {
  [K in SectionId]: HomeSections[K]["en"] & HomeSections[K]["shared"];
};

export function localizeSections(
  sections: HomeSections,
  fr: boolean,
): SectionCopy {
  return Object.fromEntries(
    sectionIds.map((id) => [
      id,
      {
        ...sections[id][fr ? "fr" : "en"],
        ...sections[id].shared,
      },
    ]),
  ) as SectionCopy;
}

export function validField(key: string, value: string, shared: boolean) {
  if (!value.trim() || value.length > 2000) return false;
  if (!shared) return true;
  if (key.endsWith("Levels")) return /^[ynbaspe]{3}$/.test(value);
  if (key.endsWith("Image"))
    return /^\/(?!\/)(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpe?g|avif|gif)$/i.test(
      value,
    );
  if (key.endsWith("Path")) return /^\/(?!\/)[a-zA-Z0-9_/#?&=.-]*$/.test(value);
  if (key.endsWith("Name")) return value.length <= 40;
  if (key.endsWith("Series")) {
    const points = value.split(",");
    return (
      points.length === 6 &&
      points.every((n) => /^\d{1,10}$/.test(n.trim()) && Number(n) > 0)
    );
  }
  if (key.endsWith("CAD")) return /^\d{1,6}(\.\d{1,2})?$/.test(value);
  if (key.endsWith("Percent"))
    return /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100;
  if (key === "defaultRent")
    return (
      /^\d+$/.test(value) &&
      Number(value) >= 400 &&
      Number(value) <= 5000 &&
      Number(value) % 100 === 0
    );
  return (
    /^\d{1,8}$/.test(value) && (key !== "defaultUnits" || Number(value) > 0)
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Rebuild only known fields. Older or malformed settings fall back field by field.
// The API also uses the same traversal in strict mode before merging a patch.
export function resolveSections(
  raw: unknown,
  issue?: (path: string) => void,
): HomeSections {
  const result = structuredClone(defaultSections);
  if (!record(raw)) {
    if (raw !== undefined) issue?.("sections");
    return result;
  }
  for (const [id, section] of Object.entries(raw)) {
    if (!Object.hasOwn(result, id) || !record(section)) {
      issue?.(id);
      continue;
    }
    const target = result[id as SectionId];
    for (const [group, fields] of Object.entries(section)) {
      if (group === "enabled" && typeof fields === "boolean") {
        target.enabled = fields;
        continue;
      }
      if (
        (group !== "en" && group !== "fr" && group !== "shared") ||
        !record(fields)
      ) {
        issue?.(id + "." + group);
        continue;
      }
      const dest: Record<string, string> = target[group];
      for (const [key, value] of Object.entries(fields)) {
        if (
          !Object.hasOwn(dest, key) ||
          typeof value !== "string" ||
          !validField(key, value.trim(), group === "shared")
        ) {
          issue?.([id, group, key].join("."));
          continue;
        }
        dest[key] = value.trim();
      }
    }
  }
  return result;
}
