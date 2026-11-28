import assert from "node:assert/strict";
import test from "node:test";

import Nozzle from "../../models/Nozzle.js";

test("nozzle numbers are unique within a machine, not across a pump", () => {
  const indexes = Nozzle.schema.indexes();
  const machineScopedIndex = indexes.find(
    ([keys, options]) =>
      options.name === "uniq_nozzle_machine_number" &&
      keys.pumpId === 1 &&
      keys.machineId === 1 &&
      keys.nozzleNumber === 1
  );
  const pumpWideUniqueIndex = indexes.find(
    ([keys, options]) =>
      options.unique === true &&
      keys.pumpId === 1 &&
      keys.nozzleNumber === 1 &&
      keys.machineId === undefined
  );

  assert.ok(machineScopedIndex);
  assert.equal(machineScopedIndex[1].unique, true);
  assert.deepEqual(machineScopedIndex[1].partialFilterExpression, {
    machineId: {
      $type: "objectId",
    },
  });
  assert.equal(pumpWideUniqueIndex, undefined);
});
