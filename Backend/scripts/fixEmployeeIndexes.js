import mongoose from "mongoose";
import dotenv from "dotenv";

import connectDB from "../config/db.js";
import Employee from "../models/Employee.js";
import User from "../models/User.js";

dotenv.config();

const replaceRelationshipIndexes = async () => {
  try {
    mongoose.set("autoIndex", false);
    await connectDB();

    const relationshipIndexes = [
      {
        model: Employee,
        field: "userId",
      },
      {
        model: User,
        field: "employeeId",
      },
    ];

    for (const { model, field } of relationshipIndexes) {
      const relationshipIndex = model.schema
        .indexes()
        .find(([keys, options]) => (
          options.unique &&
          Object.keys(keys).length === 1 &&
          keys[field] === 1
        ));

      if (!relationshipIndex) {
        throw new Error(
          `Unique relationship index for ${field} is not defined on ${model.collection.name}.`
        );
      }

      const indexes = await model.collection.indexes();

      for (const index of indexes) {
        const indexFields = Object.keys(index.key || {});

        if (
          index.unique &&
          indexFields.length === 1 &&
          index.key[field] === 1
        ) {
          await model.collection.dropIndex(index.name);
        }
      }

      await model.collection.createIndex(
        relationshipIndex[0],
        relationshipIndex[1]
      );
    }

    console.log("Employee relationship indexes updated successfully.");
  } catch (error) {
    console.error("EMPLOYEE INDEX MIGRATION ERROR:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

replaceRelationshipIndexes();
