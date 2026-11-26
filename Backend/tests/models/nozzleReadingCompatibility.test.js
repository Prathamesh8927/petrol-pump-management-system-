import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import NozzleReading from "../../models/NozzleReading.js";
import nozzleRoutes from "../../routes/nozzleRoutes.js";

const makeReadingData = () => ({
  pumpId: new mongoose.Types.ObjectId(),
  nozzleId: new mongoose.Types.ObjectId(),
  shiftName: "morning",
  staffName: "Pump Employee",
  fuelType: "petrol",
  openingReading: 100,
  closingReading: 110,
  litresSold: 10,
  pricePerLitre: 100,
  totalAmount: 1000,
  readingDate: "2026-11-26",
  paymentMethod: "cash",
  createdBy: new mongoose.Types.ObjectId(),
});

test("nozzle readings accept an Employee reference without a User staffId", async () => {
  const employeeId = new mongoose.Types.ObjectId();
  const reading = new NozzleReading({
    ...makeReadingData(),
    employeeId,
  });

  await reading.validate();
  assert.ok(reading.employeeId.equals(employeeId));
  assert.equal(reading.staffId, null);
});

test("legacy nozzle readings with only a User staffId remain valid", async () => {
  const staffId = new mongoose.Types.ObjectId();
  const reading = new NozzleReading({
    ...makeReadingData(),
    staffId,
  });

  await reading.validate();
  assert.ok(reading.staffId.equals(staffId));
  assert.equal(reading.employeeId, null);
});

test("nozzle reading update route is registered for the frontend PUT request", () => {
  const updateRoute = nozzleRoutes.stack.find(
    (layer) =>
      layer.route?.path === "/readings/:id" &&
      layer.route.methods.put
  );

  assert.ok(updateRoute);
});
