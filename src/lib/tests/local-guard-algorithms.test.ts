import assert from "node:assert/strict";
import test from "node:test";
import { isLocalAppUrl } from "@/lib/platform/local-guard";

test("seules les adresses de la machine locale sont acceptées", () => {
  for (const ok of ["http://localhost:3000", "http://127.0.0.1:3000/", "https://app.localhost", "http://[::1]:3000", "HTTP://LOCALHOST:3000"]) assert.equal(isLocalAppUrl(ok), true, ok);
});

test("un vrai domaine, une adresse trompeuse ou une valeur vide sont refusés", () => {
  for (const bad of ["https://bendo.ca", "https://localhost.evil.com", "https://evil.com/localhost", "http://127.0.0.1.evil.com", "http://localhost@evil.com", "", undefined, null, "pas une adresse"]) assert.equal(isLocalAppUrl(bad as string), false, String(bad));
});
