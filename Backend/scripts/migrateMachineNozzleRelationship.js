import mongoose from "mongoose";
import dotenv from "dotenv";

import connectDB from "../config/db.js";
import Machine from "../models/Machine.js";
import Nozzle from "../models/Nozzle.js";
import PaymentCollection from "../models/PaymentCollection.js";
import {
  listNozzleIndexes,
  reconcileNozzleIndexes,
} from "../services/nozzleIndexMigration.js";

dotenv.config();

const normalizeMachineName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ");

const getLegacyIdentity = (nozzle) => {
  const legacyName = normalizeMachineName(nozzle.name);

  if (legacyName) {
    const nameKey = legacyName.toLowerCase();
    return {
      legacyKey: `name:${nameKey}`,
      legacyMachineId: `name:${nameKey}`,
      name: legacyName,
    };
  }

  return {
    legacyKey: `nozzle:${nozzle._id}`,
    legacyMachineId: `nozzle:${nozzle._id}`,
    name: `Nozzle ${nozzle.nozzleNumber}`,
  };
};

const migrateMachineNozzleRelationship = async () => {
  try {
    mongoose.set("autoIndex", false);
    const connection = await connectDB();
    console.log(
      `Machine/nozzle migration target: host=${connection.host}; database=${connection.name}`
    );
    const nozzleIndexesBefore = await listNozzleIndexes(
      Nozzle.collection
    );
    console.log(
      "Nozzle indexes before migration:",
      JSON.stringify(nozzleIndexesBefore)
    );

    const duplicateMachineNames = await Machine.aggregate([
      {
        $group: {
          _id: {
            pumpId: "$pumpId",
            nameKey: "$nameKey",
          },
          count: { $sum: 1 },
          machineIds: { $push: "$_id" },
        },
      },
      {
        $match: {
          count: { $gt: 1 },
          "_id.nameKey": { $type: "string" },
        },
      },
      { $limit: 10 },
    ]);

    if (duplicateMachineNames.length > 0) {
      throw new Error(
        `Duplicate machine names block the unique machine index. Resolve these records manually; none were deleted: ${JSON.stringify(duplicateMachineNames)}`
      );
    }

    await Machine.createIndexes();
    let createdMachines = 0;
    let linkedNozzles = 0;
    let linkedPaymentCollections = 0;

    const legacyNozzles = await Nozzle.find({
      $or: [
        { machineId: null },
        { machineId: { $exists: false } },
      ],
    })
      .select("_id pumpId nozzleNumber name")
      .lean();

    const groups = new Map();

    legacyNozzles.forEach((nozzle) => {
      const identity = getLegacyIdentity(nozzle);
      const key = `${nozzle.pumpId}:${identity.legacyKey}`;
      const group = groups.get(key) || {
        pumpId: nozzle.pumpId,
        ...identity,
        nozzleIds: [],
      };

      group.nozzleIds.push(nozzle._id);
      groups.set(key, group);
    });

    for (const group of groups.values()) {
      const nameKey = normalizeMachineName(group.name).toLowerCase();
      let machine = await Machine.findOne({
        pumpId: group.pumpId,
        legacyKey: group.legacyKey,
      });

      if (!machine) {
        machine = await Machine.findOne({
          pumpId: group.pumpId,
          nameKey,
        });
      }

      if (!machine) {
        machine = await Machine.create({
          pumpId: group.pumpId,
          name: group.name,
          nameKey,
          legacyKey: group.legacyKey,
          legacyMachineIds: [group.legacyMachineId],
        });
        createdMachines += 1;
      } else {
        machine.legacyKey ||= group.legacyKey;
        if (!machine.legacyMachineIds.includes(group.legacyMachineId)) {
          machine.legacyMachineIds.push(group.legacyMachineId);
        }
        await machine.save();
      }

      const nozzleUpdate = await Nozzle.updateMany(
        {
          pumpId: group.pumpId,
          _id: { $in: group.nozzleIds },
          $or: [
            { machineId: null },
            { machineId: { $exists: false } },
          ],
        },
        {
          $set: {
            machineId: machine._id,
          },
        }
      );
      linkedNozzles +=
        nozzleUpdate.modifiedCount ??
        nozzleUpdate.nModified ??
        0;

      const paymentUpdate = await PaymentCollection.updateMany(
        {
          pumpId: group.pumpId,
          machineId: group.legacyMachineId,
        },
        {
          $set: {
            machineId: String(machine._id),
          },
        }
      );
      linkedPaymentCollections +=
        paymentUpdate.modifiedCount ??
        paymentUpdate.nModified ??
        0;
    }

    const unresolvedNozzles = await Nozzle.aggregate([
      {
        $match: {
          $expr: {
            $ne: [{ $type: "$machineId" }, "objectId"],
          },
        },
      },
      {
        $project: {
          _id: 1,
          pumpId: 1,
          machineId: 1,
          nozzleNumber: 1,
        },
      },
      { $limit: 10 },
    ]);

    if (unresolvedNozzles.length > 0) {
      throw new Error(
        `Some nozzles still lack a valid machine reference. Resolve these records manually; none were deleted: ${JSON.stringify(unresolvedNozzles)}`
      );
    }

    const invalidMachineReferences = await Nozzle.aggregate([
      {
        $lookup: {
          from: Machine.collection.name,
          localField: "machineId",
          foreignField: "_id",
          as: "machine",
        },
      },
      {
        $match: {
          $expr: {
            $or: [
              { $eq: [{ $size: "$machine" }, 0] },
              {
                $ne: [
                  "$pumpId",
                  { $arrayElemAt: ["$machine.pumpId", 0] },
                ],
              },
            ],
          },
        },
      },
      {
        $project: {
          _id: 1,
          pumpId: 1,
          machineId: 1,
          nozzleNumber: 1,
        },
      },
      { $limit: 10 },
    ]);

    if (invalidMachineReferences.length > 0) {
      throw new Error(
        `Nozzles reference a missing machine or a machine from another pump. Resolve these records manually: ${JSON.stringify(invalidMachineReferences)}`
      );
    }

    const duplicateNozzles = await Nozzle.aggregate([
      {
        $match: {
          machineId: { $type: "objectId" },
        },
      },
      {
        $group: {
          _id: {
            pumpId: "$pumpId",
            machineId: "$machineId",
            nozzleNumber: "$nozzleNumber",
          },
          count: { $sum: 1 },
          nozzleIds: { $push: "$_id" },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $limit: 10 },
    ]);

    if (duplicateNozzles.length > 0) {
      throw new Error(
        `Duplicate nozzle numbers block the machine-scoped unique index. Resolve these records manually; none were deleted: ${JSON.stringify(duplicateNozzles)}`
      );
    }

    const machineNozzleIndex = Nozzle.schema
      .indexes()
      .find(([, options]) => options.name === "uniq_nozzle_machine_number");

    if (!machineNozzleIndex) {
      throw new Error("Machine-scoped nozzle index is not defined.");
    }

    const indexResult = await reconcileNozzleIndexes(
      Nozzle.collection,
      machineNozzleIndex
    );

    console.log(
      "Nozzle indexes after migration:",
      JSON.stringify(indexResult.indexesAfter)
    );
    console.log(
      [
        "Machine/nozzle migration completed.",
        `Machines created: ${createdMachines}.`,
        `Nozzles linked: ${linkedNozzles}.`,
        `Payment collections linked: ${linkedPaymentCollections}.`,
        `Machine-scoped nozzle index: ${indexResult.created ? "created" : "already present"} (${indexResult.indexName}).`,
        `Obsolete pump-wide indexes removed: ${indexResult.dropped.length}.`,
        `Removed index names: ${indexResult.dropped.length ? indexResult.dropped.join(", ") : "none"}.`,
      ].join(" ")
    );
  } catch (error) {
    console.error("MACHINE/NOZZLE MIGRATION ERROR:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

migrateMachineNozzleRelationship();
