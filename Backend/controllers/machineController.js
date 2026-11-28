import mongoose from "mongoose";

import Machine from "../models/Machine.js";
import Nozzle from "../models/Nozzle.js";
import NozzleReading from "../models/NozzleReading.js";
import PaymentCollection from "../models/PaymentCollection.js";
import Sale from "../models/Sale.js";
import {
  createDeletedRecord,
} from "../services/recoveryService.js";

const getPumpId = (req) =>
  req.user?.pumpId?._id ||
  req.user?.pumpId ||
  null;

const getUserId = (req) =>
  req.user?._id ||
  req.user?.userId ||
  null;

const normalizeName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ");

const normalizeMachineNumber = (value) => {
  const machineNumber = String(value || "")
    .trim()
    .replace(/\s+/g, " ");

  return machineNumber || undefined;
};

const normalizeNozzleEntries = (entries) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      error: "Add at least one MS or HS nozzle.",
    };
  }

  const seenNumbers = new Set();
  const nozzles = [];

  for (const entry of entries) {
    const nozzleNumber = String(entry?.nozzleNumber || "")
      .trim()
      .replace(/\s+/g, " ");
    const fuelType = String(entry?.fuelType || "")
      .trim()
      .toLowerCase();

    if (!nozzleNumber || nozzleNumber.length > 50) {
      return {
        error: "Each nozzle must have a number up to 50 characters.",
      };
    }

    if (!["petrol", "diesel"].includes(fuelType)) {
      return {
        error: "Each nozzle must be configured as MS (Petrol) or HS (Diesel).",
      };
    }

    const numberKey = nozzleNumber.toLowerCase();
    if (seenNumbers.has(numberKey)) {
      return {
        error: `Nozzle number "${nozzleNumber}" is duplicated within this machine.`,
      };
    }
    seenNumbers.add(numberKey);

    const id = entry?._id ? String(entry._id) : "";
    if (id && !mongoose.Types.ObjectId.isValid(id)) {
      return {
        error: "Invalid existing nozzle ID.",
      };
    }

    nozzles.push({
      _id: id || null,
      nozzleNumber,
      fuelType,
    });
  }

  return { nozzles };
};

const sendDuplicateResponse = (res, error) => {
  if (error?.code === 11000) {
    const keyPattern =
      error.keyPattern ||
      error.writeErrors?.[0]?.err?.keyPattern ||
      {};

    return res.status(409).json({
      success: false,
      message: keyPattern.nozzleNumber
        ? "Nozzle number already exists within this machine."
        : keyPattern.machineNumber
          ? "Machine number already exists for this pump."
          : "Machine name already exists for this pump.",
    });
  }

  return null;
};

export const getMachines = async (req, res) => {
  try {
    const pumpId = getPumpId(req);

    if (!pumpId) {
      return res.status(403).json({
        success: false,
        message: "Pump information not found.",
      });
    }

    const machines = await Machine.find({ pumpId })
      .sort({ name: 1, createdAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      machines,
    });
  } catch (error) {
    console.error("GET MACHINES ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load machines.",
    });
  }
};

export const createMachine = async (req, res) => {
  let session = null;

  try {
    const pumpId = getPumpId(req);
    const userId = getUserId(req);

    if (!pumpId) {
      return res.status(403).json({
        success: false,
        message: "Pump information not found.",
      });
    }

    const name = normalizeName(req.body?.name);
    const machineNumber = normalizeMachineNumber(
      req.body?.machineNumber
    );

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Machine name is required.",
      });
    }

    if (name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Machine name cannot exceed 100 characters.",
      });
    }

    if (machineNumber && machineNumber.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Machine number cannot exceed 50 characters.",
      });
    }

    const rawNozzles = req.body?.nozzles;
    let normalizedNozzles = { nozzles: [] };
    if (rawNozzles !== undefined && rawNozzles !== null) {
      if (!Array.isArray(rawNozzles)) {
        return res.status(400).json({
          success: false,
          message: "Nozzles must be provided as a list.",
        });
      }

      if (rawNozzles.length > 0) {
        normalizedNozzles = normalizeNozzleEntries(rawNozzles);
        if (normalizedNozzles.error) {
          return res.status(400).json({
            success: false,
            message: normalizedNozzles.error,
          });
        }
      }
    }

    session = await mongoose.startSession();
    let machine = null;

    await session.withTransaction(async () => {
      const [createdMachine] = await Machine.create(
        [
          {
            pumpId,
            name,
            nameKey: name.toLowerCase(),
            machineNumber,
            createdBy: userId || null,
            updatedBy: userId || null,
          },
        ],
        { session }
      );

      if (normalizedNozzles.nozzles.length > 0) {
        await Nozzle.insertMany(
          normalizedNozzles.nozzles.map((nozzle) => ({
            pumpId,
            machineId: createdMachine._id,
            name: createdMachine.name,
            nozzleNumber: nozzle.nozzleNumber,
            fuelType: nozzle.fuelType,
            currentReading: 0,
            status: "active",
          })),
          { session }
        );
      }

      machine = createdMachine;
    });

    return res.status(201).json({
      success: true,
      message: normalizedNozzles.nozzles.length > 0
        ? "Machine and nozzles added successfully."
        : "Machine added successfully.",
      machine,
    });
  } catch (error) {
    const duplicateResponse = sendDuplicateResponse(res, error);
    if (duplicateResponse) {
      return duplicateResponse;
    }

    console.error("CREATE MACHINE ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save machine and nozzles.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

export const updateMachine = async (req, res) => {
  let session = null;

  try {
    const pumpId = getPumpId(req);
    const userId = getUserId(req);
    const { id } = req.params;

    if (!pumpId) {
      return res.status(403).json({
        success: false,
        message: "Pump information not found.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid machine ID.",
      });
    }

    const updates = {};
    let normalizedNozzles = null;

    if (req.body?.nozzles !== undefined) {
      normalizedNozzles = normalizeNozzleEntries(req.body.nozzles);
      if (normalizedNozzles.error) {
        return res.status(400).json({
          success: false,
          message: normalizedNozzles.error,
        });
      }
    }

    if (req.body?.name !== undefined) {
      const name = normalizeName(req.body.name);
      if (!name || name.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Enter a machine name up to 100 characters.",
        });
      }

      updates.name = name;
      updates.nameKey = name.toLowerCase();
    }

    if (req.body?.machineNumber !== undefined) {
      const machineNumber = normalizeMachineNumber(
        req.body.machineNumber
      );
      if (machineNumber && machineNumber.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Machine number cannot exceed 50 characters.",
        });
      }

      updates.machineNumber = machineNumber;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide machine details to update.",
      });
    }

    session = await mongoose.startSession();
    let updatedMachine = null;

    await session.withTransaction(async () => {
      const machine = await Machine.findOne({
        _id: id,
        pumpId,
      }).session(session);

      if (!machine) {
        const error = new Error("Machine not found.");
        error.code = "MACHINE_NOT_FOUND";
        throw error;
      }

      Object.assign(machine, updates, {
        updatedBy: userId || null,
      });
      updatedMachine = await machine.save({ session });

      if (normalizedNozzles) {
        const existingNozzles = await Nozzle.find({
          pumpId,
          machineId: machine._id,
        }).session(session);
        const existingById = new Map(
          existingNozzles.map((nozzle) => [
            String(nozzle._id),
            nozzle,
          ])
        );
        const submittedIds = new Set(
          normalizedNozzles.nozzles
            .filter((nozzle) => nozzle._id)
            .map((nozzle) => nozzle._id)
        );

        if (submittedIds.size !== existingById.size) {
          const error = new Error(
            "Existing nozzles cannot be omitted from this update. Remove a nozzle separately only when it has no history."
          );
          error.code = "NOZZLE_SET_MISMATCH";
          throw error;
        }

        for (const nozzleId of submittedIds) {
          if (!existingById.has(nozzleId)) {
            const error = new Error(
              "A submitted nozzle does not belong to this machine."
            );
            error.code = "NOZZLE_MACHINE_MISMATCH";
            throw error;
          }
        }

        for (const entry of normalizedNozzles.nozzles) {
          if (!entry._id) {
            continue;
          }

          const nozzle = existingById.get(entry._id);
          if (nozzle.fuelType !== entry.fuelType) {
            const [hasReadings, hasSales] = await Promise.all([
              NozzleReading.exists({
                pumpId,
                nozzleId: nozzle._id,
              }).session(session),
              Sale.exists({
                pumpId,
                nozzleId: nozzle._id,
              }).session(session),
            ]);

            if (hasReadings || hasSales) {
              const error = new Error(
                `Fuel type for nozzle ${nozzle.nozzleNumber} cannot change because it has historical readings or sales.`
              );
              error.code = "NOZZLE_HAS_HISTORY";
              throw error;
            }
          }

          nozzle.nozzleNumber = entry.nozzleNumber;
          nozzle.fuelType = entry.fuelType;
          nozzle.name = machine.name;
          await nozzle.save({ session });
        }

        const newNozzles = normalizedNozzles.nozzles
          .filter((nozzle) => !nozzle._id)
          .map((nozzle) => ({
            pumpId,
            machineId: machine._id,
            name: machine.name,
            nozzleNumber: nozzle.nozzleNumber,
            fuelType: nozzle.fuelType,
            currentReading: 0,
            status: "active",
          }));

        if (newNozzles.length > 0) {
          await Nozzle.insertMany(newNozzles, { session });
        }
      }

      if (updates.name !== undefined) {
        await Nozzle.updateMany(
          {
            pumpId,
            machineId: machine._id,
          },
          {
            $set: { name: machine.name },
          },
          { session }
        );
      }
    });

    return res.status(200).json({
      success: true,
      message: "Machine updated successfully.",
      machine: updatedMachine,
    });
  } catch (error) {
    const duplicateResponse = sendDuplicateResponse(res, error);
    if (duplicateResponse) {
      return duplicateResponse;
    }

    if (error?.code === "MACHINE_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    if (
      error?.code === "NOZZLE_SET_MISMATCH" ||
      error?.code === "NOZZLE_MACHINE_MISMATCH" ||
      error?.code === "NOZZLE_HAS_HISTORY"
    ) {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    console.error("UPDATE MACHINE ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update machine.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

export const deleteMachine = async (req, res) => {
  let session = null;

  try {
    const pumpId = getPumpId(req);
    const userId = getUserId(req);
    const { id } = req.params;

    if (!pumpId) {
      return res.status(403).json({
        success: false,
        message: "Pump information not found.",
      });
    }

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user not found.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid machine ID.",
      });
    }

    session = await mongoose.startSession();
    let deletedMachine = null;

    await session.withTransaction(async () => {
      const machine = await Machine.findOne({
        _id: id,
        pumpId,
      }).session(session);

      if (!machine) {
        const error = new Error("Machine not found.");
        error.code = "MACHINE_NOT_FOUND";
        throw error;
      }

      const hasNozzles = await Nozzle.exists({
        pumpId,
        machineId: machine._id,
      }).session(session);

      if (hasNozzles) {
        const error = new Error(
          "Remove or move this machine's nozzles before deleting it."
        );
        error.code = "MACHINE_HAS_NOZZLES";
        throw error;
      }

      const machineKeys = [
        String(machine._id),
        ...(machine.legacyMachineIds || []),
      ];
      const hasPayments = await PaymentCollection.exists({
        pumpId,
        machineId: { $in: machineKeys },
      }).session(session);

      if (hasPayments) {
        const error = new Error(
          "This machine has payment history and cannot be deleted."
        );
        error.code = "MACHINE_HAS_PAYMENTS";
        throw error;
      }

      await createDeletedRecord({
        document: machine,
        originalCollection: Machine.collection.name,
        originalModel: "Machine",
        pumpId,
        deletedBy: userId,
        req,
        deletionReason: "Machine deleted by user",
        session,
      });

      deletedMachine = await Machine.findOneAndDelete({
        _id: machine._id,
        pumpId,
      }).session(session);
    });

    return res.status(200).json({
      success: true,
      message: "Machine deleted successfully.",
      machine: deletedMachine,
    });
  } catch (error) {
    if (error?.code === "MACHINE_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    if (error?.code === "MACHINE_HAS_NOZZLES" ||
        error?.code === "MACHINE_HAS_PAYMENTS") {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    console.error("DELETE MACHINE ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete machine.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};
