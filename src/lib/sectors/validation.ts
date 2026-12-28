import { EMAIL_PATTERN } from "@/lib/validation-email";
import type { FieldDef } from "./types";

export type ValidationResult =
  | { ok: true; value: Record<string, string | number | boolean> }
  | { ok: false; errors: Record<string, string> };

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Date et heure sans fuseau (« AAAA-MM-JJTHH:mm »), lues comme UTC pour comparer sans surprise. */
export function parseDateTime(value: unknown): Date | null {
  if (typeof value !== "string" || !DATE_TIME.test(value)) return null;
  const date = new Date(`${value}:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== value ? null : date;
}

export function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function toDateOnly(value: Date | string | undefined | null): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function isEmpty(value: unknown) {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

/**
 * Valide et nettoie un objet selon une liste de champs. Les clés inconnues sont ignorées (jamais enregistrées).
 * Avec `partial`, seuls les champs présents sont vérifiés (mise à jour).
 */
export function validateFields(defs: readonly FieldDef[], input: unknown, options: { partial?: boolean } = {}): ValidationResult {
  const source = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const value: Record<string, string | number | boolean> = {};
  const errors: Record<string, string> = {};

  for (const def of defs) {
    const raw = source[def.key];
    if (isEmpty(raw)) {
      if (def.required && !options.partial) errors[def.key] = "required";
      if (def.required && options.partial && def.key in source) errors[def.key] = "required";
      continue;
    }
    switch (def.type) {
      case "text":
      case "longtext": {
        if (typeof raw !== "string") { errors[def.key] = "invalid"; break; }
        const text = raw.trim();
        if (text.length > (def.maxLength ?? (def.type === "longtext" ? 4000 : 500))) errors[def.key] = "too_long";
        else value[def.key] = text;
        break;
      }
      case "email": {
        const text = typeof raw === "string" ? raw.trim().toLowerCase() : "";
        if (!text || text.length > 254 || !EMAIL_PATTERN.test(text)) errors[def.key] = "invalid";
        else value[def.key] = text;
        break;
      }
      case "phone": {
        const text = typeof raw === "string" ? raw.trim() : "";
        if (!/^[+\d][\d\s().-]{6,24}$/.test(text)) errors[def.key] = "invalid";
        else value[def.key] = text;
        break;
      }
      case "number":
      case "percent":
      case "money": {
        const number = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
        const min = def.min ?? (def.type === "money" ? 0 : 0);
        const max = def.max ?? (def.type === "percent" ? 1000 : Number.MAX_SAFE_INTEGER);
        if (!Number.isFinite(number)) errors[def.key] = "invalid";
        else if (def.type === "money" && !Number.isSafeInteger(number)) errors[def.key] = "invalid";
        else if (number < min || number > max) errors[def.key] = "out_of_range";
        else value[def.key] = number;
        break;
      }
      case "date": {
        const date = parseDateOnly(raw);
        if (!date) errors[def.key] = "invalid";
        else value[def.key] = toDateOnly(date);
        break;
      }
      case "datetime": {
        const date = parseDateTime(raw);
        if (!date) errors[def.key] = "invalid";
        else value[def.key] = date.toISOString().slice(0, 16);
        break;
      }
      case "boolean": {
        if (typeof raw === "boolean") value[def.key] = raw;
        else if (raw === "true" || raw === "false") value[def.key] = raw === "true";
        else errors[def.key] = "invalid";
        break;
      }
      case "select": {
        if (typeof raw !== "string" || !def.options?.includes(raw)) errors[def.key] = "invalid";
        else value[def.key] = raw;
        break;
      }
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}
