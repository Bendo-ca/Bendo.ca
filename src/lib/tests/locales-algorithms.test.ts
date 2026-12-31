import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.join(process.cwd(), "src", "locales");

test("chaque clé de traduction existe en français ET en anglais", () => {
  const missing: string[] = [];
  for (const name of fs.readdirSync(path.join(ROOT, "en")).filter((file) => file.endsWith(".json"))) {
    const english = JSON.parse(fs.readFileSync(path.join(ROOT, "en", name), "utf8")) as Record<string, unknown>;
    const frenchPath = path.join(ROOT, "fr", name);
    const french = fs.existsSync(frenchPath) ? (JSON.parse(fs.readFileSync(frenchPath, "utf8")) as Record<string, unknown>) : {};
    for (const key of Object.keys(english)) if (!(key in french)) missing.push(`fr/${name} : ${key}`);
    for (const key of Object.keys(french)) if (!(key in english)) missing.push(`en/${name} : ${key}`);
  }
  assert.deepEqual(missing, []);
});
