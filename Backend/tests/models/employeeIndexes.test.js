import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";

import { addEmployee } from "../../controllers/expenseController.js";
import Employee from "../../models/Employee.js";
import User from "../../models/User.js";

const getRelationshipIndex = (model, field, name) => {
  const index = model.schema
    .indexes()
    .find(([keys, options]) => keys[field] === 1 && options.name === name);

  assert.ok(index, `Expected ${name} to be defined`);
  return index[1];
};

test("employee user links are unique only when userId is an ObjectId", () => {
  const options = getRelationshipIndex(
    Employee,
    "userId",
    "uniq_employee_user"
  );

  assert.equal(options.unique, true);
  assert.deepEqual(options.partialFilterExpression, {
    userId: {
      $type: "objectId",
    },
  });
  assert.equal(options.sparse, undefined);
});

test("user employee links are unique only when employeeId is an ObjectId", () => {
  const options = getRelationshipIndex(
    User,
    "employeeId",
    "uniq_user_employee"
  );

  assert.equal(options.unique, true);
  assert.deepEqual(options.partialFilterExpression, {
    employeeId: {
      $type: "objectId",
    },
  });
  assert.equal(options.sparse, undefined);
});

test("employees are not unique by pumpId", () => {
  const pumpUniqueIndex = Employee.schema
    .indexes()
    .find(([keys, options]) => keys.pumpId === 1 && options.unique);

  assert.equal(pumpUniqueIndex, undefined);
});

test("adds five different employees to the same pump", async () => {
  const originalStartSession = mongoose.startSession;
  const originalCreate = Employee.create;
  const createdEmployees = [];
  const pumpId = new mongoose.Types.ObjectId();

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {},
  });

  Employee.create = async ([employeeData]) => {
    const employee = {
      ...employeeData,
      _id: new mongoose.Types.ObjectId(),
    };

    createdEmployees.push(employee);
    return [employee];
  };

  try {
    for (let index = 1; index <= 5; index += 1) {
      let statusCode;
      let responseBody;

      await addEmployee(
        {
          user: { pumpId },
          body: {
            name: `Employee ${index}`,
            phone: `900000000${index}`,
            salary: 1000,
            joiningDate: "2026-01-01",
          },
        },
        {
          status(code) {
            statusCode = code;
            return this;
          },
          json(body) {
            responseBody = body;
            return this;
          },
        }
      );

      assert.equal(statusCode, 201);
      assert.equal(responseBody.success, true);
    }
  } finally {
    mongoose.startSession = originalStartSession;
    Employee.create = originalCreate;
  }

  assert.equal(createdEmployees.length, 5);
  assert.ok(
    createdEmployees.every(
      (employee) => employee.pumpId.equals(pumpId)
    )
  );
  assert.equal(
    new Set(createdEmployees.map((employee) => String(employee._id))).size,
    5
  );
});
