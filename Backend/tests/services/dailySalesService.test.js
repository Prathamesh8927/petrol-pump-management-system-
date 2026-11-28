import assert from "node:assert/strict";
import test from "node:test";

import Machine from "../../models/Machine.js";
import Nozzle from "../../models/Nozzle.js";
import NozzleReading from "../../models/NozzleReading.js";
import PaymentCollection from "../../models/PaymentCollection.js";
import {
  getDailyMachineSummary,
} from "../../services/dailySalesService.js";

const queryFor = (result) => ({
  select() {
    return this;
  },
  lean() {
    return Promise.resolve(result);
  },
});

test("groups nozzle sales and collections by pump machine and fuel", async () => {
  const originalNozzleFind = Nozzle.find;
  const originalMachineFind = Machine.find;
  const originalReadingFind = NozzleReading.find;
  const originalPaymentFind = PaymentCollection.find;

  Nozzle.find = () =>
    queryFor([
      {
        _id: "nozzle-a-ms",
        nozzleNumber: "1",
        name: "Machine A",
        fuelType: "petrol",
      },
      {
        _id: "nozzle-a-hs",
        nozzleNumber: "2",
        name: "Machine A",
        fuelType: "diesel",
      },
      {
        _id: "nozzle-b",
        nozzleNumber: "3",
        name: "Machine B",
        fuelType: "petrol",
      },
    ]);

  Machine.find = () => queryFor([]);

  NozzleReading.find = () =>
    queryFor([
      {
        _id: "reading-a-ms",
        nozzleId: "nozzle-a-ms",
        fuelType: "petrol",
        litresSold: 10,
        totalAmount: 100,
      },
      {
        _id: "reading-a-hs",
        nozzleId: "nozzle-a-hs",
        fuelType: "diesel",
        litresSold: 20,
        totalAmount: 300,
      },
    ]);

  PaymentCollection.find = () =>
    queryFor([
      {
        _id: "payment-a",
        machineId: "name:machine a",
        cash: 100,
        upi: 50,
        card: 25,
      },
    ]);

  try {
    const result = await getDailyMachineSummary(
      "pump-a",
      "2026-11-28"
    );

    assert.deepEqual(
      result.machines.map((machine) => ({
        machineName: machine.machineName,
        petrolSales: machine.petrolSales,
        dieselSales: machine.dieselSales,
        totalSales: machine.totalSales,
        cash: machine.cash,
        upi: machine.upi,
        card: machine.card,
        totalPayment: machine.totalPayment,
        ledger: machine.ledger,
      })),
      [
        {
          machineName: "Machine A",
          petrolSales: 100,
          dieselSales: 300,
          totalSales: 400,
          cash: 100,
          upi: 50,
          card: 25,
          totalPayment: 175,
          ledger: 225,
        },
        {
          machineName: "Machine B",
          petrolSales: 0,
          dieselSales: 0,
          totalSales: 0,
          cash: 0,
          upi: 0,
          card: 0,
          totalPayment: 0,
          ledger: 0,
        },
      ]
    );

    assert.deepEqual(result.summary, {
      petrolSales: 100,
      dieselSales: 300,
      petrolLitres: 10,
      dieselLitres: 20,
      totalSales: 400,
      totalLitres: 30,
      cash: 100,
      upi: 50,
      card: 25,
      totalPayment: 175,
      ledger: 225,
    });
  } finally {
    Nozzle.find = originalNozzleFind;
    Machine.find = originalMachineFind;
    NozzleReading.find = originalReadingFind;
    PaymentCollection.find = originalPaymentFind;
  }
});

test("keeps historical payment aliases mapped after nozzles use machine references", async () => {
  const originalNozzleFind = Nozzle.find;
  const originalMachineFind = Machine.find;
  const originalReadingFind = NozzleReading.find;
  const originalPaymentFind = PaymentCollection.find;

  Machine.find = () =>
    queryFor([
      {
        _id: "machine-a",
        name: "Machine A",
        legacyMachineIds: ["name:machine a"],
      },
    ]);

  Nozzle.find = () =>
    queryFor([
      {
        _id: "nozzle-a",
        machineId: "machine-a",
        nozzleNumber: "1",
        name: "Machine A",
        fuelType: "petrol",
      },
    ]);

  NozzleReading.find = () =>
    queryFor([
      {
        _id: "reading-a",
        nozzleId: "nozzle-a",
        fuelType: "petrol",
        litresSold: 1,
        totalAmount: 20,
      },
    ]);

  PaymentCollection.find = () =>
    queryFor([
      {
        machineId: "name:machine a",
        cash: 5,
        upi: 0,
        card: 0,
      },
    ]);

  try {
    const result = await getDailyMachineSummary(
      "pump-a",
      "2026-11-28"
    );

    assert.equal(result.machines[0].machineId, "machine-a");
    assert.equal(result.machines[0].cash, 5);
    assert.equal(result.machines[0].ledger, 15);
  } finally {
    Machine.find = originalMachineFind;
    Nozzle.find = originalNozzleFind;
    NozzleReading.find = originalReadingFind;
    PaymentCollection.find = originalPaymentFind;
  }
});
