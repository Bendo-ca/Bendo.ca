import assert from "node:assert/strict";
import { client, origin } from "./hq-test-client.mjs";
const password = process.env.HQ_TEST_PASSWORD;
assert.ok(password);
const manager = client(),
  member = client(),
  participant = client();
for (const [request, name] of [
  [manager, "manager"],
  [member, "orgmanager"],
  [participant, "tenant"],
]) {
  assert.equal(
    (
      await request("/api/auth/sign-in/email", {
        email: name + "@e2e.example",
        password,
      })
    ).status,
    200,
    name,
  );
}
const spaces = {
  residential: "studio",
  commercial: "office",
  industrial: "warehouse",
  condominiums: "residential_unit",
  senior_living: "studio",
  student_housing: "single_room",
  self_storage: "locker",
  hospitality: "standard",
};
for (const [sector, spaceType] of Object.entries(spaces)) {
  const base = "/api/sectors/" + sector;
  const workspace = await manager("/api/workspace", {
    action: "create",
    name: "Test " + sector,
    sectors: [sector],
  });
  assert.equal(workspace.status, 201, sector);
  const { organizationId } = workspace.data;
  const ids = [];
  for (const name of ["North", "South"]) {
    const building = await manager(base + "/properties", { name });
    assert.equal(building.status, 201, sector + " building " + building.status);
    const propertyId = building.data.id;
    ids.push(propertyId);
    const space = await manager(base + "/spaces", {
      propertyId,
      spaceType,
      attributes:
        sector === "condominiums" ? { ownershipSharePercent: 100 } : {},
      code: "101",
    });
    assert.equal(space.status, 201, sector + " space " + space.status);
    assert.equal(
      (
        await manager(
          base + "/spaces/" + space.data.id,
          { code: "102" },
          origin,
          "PATCH",
        )
      ).status,
      200,
    );
  }
  const [north, south] = ids;
  assert.equal(
    (
      await manager("/api/workspace", {
        action: "add-member",
        organizationId,
        email: "orgmanager@e2e.example",
        role: "employee",
        assignedPropertyIds: [north],
        sectors: [sector],
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await member("/api/workspace", {
        action: "select",
        organizationId,
        sector,
      })
    ).status,
    200,
  );
  assert.equal(
    (await member(base + "/spaces?propertyId=" + north)).data?.length,
    1,
    sector,
  );
  assert.equal(
    (await member(base + "/spaces?propertyId=" + south)).data?.length,
    0,
    sector,
  );
  assert.equal((await member(base + "/properties/" + south)).status, 404);
  assert.equal(
    (
      await member(
        base + "/properties/" + north,
        { name: "Blocked" },
        origin,
        "PATCH",
      )
    ).status,
    403,
  );
  const grant = (role) =>
    manager(
      "/api/property-access",
      { organizationId, propertyId: north, userId: "fixture_tenant", role },
      origin,
      "PUT",
    );
  const read = (id) =>
    participant(
      "/api/property-access?" +
        new URLSearchParams({ organizationId, propertyId: id }),
    );
  assert.equal((await grant("property_owner")).status, 204);
  assert.equal((await read(north)).data.spaces, 1);
  assert.equal((await read(south)).status, 403);
  assert.equal((await grant(null)).status, 204);
  assert.equal((await read(north)).status, 403);
  console.log(sector, "passed");
}
