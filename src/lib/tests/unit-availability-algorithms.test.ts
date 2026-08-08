import assert from "node:assert/strict";
import test from "node:test";
import { unitReservationKey } from "@/lib/leases/unit-availability";

test("unit reservations are scoped by property and embedded unit", () => {
  assert.equal(unitReservationKey("property-1", "unit-1"), "property-1:unit-1");
  assert.notEqual(
    unitReservationKey("property-1", "unit-1"),
    unitReservationKey("property-2", "unit-1")
  );
});
