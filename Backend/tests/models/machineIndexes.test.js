import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import Machine from "../../models/Machine.js";

test("machine names use a normalized pump-scoped unique key", async () => {
  const machine = new Machine({
    pumpId: new mongoose.Types.ObjectId(),
    name: "  MACHINE   A  ",
    nameKey: "untrusted-key",
  });

  await machine.validate();

  assert.equal(machine.name, "MACHINE A");
  assert.equal(machine.nameKey, "machine a");

  const index = Machine.schema
    .indexes()
    .find(([, options]) => options.name === "uniq_machine_pump_name");
  assert.ok(index);
  assert.equal(index[1].unique, true);
  assert.deepEqual(index[0], {
    pumpId: 1,
    nameKey: 1,
  });
});
