import assert from "node:assert/strict";
import test from "node:test";

import Machine from "../../models/Machine.js";
import Nozzle from "../../models/Nozzle.js";
import mongoose from "mongoose";
import {
  createMachine,
  updateMachine,
} from "../../controllers/machineController.js";

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("creates a machine using the authenticated pump and normalized details", async () => {
  const originalCreate = Machine.create;
  const originalInsertMany = Nozzle.insertMany;
  const originalStartSession = mongoose.startSession;
  const insertedNozzles = [];
  const session = {
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  };
  Machine.create = async ([data]) => [
    { ...data, _id: "machine-1" },
  ];
  Nozzle.insertMany = async (entries) => {
    insertedNozzles.push(...entries);
    return entries;
  };
  mongoose.startSession = async () => session;
  const response = createResponse();

  try {
    await createMachine(
      {
        user: {
          _id: "user-1",
          pumpId: "pump-1",
        },
        body: {
          name: "  Machine   A ",
          machineNumber: " M-1 ",
          nozzles: [
            { nozzleNumber: "1", fuelType: "petrol" },
            { nozzleNumber: "2", fuelType: "diesel" },
          ],
        },
      },
      response
    );

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.machine.pumpId, "pump-1");
    assert.equal(response.body.machine.name, "Machine A");
    assert.equal(response.body.machine.nameKey, "machine a");
    assert.equal(response.body.machine.machineNumber, "M-1");
    assert.equal(insertedNozzles.length, 2);
    assert.equal(insertedNozzles[0].machineId, "machine-1");
    assert.equal(insertedNozzles[0].pumpId, "pump-1");
    assert.equal(insertedNozzles[0].fuelType, "petrol");
    assert.equal(insertedNozzles[1].fuelType, "diesel");
  } finally {
    Machine.create = originalCreate;
    Nozzle.insertMany = originalInsertMany;
    mongoose.startSession = originalStartSession;
  }
});

test("rejects machine creation when the authenticated user has no pump", async () => {
  const originalCreate = Machine.create;
  Machine.create = async () => {
    throw new Error("Machine.create should not be called.");
  };
  const response = createResponse();

  try {
    await createMachine(
      {
        user: { _id: "user-1" },
        body: { name: "Machine A" },
      },
      response
    );

    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
  } finally {
    Machine.create = originalCreate;
  }
});

test("allows a machine to be created before its first nozzle", async () => {
  const originalCreate = Machine.create;
  const originalInsertMany = Nozzle.insertMany;
  const originalStartSession = mongoose.startSession;
  let insertedNozzles = false;
  Machine.create = async ([data]) => [
    { ...data, _id: "machine-2" },
  ];
  Nozzle.insertMany = async () => {
    insertedNozzles = true;
  };
  mongoose.startSession = async () => ({
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  });
  const response = createResponse();

  try {
    await createMachine(
      {
        user: { _id: "user-1", pumpId: "pump-1" },
        body: { name: "Machine B" },
      },
      response
    );

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.machine.name, "Machine B");
    assert.equal(insertedNozzles, false);
  } finally {
    Machine.create = originalCreate;
    Nozzle.insertMany = originalInsertMany;
    mongoose.startSession = originalStartSession;
  }
});

test("rejects duplicate nozzle numbers across MS and HS", async () => {
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => {
    throw new Error("A database session should not be started.");
  };
  const response = createResponse();

  try {
    await createMachine(
      {
        user: { _id: "user-1", pumpId: "pump-1" },
        body: {
          name: "Machine A",
          nozzles: [
            { nozzleNumber: "N1", fuelType: "petrol" },
            { nozzleNumber: " n1 ", fuelType: "diesel" },
          ],
        },
      },
      response
    );

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /duplicated/i);
  } finally {
    mongoose.startSession = originalStartSession;
  }
});

test("updates a machine and its existing and additional nozzles together", async () => {
  const originalStartSession = mongoose.startSession;
  const originalMachineFindOne = Machine.findOne;
  const originalNozzleFind = Nozzle.find;
  const originalNozzleInsertMany = Nozzle.insertMany;
  const originalNozzleUpdateMany = Nozzle.updateMany;
  const machineId = new mongoose.Types.ObjectId();
  const nozzleId = new mongoose.Types.ObjectId();
  const machine = {
    _id: machineId,
    name: "Machine A",
    nameKey: "machine a",
    save: async () => machine,
  };
  const existingNozzle = {
    _id: nozzleId,
    nozzleNumber: "1",
    fuelType: "petrol",
    save: async () => existingNozzle,
  };
  const insertedNozzles = [];
  const session = {
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  };

  mongoose.startSession = async () => session;
  Machine.findOne = () => ({
    session: async () => machine,
  });
  Nozzle.find = () => ({
    session: async () => [existingNozzle],
  });
  Nozzle.insertMany = async (entries) => {
    insertedNozzles.push(...entries);
    return entries;
  };
  Nozzle.updateMany = async () => ({ modifiedCount: 1 });
  const response = createResponse();

  try {
    await updateMachine(
      {
        user: {
          _id: "user-1",
          pumpId: "pump-1",
        },
        params: { id: String(machineId) },
        body: {
          name: "Updated Machine",
          machineNumber: "M-2",
          nozzles: [
            {
              _id: String(nozzleId),
              nozzleNumber: "MS-1",
              fuelType: "petrol",
            },
            {
              nozzleNumber: "HS-1",
              fuelType: "diesel",
            },
          ],
        },
      },
      response
    );

    assert.equal(response.statusCode, 200);
    assert.equal(machine.name, "Updated Machine");
    assert.equal(existingNozzle.nozzleNumber, "MS-1");
    assert.equal(insertedNozzles.length, 1);
    assert.equal(insertedNozzles[0].machineId, machineId);
    assert.equal(insertedNozzles[0].pumpId, "pump-1");
    assert.equal(insertedNozzles[0].fuelType, "diesel");
  } finally {
    mongoose.startSession = originalStartSession;
    Machine.findOne = originalMachineFindOne;
    Nozzle.find = originalNozzleFind;
    Nozzle.insertMany = originalNozzleInsertMany;
    Nozzle.updateMany = originalNozzleUpdateMany;
  }
});

test("rejects an edit that omits an existing nozzle", async () => {
  const originalStartSession = mongoose.startSession;
  const originalMachineFindOne = Machine.findOne;
  const originalNozzleFind = Nozzle.find;
  const machineId = new mongoose.Types.ObjectId();
  const nozzleId = new mongoose.Types.ObjectId();
  const machine = {
    _id: machineId,
    name: "Machine A",
    save: async () => machine,
  };
  const session = {
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  };

  mongoose.startSession = async () => session;
  Machine.findOne = () => ({
    session: async () => machine,
  });
  Nozzle.find = () => ({
    session: async () => [{ _id: nozzleId }],
  });
  const response = createResponse();

  try {
    await updateMachine(
      {
        user: { pumpId: "pump-1" },
        params: { id: String(machineId) },
        body: {
          name: "Machine A",
          nozzles: [
            {
              nozzleNumber: "2",
              fuelType: "petrol",
            },
          ],
        },
      },
      response
    );

    assert.equal(response.statusCode, 409);
    assert.match(response.body.message, /cannot be omitted/i);
  } finally {
    mongoose.startSession = originalStartSession;
    Machine.findOne = originalMachineFindOne;
    Nozzle.find = originalNozzleFind;
  }
});
