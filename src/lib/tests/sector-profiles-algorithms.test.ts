import assert from "node:assert/strict";
import test from "node:test";
import { PROPERTY_SECTORS } from "@/lib/platform/catalog";
import { ACTION_ACCESS } from "@/lib/sectors/action-access";
import { ENGINE_SECTORS, getSectorProfile, occupyingStatusIds } from "@/lib/sectors/profiles";
import { residentialProfile } from "@/lib/sectors/profiles/residential";
import { RATE_PERIODS, type FieldDef, type SectorProfile } from "@/lib/sectors/types";
import { parseDateOnly, parseDateTime, validateFields } from "@/lib/sectors/validation";

// Le profil résidentiel (derrière son interrupteur) doit respecter les mêmes règles de cohérence que les autres.
const profiles = [...ENGINE_SECTORS.map((sector) => getSectorProfile(sector)!), residentialProfile];

function allFieldLists(profile: SectorProfile): { where: string; fields: readonly FieldDef[] }[] {
  return [
    { where: "property", fields: profile.propertyFields },
    { where: "space", fields: profile.spaceFields },
    { where: "party", fields: profile.partyFields },
    { where: "agreement", fields: profile.agreementFields },
    ...profile.records.map((record) => ({ where: `record:${record.kind}`, fields: record.fields })),
  ];
}

test("les sept secteurs hors résidentiel ont un profil, le résidentiel garde ses écrans d'origine", () => {
  assert.equal(ENGINE_SECTORS.length, PROPERTY_SECTORS.length - 1);
  assert.equal(getSectorProfile("residential"), undefined);
  assert.equal(getSectorProfile("nimportequoi"), undefined);
  for (const sector of ENGINE_SECTORS) assert.equal(getSectorProfile(sector)?.sector, sector);
});

test("chaque profil est cohérent : libellés bilingues, identifiants uniques, listes non vides", () => {
  for (const profile of profiles) {
    const name = `${profile.sector}`;
    for (const label of [profile.name, profile.tagline, ...Object.values(profile.terms)]) {
      assert.ok(label.fr.trim() && label.en.trim(), `${name}: libellé vide`);
    }
    for (const list of [profile.spaceTypes, profile.partyKinds, profile.agreementTypes, profile.agreementStatuses, profile.chargeKinds]) {
      assert.ok(list.length > 0, `${name}: liste vide`);
      assert.equal(new Set(list.map((item) => item.id)).size, list.length, `${name}: identifiants en double`);
      for (const item of list) assert.ok(item.label.fr.trim() && item.label.en.trim(), `${name}/${item.id}: libellé vide`);
    }
    assert.ok(profile.ratePeriods.includes(profile.defaultRatePeriod), `${name}: période par défaut absente`);
    for (const period of profile.ratePeriods) assert.ok((RATE_PERIODS as readonly string[]).includes(period));
    assert.ok(occupyingStatusIds(profile).length > 0, `${name}: aucun statut ne marque l'occupation`);
    assert.ok(profile.agreementStatuses.some((status) => !status.terminal), `${name}: tous les statuts sont finaux`);
  }
});

test("les champs sont bien formés : clés uniques, libellés bilingues, listes de choix valides", () => {
  for (const profile of profiles) {
    for (const { where, fields } of allFieldLists(profile)) {
      const keys = fields.map((field) => field.key);
      assert.equal(new Set(keys).size, keys.length, `${profile.sector}/${where}: clé en double`);
      for (const field of fields) {
        assert.match(field.key, /^[a-zA-Z][a-zA-Z0-9]*$/, `${profile.sector}/${where}/${field.key}`);
        assert.ok(field.label.fr.trim() && field.label.en.trim(), `${profile.sector}/${where}/${field.key}: libellé`);
        if (field.type === "select") assert.ok(field.options && field.options.length > 0, `${profile.sector}/${where}/${field.key}: options`);
      }
    }
  }
});

test("les types d'enregistrements ont des statuts, une date valide et des champs de titre existants", () => {
  for (const profile of profiles) {
    const kinds = profile.records.map((record) => record.kind);
    assert.equal(new Set(kinds).size, kinds.length, `${profile.sector}: types en double`);
    for (const record of profile.records) {
      assert.ok(record.statuses.length > 0, `${profile.sector}/${record.kind}: aucun statut`);
      const keys = record.fields.map((field) => field.key);
      if (record.dateField) assert.ok(keys.includes(record.dateField), `${profile.sector}/${record.kind}: champ de date inconnu`);
      for (const key of record.titleFields ?? []) assert.ok(keys.includes(key), `${profile.sector}/${record.kind}: champ de titre inconnu`);
      if (!record.titleFields) assert.ok(record.label.fr && record.label.en);
    }
    const actions = profile.actions.map((action) => action.id);
    assert.equal(new Set(actions).size, actions.length, `${profile.sector}: actions en double`);
  }
});

test("copropriété : la quote-part est obligatoire ; hôtellerie : les séjours exigent une date de fin", () => {
  assert.equal(getSectorProfile("condominiums")!.spaceFields.find((field) => field.key === "ownershipSharePercent")?.required, true);
  assert.equal(getSectorProfile("hospitality")!.agreementRequiresEnd, true);
  assert.equal(getSectorProfile("hospitality")!.defaultRatePeriod, "night");
  assert.equal(getSectorProfile("student_housing")!.capacityIsBeds, true);
});

test("la validation exige, convertit et nettoie : les clés inconnues ne sont jamais enregistrées", () => {
  const defs: FieldDef[] = [
    { key: "name", type: "text", label: { fr: "Nom", en: "Name" }, required: true, maxLength: 5 },
    { key: "rent", type: "money", label: { fr: "Loyer", en: "Rent" } },
    { key: "share", type: "percent", label: { fr: "Part", en: "Share" }, max: 100 },
    { key: "since", type: "date", label: { fr: "Depuis", en: "Since" } },
    { key: "at", type: "datetime", label: { fr: "Heure", en: "At" } },
    { key: "ok", type: "boolean", label: { fr: "Ok", en: "Ok" } },
    { key: "kind", type: "select", label: { fr: "Genre", en: "Kind" }, options: ["a", "b"] },
    { key: "mail", type: "email", label: { fr: "Courriel", en: "Email" } },
    { key: "tel", type: "phone", label: { fr: "Téléphone", en: "Phone" } },
  ];
  const good = validateFields(defs, { name: " Abc ", rent: "12000", share: 12.5, since: "2026-02-28", at: "2026-06-01T09:30", ok: "true", kind: "a", mail: "A@B.ca", tel: "514-555-0100", injected: "x", $where: "1" });
  assert.deepEqual(good, { ok: true, value: { name: "Abc", rent: 12000, share: 12.5, since: "2026-02-28", at: "2026-06-01T09:30", ok: true, kind: "a", mail: "a@b.ca", tel: "514-555-0100" } });

  const bad = validateFields(defs, { rent: 12.5, share: 101, since: "2026-02-30", at: "2026-06-01 09:30", ok: "yes", kind: "c", mail: "nope", tel: "abc" });
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.deepEqual(Object.keys(bad.errors).sort(), ["at", "kind", "mail", "name", "ok", "rent", "share", "since", "tel"]);
    assert.equal(bad.errors.name, "required");
    assert.equal(bad.errors.share, "out_of_range");
  }
  assert.equal(validateFields(defs, { name: "Trop long" }).ok, false);
  assert.equal(validateFields(defs, { rent: -1, name: "a" }).ok, false);
  assert.equal(validateFields(defs, { rent: 1e20, name: "a" }).ok, false);
  assert.equal(validateFields(defs, null).ok, false);
  assert.deepEqual(validateFields(defs, { rent: 5 }, { partial: true }), { ok: true, value: { rent: 5 } });
  assert.equal(validateFields(defs, { name: "" }, { partial: true }).ok, false);
});

test("les dates doivent exister réellement", () => {
  assert.ok(parseDateOnly("2028-02-29"));
  assert.equal(parseDateOnly("2027-02-29"), null);
  assert.equal(parseDateOnly("2026-13-01"), null);
  assert.equal(parseDateOnly(20260101), null);
  assert.ok(parseDateTime("2026-06-01T23:59"));
  assert.equal(parseDateTime("2026-06-01T24:00"), null);
});

test("chaque outil déclaré par un profil a une règle d'accès, et rien n'est déclaré en trop", () => {
  const declared = new Set(profiles.flatMap((profile) => profile.actions.map((action) => action.id)));
  for (const id of declared) assert.ok(ACTION_ACCESS[id], `règle d'accès manquante pour ${id}`);
  for (const id of Object.keys(ACTION_ACCESS)) assert.ok(declared.has(id), `règle d'accès sans outil : ${id}`);
});
