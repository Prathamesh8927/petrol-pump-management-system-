import assert from "node:assert/strict";
import test from "node:test";

import Nozzle from "../../models/Nozzle.js";
import {
  reconcileNozzleIndexes,
} from "../../services/nozzleIndexMigration.js";

const machineScopedNozzleIndex = Nozzle.schema
  .indexes()
  .find(([, options]) => options.name === "uniq_nozzle_machine_number");

const createCollection = (indexes) => {
  const state = {
    indexes: indexes.map((index) => ({
      ...index,
      key: { ...index.key },
    })),
    creates: 0,
    drops: [],
  };
  const collection = {
    async indexes() {
      return state.indexes;
    },
    async createIndex(key, options) {
      state.creates += 1;
      state.indexes.push({
        ...options,
        key: { ...key },
      });
      return options.name;
    },
    async dropIndex(name) {
      state.drops.push(name);
      state.indexes = state.indexes.filter(
        (index) => index.name !== name
      );
    },
  };
  return { collection, state };
};

test("replaces only the obsolete pump-wide index and is idempotent", async () => {
  const { collection, state } = createCollection([
    {
      name: "_id_",
      key: { _id: 1 },
      unique: true,
    },
    {
      name: "uniq_nozzle_pump_number",
      key: { pumpId: 1, nozzleNumber: 1 },
      unique: true,
    },
    {
      name: "idx_nozzle_pump_status",
      key: { pumpId: 1, status: 1 },
    },
  ]);

  const firstRun = await reconcileNozzleIndexes(
    collection,
    machineScopedNozzleIndex
  );
  assert.equal(firstRun.created, true);
  assert.deepEqual(firstRun.dropped, ["uniq_nozzle_pump_number"]);
  assert.equal(state.creates, 1);
  assert.deepEqual(
    state.indexes.map((index) => index.name).sort(),
    ["_id_", "idx_nozzle_pump_status", "uniq_nozzle_machine_number"]
  );

  const secondRun = await reconcileNozzleIndexes(
    collection,
    machineScopedNozzleIndex
  );
  assert.equal(secondRun.created, false);
  assert.deepEqual(secondRun.dropped, []);
  assert.equal(state.creates, 1);
});

test("reuses a full machine-scoped unique index and removes the obsolete index", async () => {
  const { collection, state } = createCollection([
    {
      name: "uniq_nozzle_machine_number",
      key: {
        pumpId: 1,
        machineId: 1,
        nozzleNumber: 1,
      },
      unique: true,
    },
    {
      name: "uniq_nozzle_pump_number",
      key: { pumpId: 1, nozzleNumber: 1 },
      unique: true,
    },
  ]);

  const result = await reconcileNozzleIndexes(
    collection,
    machineScopedNozzleIndex
  );

  assert.equal(result.created, false);
  assert.deepEqual(result.dropped, ["uniq_nozzle_pump_number"]);
  assert.equal(state.creates, 0);
  assert.equal(
    state.indexes.some(
      (index) => index.name === "uniq_nozzle_pump_number"
    ),
    false
  );
});

test("does not drop the old index if creating the replacement fails", async () => {
  const { collection, state } = createCollection([
    {
      name: "uniq_nozzle_pump_number",
      key: { pumpId: 1, nozzleNumber: 1 },
      unique: true,
    },
  ]);
  collection.createIndex = async () => {
    throw new Error("Duplicate nozzle records prevent index creation.");
  };

  await assert.rejects(
    reconcileNozzleIndexes(collection, machineScopedNozzleIndex),
    /Duplicate nozzle records/
  );
  assert.deepEqual(state.drops, []);
  assert.equal(
    state.indexes[0].name,
    "uniq_nozzle_pump_number"
  );
});

test("preserves unrelated and incompatible indexes for manual review", async () => {
  const { collection, state } = createCollection([
    {
      name: "custom_machine_nozzle_index",
      key: { pumpId: 1, machineId: 1, nozzleNumber: 1 },
      unique: false,
    },
    {
      name: "uniq_nozzle_pump_number",
      key: { pumpId: 1, nozzleNumber: 1 },
      unique: true,
    },
  ]);

  await assert.rejects(
    reconcileNozzleIndexes(collection, machineScopedNozzleIndex),
    /incompatible options/
  );
  assert.deepEqual(state.drops, []);
  assert.equal(state.creates, 0);
});
