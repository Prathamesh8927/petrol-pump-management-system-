import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateNetNozzleSale,
} from "../../services/nozzleReadingCalculationService.js";

test("deducts test litres before calculating fuel sale amount", () => {
  assert.deepEqual(
    calculateNetNozzleSale({
      grossLitres: 100,
      testLitres: 5,
      pricePerLitre: 100,
    }),
    {
      grossLitres: 100,
      testLitres: 5,
      litresSold: 95,
      totalAmount: 9500,
    }
  );
});

test("allows zero test litres and zero net sales", () => {
  assert.equal(
    calculateNetNozzleSale({
      grossLitres: 100,
      testLitres: 0,
      pricePerLitre: 100,
    }).litresSold,
    100
  );
  assert.equal(
    calculateNetNozzleSale({
      grossLitres: 5,
      testLitres: 5,
      pricePerLitre: 100,
    }).totalAmount,
    0
  );
});

test("rejects test litres greater than gross litres", () => {
  assert.throws(
    () =>
      calculateNetNozzleSale({
        grossLitres: 4.99,
        testLitres: 5,
        pricePerLitre: 100,
      }),
    { code: "TEST_EXCEEDS_GROSS_LITRES" }
  );
});
