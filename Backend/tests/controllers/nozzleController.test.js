import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import Machine from "../../models/Machine.js";
import Nozzle from "../../models/Nozzle.js";
import NozzleReading from "../../models/NozzleReading.js";
import Employee from "../../models/Employee.js";
import FuelPrice from "../../models/FuelPrice.js";
import FuelStock from "../../models/FuelStock.js";
import Sale from "../../models/Sale.js";
import {
  addNozzle,
  addNozzleReading,
  getNozzles,
  getNozzleReadings,
  updateNozzleReading,
} from "../../controllers/nozzleController.js";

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

const queryResult = (result) => ({
  session() {
    return this;
  },
  select: async () => result,
});

const queryList = (result) => ({
  session() {
    return this;
  },
  select() {
    return this;
  },
  lean: async () => result,
});

test("rejects an invalid reading date when updating a nozzle reading", async () => {
  const response = createResponse();

  await updateNozzleReading(
    {
      user: {
        _id: new mongoose.Types.ObjectId().toString(),
        pumpId: "pump-1",
      },
      params: {
        id: new mongoose.Types.ObjectId().toString(),
      },
      body: {
        readingDate: "2026-02-31",
      },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(
    response.body.message,
    "Invalid reading date. Use YYYY-MM-DD format."
  );
});

const withModelMocks = async (mocks, callback) => {
  const originals = {
    startSession: mongoose.startSession,
    machineFindOne: Machine.findOne,
    machineCreate: Machine.create,
    nozzleFind: Nozzle.find,
    nozzleFindOne: Nozzle.findOne,
    nozzleCreate: Nozzle.create,
  };
  const session = {
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  };

  mongoose.startSession = async () => session;
  Object.assign(Machine, {
    findOne: mocks.machineFindOne,
    create: mocks.machineCreate,
  });
  Object.assign(Nozzle, {
    find: mocks.nozzleFind,
    findOne: mocks.nozzleFindOne,
    create: mocks.nozzleCreate,
  });

  try {
    await callback(session);
  } finally {
    mongoose.startSession = originals.startSession;
    Machine.findOne = originals.machineFindOne;
    Machine.create = originals.machineCreate;
    Nozzle.find = originals.nozzleFind;
    Nozzle.findOne = originals.nozzleFindOne;
    Nozzle.create = originals.nozzleCreate;
  }
};

test("reuses a case-insensitive machine name and generates the next fuel nozzle number", async () => {
  const machineId = "507f1f77bcf86cd799439011";
  const machine = { _id: machineId, name: "Machine A" };
  const savedNozzles = [];
  let machineQuery;
  let machineCreated = false;

  await withModelMocks(
    {
      machineFindOne: (query) => {
        machineQuery = query;
        return queryResult(machine);
      },
      machineCreate: async () => {
        machineCreated = true;
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: () =>
        queryList([
          { nozzleNumber: "MS-1" },
          { nozzleNumber: "HS-1" },
          { nozzleNumber: "MS-2" },
        ]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([nozzle]) => {
        savedNozzles.push(nozzle);
        return [nozzle];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "  MACHINE   A ",
            fuelType: "petrol",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
      assert.equal(response.body.nozzle.nozzleNumber, "MS-3");
      assert.equal(response.body.nozzle.machineId, machineId);
      assert.equal(response.body.nozzle.pumpId, "pump-1");
      assert.equal(response.body.nozzle.fuelType, "petrol");
    }
  );

  assert.equal(machineQuery.nameKey, "machine a");
  assert.equal(machineQuery.pumpId, "pump-1");
  assert.equal(machineCreated, false);
  assert.equal(savedNozzles.length, 1);
});

test("creates a machine and its first nozzle in the same transaction", async () => {
  const machineId = "507f1f77bcf86cd799439012";
  let machineDocument = null;
  let savedNozzle = null;

  await withModelMocks(
    {
      machineFindOne: () => queryResult(null),
      machineCreate: async ([data], options) => {
        machineDocument = { ...data, _id: machineId };
        assert.ok(options.session);
        return [machineDocument];
      },
      nozzleFind: () => queryList([]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([data], options) => {
        savedNozzle = { ...data, _id: "nozzle-1" };
        assert.ok(options.session);
        return [savedNozzle];
      },
    },
    async (session) => {
      const response = createResponse();
      await addNozzle(
        {
          user: { _id: "user-1", pumpId: "pump-1" },
          body: {
            machineName: "Machine B",
            fuelType: "diesel",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
      assert.equal(response.body.nozzle, savedNozzle);
      assert.ok(session);
    }
  );

  assert.equal(machineDocument.name, "Machine B");
  assert.equal(machineDocument.nameKey, "machine b");
  assert.equal(machineDocument.pumpId, "pump-1");
  assert.equal(savedNozzle.machineId, machineId);
  assert.equal(savedNozzle.pumpId, "pump-1");
  assert.equal(savedNozzle.nozzleNumber, "HS-1");
  assert.equal(savedNozzle.fuelType, "diesel");
});

test("adds MS and HS to two independent machines and isolates the same name by pump", async () => {
  const machines = [];
  const nozzles = [];
  let nextId = 1;

  await withModelMocks(
    {
      machineFindOne: (query) =>
        queryResult(
          machines.find(
            (machine) =>
              String(machine.pumpId) === String(query.pumpId) &&
              machine.nameKey === query.nameKey
          ) || null
        ),
      machineCreate: async ([data]) => {
        const machine = {
          ...data,
          _id: new mongoose.Types.ObjectId().toString(),
        };
        machines.push(machine);
        return [machine];
      },
      nozzleFind: (query) =>
        queryList(
          nozzles.filter(
            (nozzle) =>
              String(nozzle.pumpId) === String(query.pumpId) &&
              String(nozzle.machineId) === String(query.machineId)
          )
        ),
      nozzleFindOne: (query) =>
        queryResult(
          nozzles.find(
            (nozzle) =>
              String(nozzle.pumpId) === String(query.pumpId) &&
              String(nozzle.machineId) === String(query.machineId) &&
              nozzle.nozzleNumber === query.nozzleNumber
          ) || null
        ),
      nozzleCreate: async ([data]) => {
        const nozzle = {
          ...data,
          _id: `nozzle-${nextId++}`,
        };
        nozzles.push(nozzle);
        return [nozzle];
      },
    },
    async () => {
      const save = async (pumpId, machineName, fuelType, nozzleNumber) => {
        const response = createResponse();
        await addNozzle(
          {
            user: { pumpId },
            body: {
              machineName,
              fuelType,
              ...(nozzleNumber ? { nozzleNumber } : {}),
            },
          },
          response
        );
        return response;
      };

      const machine1Ms = await save("pump-1", "Machine 1", "petrol");
      const machine1Hs = await save("pump-1", "machine 1", "diesel");
      const machine2Ms = await save("pump-1", "Machine 2", "petrol");
      const machine2Hs = await save("pump-1", "Machine 2", "diesel");
      const sameNameOtherPump = await save("pump-2", "Machine 1", "petrol");
      const duplicate = await save(
        "pump-1",
        "Machine 1",
        "petrol",
        "MS-1"
      );

      for (const response of [
        machine1Ms,
        machine1Hs,
        machine2Ms,
        machine2Hs,
        sameNameOtherPump,
      ]) {
        assert.equal(response.statusCode, 201);
      }
      assert.equal(duplicate.statusCode, 409);

      assert.equal(machine1Hs.body.nozzle.machineId, machine1Ms.body.nozzle.machineId);
      assert.equal(machine2Hs.body.nozzle.machineId, machine2Ms.body.nozzle.machineId);
      assert.notEqual(machine1Ms.body.nozzle.machineId, machine2Ms.body.nozzle.machineId);
      assert.notEqual(
        machine1Ms.body.nozzle.machineId,
        sameNameOtherPump.body.nozzle.machineId
      );
      assert.equal(machine1Ms.body.nozzle.nozzleNumber, "MS-1");
      assert.equal(machine1Hs.body.nozzle.nozzleNumber, "HS-1");
      assert.equal(machine2Ms.body.nozzle.nozzleNumber, "MS-1");
      assert.equal(machine2Hs.body.nozzle.nozzleNumber, "HS-1");
    }
  );

  assert.equal(machines.length, 3);
  assert.equal(nozzles.length, 5);
});

test("retries a concurrent machine-name collision and reuses the created machine", async () => {
  const machine = {
    _id: "507f1f77bcf86cd799439014",
    name: "Machine C",
  };
  let lookups = 0;
  let machineCreates = 0;
  let savedNozzle = null;

  await withModelMocks(
    {
      machineFindOne: () => {
        lookups += 1;
        return queryResult(lookups === 1 ? null : machine);
      },
      machineCreate: async () => {
        machineCreates += 1;
        const error = new Error("duplicate machine key");
        error.code = 11000;
        error.keyPattern = { pumpId: 1, nameKey: 1 };
        throw error;
      },
      nozzleFind: () => queryList([]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([data]) => {
        savedNozzle = data;
        return [data];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "machine c",
            fuelType: "diesel",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
    }
  );

  assert.equal(machineCreates, 1);
  assert.equal(lookups, 2);
  assert.equal(savedNozzle.machineId, machine._id);
  assert.equal(savedNozzle.name, machine.name);
});

test("adds HS to an existing machine that already has an MS nozzle", async () => {
  const machine = {
    _id: "507f1f77bcf86cd799439017",
    name: "Machine G",
  };
  const savedNozzles = [
    {
      machineId: machine._id,
      nozzleNumber: "MS-1",
      fuelType: "petrol",
    },
  ];

  await withModelMocks(
    {
      machineFindOne: () => queryResult(machine),
      machineCreate: async () => {
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: () => queryList(savedNozzles),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([data]) => {
        savedNozzles.push(data);
        return [data];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "Machine G",
            fuelType: "diesel",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
    }
  );

  assert.equal(savedNozzles.length, 2);
  assert.deepEqual(
    savedNozzles.map(({ fuelType }) => fuelType).sort(),
    ["diesel", "petrol"]
  );
  assert.equal(savedNozzles[1].machineId, machine._id);
  assert.equal(savedNozzles[1].nozzleNumber, "HS-1");
});

test("allows another physical nozzle of the same fuel type with a unique number", async () => {
  const machine = {
    _id: "507f1f77bcf86cd799439013",
    name: "Machine D",
  };
  let savedNozzle = null;

  await withModelMocks(
    {
      machineFindOne: () => queryResult(machine),
      machineCreate: async () => {
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: () => queryList([{ nozzleNumber: "MS-1" }]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([data]) => {
        savedNozzle = data;
        return [data];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "Machine D",
            fuelType: "petrol",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
    }
  );

  assert.equal(savedNozzle.nozzleNumber, "MS-2");
  assert.equal(savedNozzle.machineId, machine._id);
});

test("rejects a duplicate nozzle number on the same machine", async () => {
  let nozzleCreated = false;

  await withModelMocks(
    {
      machineFindOne: () =>
        queryResult({
          _id: "507f1f77bcf86cd799439015",
          name: "Machine E",
        }),
      machineCreate: async () => {
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: () => queryList([]),
      nozzleFindOne: () => queryResult({ _id: "existing-nozzle" }),
      nozzleCreate: async () => {
        nozzleCreated = true;
        return [];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "Machine E",
            fuelType: "petrol",
            nozzleNumber: "MS-1",
          },
        },
        response
      );

      assert.equal(response.statusCode, 409);
      assert.match(response.body.message, /nozzle number already exists/i);
    }
  );

  assert.equal(nozzleCreated, false);
});

test("does not allow a nozzle to use a machine from another pump", async () => {
  let nozzleCreated = false;
  let machineQuery;

  await withModelMocks(
    {
      machineFindOne: (query) => {
        machineQuery = query;
        return queryResult(null);
      },
      machineCreate: async () => {
        throw new Error("A foreign machine must not be recreated.");
      },
      nozzleFind: () => queryList([]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async () => {
        nozzleCreated = true;
        return [];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-2" },
          body: {
            machineId: "507f1f77bcf86cd799439018",
            fuelType: "diesel",
          },
        },
        response
      );

      assert.equal(response.statusCode, 404);
      assert.equal(response.body.message, "Machine not found.");
    }
  );

  assert.equal(machineQuery.pumpId, "pump-2");
  assert.equal(nozzleCreated, false);
});

test("identifies the obsolete pump-wide unique index instead of misreporting a duplicate", async () => {
  await withModelMocks(
    {
      machineFindOne: () =>
        queryResult({
          _id: "507f1f77bcf86cd799439019",
          name: "Machine H",
        }),
      machineCreate: async () => {
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: () => queryList([]),
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async () => {
        const error = new Error(
          "E11000 duplicate key error index: uniq_nozzle_pump_number"
        );
        error.code = 11000;
        error.keyPattern = {
          pumpId: 1,
          nozzleNumber: 1,
        };
        throw error;
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "Machine H",
            fuelType: "diesel",
          },
        },
        response
      );

      assert.equal(response.statusCode, 503);
      assert.match(response.body.message, /index is outdated/i);
    }
  );
});

test("reuses nozzle numbers across different machines", async () => {
  const machine = {
    _id: "507f1f77bcf86cd799439016",
    name: "Machine F",
  };
  const existingNozzles = [
    { machineId: "machine-a", nozzleNumber: "MS-1" },
  ];
  let savedNozzle = null;
  let nozzleQuery = null;

  await withModelMocks(
    {
      machineFindOne: () => queryResult(machine),
      machineCreate: async () => {
        throw new Error("Existing machine should be reused.");
      },
      nozzleFind: (query) => {
        nozzleQuery = query;
        return queryList(
          existingNozzles.filter(
            (item) => String(item.machineId) === String(query.machineId)
          )
        );
      },
      nozzleFindOne: () => queryResult(null),
      nozzleCreate: async ([data]) => {
        savedNozzle = data;
        return [data];
      },
    },
    async () => {
      const response = createResponse();
      await addNozzle(
        {
          user: { pumpId: "pump-1" },
          body: {
            machineName: "Machine F",
            fuelType: "petrol",
          },
        },
        response
      );

      assert.equal(response.statusCode, 201);
    }
  );

  assert.equal(nozzleQuery.machineId, machine._id);
  assert.equal(savedNozzle.machineId, machine._id);
  assert.equal(savedNozzle.nozzleNumber, "MS-1");
  assert.equal(savedNozzle.pumpId, "pump-1");
});

test("marks nozzles with and without reading history", async () => {
  const withHistory = {
    _id: new mongoose.Types.ObjectId(),
    machineId: null,
    nozzleNumber: "MS-1",
    fuelType: "petrol",
  };
  const withoutHistory = {
    _id: new mongoose.Types.ObjectId(),
    machineId: null,
    nozzleNumber: "HS-1",
    fuelType: "diesel",
  };
  const originals = {
    nozzleFind: Nozzle.find,
    machineFind: Machine.find,
    readingDistinct: NozzleReading.distinct,
  };
  Nozzle.find = () => ({
    sort() {
      return this;
    },
    lean: async () => [withHistory, withoutHistory],
  });
  Machine.find = () => ({
    select() {
      return this;
    },
    lean: async () => [],
  });
  NozzleReading.distinct = async (field, query) => {
    assert.equal(field, "nozzleId");
    assert.equal(query.pumpId, "pump-1");
    return [withHistory._id];
  };

  try {
    const response = createResponse();
    await getNozzles(
      { user: { pumpId: "pump-1" }, query: {} },
      response
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.nozzles[0].hasReadings, true);
    assert.equal(response.body.nozzles[1].hasReadings, false);
  } finally {
    Nozzle.find = originals.nozzleFind;
    Machine.find = originals.machineFind;
    NozzleReading.distinct = originals.readingDistinct;
  }
});

test("uses a submitted opening reading once, then advances from the saved closing reading", async () => {
  const nozzleId = new mongoose.Types.ObjectId();
  const employeeId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let nozzle = {
    _id: nozzleId,
    pumpId: "pump-1",
    status: "active",
    fuelType: "petrol",
    currentReading: 50,
  };
  let stock = {
    _id: new mongoose.Types.ObjectId(),
    currentStock: 1000,
    totalSold: 0,
  };
  const savedReadings = [];
  const originals = {
    startSession: mongoose.startSession,
    nozzleFindOne: Nozzle.findOne,
    nozzleFindOneAndUpdate: Nozzle.findOneAndUpdate,
    readingExists: NozzleReading.exists,
    readingFindOne: NozzleReading.findOne,
    readingCreate: NozzleReading.create,
    employeeFindOne: Employee.findOne,
    fuelPriceFindOne: FuelPrice.findOne,
    fuelStockFindOne: FuelStock.findOne,
    fuelStockFindOneAndUpdate: FuelStock.findOneAndUpdate,
    saleCreate: Sale.create,
  };
  const session = {
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  };
  const sessionResult = (result) => ({
    session: async () => result,
    select() {
      return this;
    },
  });

  mongoose.startSession = async () => session;
  Nozzle.findOne = () => sessionResult(nozzle);
  Nozzle.findOneAndUpdate = async (filter, update) => {
    if (nozzle.currentReading !== filter.currentReading) {
      return null;
    }
    nozzle = { ...nozzle, ...update.$set };
    return nozzle;
  };
  NozzleReading.exists = () =>
    sessionResult(
      savedReadings.length
        ? { _id: savedReadings[0]._id }
        : null
    );
  NozzleReading.findOne = () => sessionResult(null);
  NozzleReading.create = async ([data]) => {
    const reading = {
      ...data,
      _id: new mongoose.Types.ObjectId(),
    };
    savedReadings.push(reading);
    return [reading];
  };
  Employee.findOne = () =>
    sessionResult({
      _id: employeeId,
      name: "Employee",
      userId,
    });
  FuelPrice.findOne = () => sessionResult({ price: 5 });
  FuelStock.findOne = () => sessionResult(stock);
  FuelStock.findOneAndUpdate = async (_filter, update) => {
    stock = {
      ...stock,
      currentStock:
        stock.currentStock + update.$inc.currentStock,
      totalSold:
        stock.totalSold + update.$inc.totalSold,
    };
    return stock;
  };
  Sale.create = async ([data]) => [
    { ...data, _id: new mongoose.Types.ObjectId() },
  ];

  const saveReading = async (shiftName, closingReading, openingReading) => {
    const response = createResponse();
    await addNozzleReading(
      {
        user: { _id: userId, pumpId: "pump-1" },
        body: {
          nozzleId: nozzleId.toString(),
          shiftName,
          employeeId: employeeId.toString(),
          ...(openingReading !== undefined ? { openingReading } : {}),
          closingReading,
          testLitres: 0,
          readingDate: "2026-10-12",
          readingTime: "12:00",
        },
      },
      response
    );
    return response;
  };

  try {
    const missingOpening = await saveReading("morning", 110.75);
    const invalidOpening = await saveReading("morning", 110.75, -1);
    const firstReading = await saveReading("morning", 110.75, 100.25);
    const nextReading = await saveReading("evening", 125.75);

    assert.equal(missingOpening.statusCode, 400);
    assert.equal(invalidOpening.statusCode, 400);
    assert.equal(firstReading.statusCode, 201);
    assert.equal(nextReading.statusCode, 201);
    assert.equal(savedReadings.length, 2);
    assert.equal(savedReadings[0].openingReading, 100.25);
    assert.equal(savedReadings[0].litresSold, 10.5);
    assert.equal(savedReadings[1].openingReading, 110.75);
    assert.equal(savedReadings[1].litresSold, 15);
    assert.equal(nozzle.currentReading, 125.75);
  } finally {
    mongoose.startSession = originals.startSession;
    Nozzle.findOne = originals.nozzleFindOne;
    Nozzle.findOneAndUpdate = originals.nozzleFindOneAndUpdate;
    NozzleReading.exists = originals.readingExists;
    NozzleReading.findOne = originals.readingFindOne;
    NozzleReading.create = originals.readingCreate;
    Employee.findOne = originals.employeeFindOne;
    FuelPrice.findOne = originals.fuelPriceFindOne;
    FuelStock.findOne = originals.fuelStockFindOne;
    FuelStock.findOneAndUpdate = originals.fuelStockFindOneAndUpdate;
    Sale.create = originals.saleCreate;
  }
});

test("filters and paginates pump-scoped nozzle reading history", async () => {
  const machineId = new mongoose.Types.ObjectId();
  const nozzleId = new mongoose.Types.ObjectId();
  const originalMethods = {
    machineFind: Machine.find,
    nozzleFind: Nozzle.find,
    countDocuments: NozzleReading.countDocuments,
    readingFind: NozzleReading.find,
  };
  let machineQuery;
  let nozzleQuery;
  let readingQuery;
  let sortQuery;
  let skipValue;
  let limitValue;

  Machine.find = (query) => {
    machineQuery = query;
    return {
      select() {
        return this;
      },
      lean: async () => [{ _id: machineId }],
    };
  };

  Nozzle.find = (query) => {
    nozzleQuery = query;
    return {
      select() {
        return this;
      },
      lean: async () => [{ _id: nozzleId }],
    };
  };

  NozzleReading.countDocuments = async (query) => {
    readingQuery = query;
    return 26;
  };

  NozzleReading.find = (query) => {
    readingQuery = query;
    const chain = {
      populate() {
        return this;
      },
      sort(value) {
        sortQuery = value;
        return this;
      },
      skip(value) {
        skipValue = value;
        return this;
      },
      limit(value) {
        limitValue = value;
        return this;
      },
      lean: async () => [
        {
          _id: "reading-1",
          nozzleId: {
            _id: nozzleId,
            nozzleNumber: "MS-1",
            fuelType: "petrol",
            machineId: {
              _id: machineId,
              name: "Machine 1",
            },
          },
          fuelType: "petrol",
          readingDate: "2026-10-12",
          readingTime: "14:35",
          openingReading: 100,
          closingReading: 110,
          litresSold: 9,
          testLitres: 1,
          pricePerLitre: 100,
          totalAmount: 900,
          payments: [],
        },
      ],
    };
    return chain;
  };

  try {
    const response = createResponse();
    await getNozzleReadings(
      {
        user: { pumpId: "pump-a" },
        query: {
          page: "2",
          limit: "25",
          dateFrom: "2026-10-01",
          dateTo: "2026-10-31",
          fuelType: "MS",
          search: "Machine 1",
        },
      },
      response
    );

    assert.equal(response.statusCode, 200);
    assert.equal(machineQuery.pumpId, "pump-a");
    assert.ok(machineQuery.name instanceof RegExp);
    assert.equal(machineQuery.name.test("Machine 1"), true);
    assert.equal(nozzleQuery.pumpId, "pump-a");
    assert.deepEqual(nozzleQuery.$or[2].machineId.$in, [machineId]);
    assert.equal(readingQuery.pumpId, "pump-a");
    assert.deepEqual(readingQuery.readingDate, {
      $gte: "2026-10-01",
      $lte: "2026-10-31",
    });
    assert.equal(readingQuery.fuelType, "petrol");
    assert.deepEqual(readingQuery.$and[0].nozzleId.$in, [nozzleId]);
    assert.deepEqual(sortQuery, {
      readingDate: -1,
      createdAt: -1,
      _id: -1,
    });
    assert.equal(skipValue, 25);
    assert.equal(limitValue, 25);
    assert.equal(response.body.pagination.totalRecords, 26);
    assert.equal(response.body.pagination.totalPages, 2);
    assert.equal(response.body.readings[0].machineName, "Machine 1");
  } finally {
    Machine.find = originalMethods.machineFind;
    Nozzle.find = originalMethods.nozzleFind;
    NozzleReading.countDocuments = originalMethods.countDocuments;
    NozzleReading.find = originalMethods.readingFind;
  }
});
