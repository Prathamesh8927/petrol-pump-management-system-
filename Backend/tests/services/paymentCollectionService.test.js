import assert from "node:assert/strict";
import test from "node:test";

import {
  calculatePaymentBreakdown,
} from "../../services/paymentCollectionService.js";

test("calculates today's collection and ledger from sales", () => {
  assert.deepEqual(
    calculatePaymentBreakdown({
      cash: 120,
      upi: 80.5,
      card: 49.5,
      totalSales: 300,
    }),
    {
      cash: 120,
      upi: 80.5,
      card: 49.5,
      totalPayment: 250,
      ledger: 50,
    }
  );
});

test("allows zero collections and records all sales as ledger", () => {
  assert.deepEqual(
    calculatePaymentBreakdown({
      cash: 0,
      upi: 0,
      card: 0,
      totalSales: 85,
    }),
    {
      cash: 0,
      upi: 0,
      card: 0,
      totalPayment: 0,
      ledger: 85,
    }
  );
});

test("rejects negative amounts and collections above sales", () => {
  assert.throws(
    () =>
      calculatePaymentBreakdown({
        cash: -1,
        upi: 0,
        card: 0,
        totalSales: 100,
      }),
    { statusCode: 400 }
  );

  assert.throws(
    () =>
      calculatePaymentBreakdown({
        cash: 80,
        upi: 30,
        card: 0,
        totalSales: 100,
      }),
    { statusCode: 400 }
  );
});
