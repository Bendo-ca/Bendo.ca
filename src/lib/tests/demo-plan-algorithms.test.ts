import assert from "node:assert/strict";
import test from "node:test";
import { PROPERTY_SECTORS } from "../platform/catalog";
import { getSectorProfile } from "../sectors/profiles";
import { residentialProfile } from "../sectors/profiles/residential";
import { DEMO_PROPERTY_PREFIX, MONTHLY_CHARGE_SECTORS, buildDemoPlan } from "../sectors/demo-plan";

test("chaque secteur a un plan d'exemple fait uniquement de valeurs permises par son profil", () => {
  for (const sector of PROPERTY_SECTORS) {
    const profile = (sector === "residential" ? residentialProfile : getSectorProfile(sector));
    assert.ok(profile, `profil du secteur ${sector}`);
    const plan = buildDemoPlan(profile);
    assert.equal(plan.sector, sector);
    assert.ok(plan.propertyName.startsWith(DEMO_PROPERTY_PREFIX), `${sector} : nom reconnaissable`);
    assert.ok(plan.propertyName.length <= 160);

    const codes = plan.spaces.map((space) => space.code);
    assert.equal(new Set(codes).size, codes.length, `${sector} : codes d'espace uniques`);
    for (const space of plan.spaces) {
      assert.ok(profile.spaceTypes.some((type) => type.id === space.spaceType), `${sector} : type d'espace ${space.spaceType}`);
      assert.ok(Number.isSafeInteger(space.listRateCents) && space.listRateCents >= 0, `${sector} : tarif en cents entiers`);
      assert.ok(profile.ratePeriods.includes(space.ratePeriod), `${sector} : période du tarif ${space.ratePeriod}`);
    }
    for (const party of plan.parties) assert.ok(profile.partyKinds.some((kind) => kind.id === party.kind), `${sector} : genre d'occupant`);
    assert.ok(plan.parties.every((party) => party.email.endsWith(".invalid")), `${sector} : aucun vrai courriel`);

    assert.ok(plan.agreements.length >= 1, `${sector} : au moins une entente`);
    for (const agreement of plan.agreements) {
      for (const key of Object.keys(agreement.terms ?? {})) assert.ok(profile.agreementFields.some((field) => field.key === key), `${sector} : ${key} est un champ d'entente`);
      assert.ok(agreement.spaceIndex < plan.spaces.length && agreement.partyIndex < plan.parties.length);
      assert.ok(profile.agreementTypes.some((type) => type.id === agreement.agreementType), `${sector} : type d'entente`);
      const status = profile.agreementStatuses.find((candidate) => candidate.id === agreement.status);
      assert.ok(status?.occupying, `${sector} : l'entente d'exemple occupe l'espace`);
      if (profile.agreementRequiresEnd) assert.ok(agreement.endOffsetDays !== undefined && agreement.endOffsetDays > agreement.startOffsetDays, `${sector} : date de fin`);
      assert.ok(Number.isSafeInteger(agreement.rateCents));
    }
    const occupiedSpaces = new Set(plan.agreements.map((agreement) => agreement.spaceIndex));
    assert.equal(occupiedSpaces.size, plan.agreements.length, `${sector} : une seule entente par espace`);
    assert.ok(occupiedSpaces.size < plan.spaces.length, `${sector} : au moins un espace libre`);

    for (const record of plan.records) {
      const definition = profile.records.find((candidate) => candidate.kind === record.kind);
      assert.ok(definition, `${sector} : genre de dossier ${record.kind}`);
      assert.ok(definition.statuses.some((status) => status.id === record.status), `${sector} : statut ${record.status} de ${record.kind}`);
      for (const field of Object.keys(record.dateOffsets)) assert.ok(definition.fields.some((candidate) => candidate.key === field && candidate.type === "date"), `${sector} : ${field} est un champ date`);
      for (const key of Object.keys(record.data)) assert.ok(definition.fields.some((candidate) => candidate.key === key), `${sector} : ${key} est un champ de ${record.kind}`);
    }

    // Les secteurs sans facturation mensuelle automatique reçoivent des frais directs, les autres jamais.
    const monthly = MONTHLY_CHARGE_SECTORS.includes(sector);
    assert.equal(plan.manualCharges.length > 0, !monthly, `${sector} : frais directs seulement sans facturation mensuelle`);
    for (const charge of plan.manualCharges) {
      assert.ok(profile.chargeKinds.some((kind) => kind.id === charge.kind), `${sector} : genre de frais`);
      assert.ok(charge.agreementIndex < plan.agreements.length && Number.isSafeInteger(charge.amountCents) && charge.amountCents > 0);
    }
  }
});

test("le plan est identique à chaque appel (aucun hasard)", () => {
  const profile = getSectorProfile("senior_living");
  assert.ok(profile);
  assert.deepEqual(buildDemoPlan(profile), buildDemoPlan(profile));
});

test("les résidences pour aînés reçoivent des forfaits de services, pour que les frais aient plusieurs lignes", () => {
  const profile = getSectorProfile("senior_living");
  assert.ok(profile);
  const terms = buildDemoPlan(profile).agreements[0].terms as Record<string, unknown>;
  assert.equal(terms.servicePackageCents, 50000);
  assert.equal(terms.mealPlanCents, 40000);
});
