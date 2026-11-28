import mongoose from "mongoose";

import PaymentCollection from "../models/PaymentCollection.js";
import {
  getDailyMachineSummary,
} from "../services/dailySalesService.js";
import {
  calculatePaymentBreakdown,
} from "../services/paymentCollectionService.js";

const getPumpId = (req) =>
  req.user?.pumpId?._id ||
  req.user?.pumpId ||
  null;

const getUserId = (req) =>
  req.user?._id ||
  req.user?.userId ||
  null;

const getBusinessDate = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
};

const getMachineSales = async ({
  pumpId,
  date,
  machineId,
}) => {
  const dashboard = await getDailyMachineSummary(
    pumpId,
    date
  );
  const machine = dashboard.machines.find(
    (item) => item.machineId === machineId
  );

  if (!machine) {
    const error = new Error(
      "Machine not found for this pump."
    );
    error.statusCode = 404;
    throw error;
  }

  if (
    machine.readingIds.length === 0
  ) {
    const error = new Error(
      "No saved nozzle reading sales exist for this machine and date."
    );
    error.statusCode = 400;
    throw error;
  }

  return machine;
};

const getRequestContext = (req) => {
  const pumpId = getPumpId(req);
  const userId = getUserId(req);

  if (!pumpId) {
    const error = new Error("Pump information not found.");
    error.statusCode = 403;
    throw error;
  }

  if (!userId) {
    const error = new Error("Authenticated user not found.");
    error.statusCode = 401;
    throw error;
  }

  return { pumpId, userId };
};

export const getPaymentMachines = async (req, res) => {
  try {
    const { pumpId } = getRequestContext(req);
    const date = String(req.query.date || getBusinessDate());

    if (!isValidDate(date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid business date. Use YYYY-MM-DD format.",
      });
    }

    const dashboard = await getDailyMachineSummary(
      pumpId,
      date
    );

    return res.status(200).json({
      success: true,
      businessDate: dashboard.businessDate,
      machines: dashboard.machines,
    });
  } catch (error) {
    console.error("GET PAYMENT MACHINES ERROR:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to load payment machines.",
    });
  }
};

const savePaymentCollection = async ({
  req,
  existingRecord = null,
}) => {
  const { pumpId, userId } = getRequestContext(req);
  const body = req.body || {};
  const businessDate = String(
    body.businessDate ??
      body.date ??
      existingRecord?.businessDate ??
      existingRecord?.date ??
      getBusinessDate()
  ).trim();
  const machineId = String(
    body.machineId ?? existingRecord?.machineId ?? ""
  ).trim();

  if (!isValidDate(businessDate)) {
    const error = new Error(
      "Invalid business date. Use YYYY-MM-DD format."
    );
    error.statusCode = 400;
    throw error;
  }

  if (!machineId) {
    const error = new Error("Select a machine.");
    error.statusCode = 400;
    throw error;
  }

  const machine = await getMachineSales({
    pumpId,
    date: businessDate,
    machineId,
  });

  const inputAmounts = {};
  for (const [field, legacyField] of [
    ["cash", "cashAmount"],
    ["upi", "upiAmount"],
    ["card", "cardAmount"],
  ]) {
    inputAmounts[field] =
      body[field] ??
      body[legacyField] ??
      existingRecord?.[field] ??
      existingRecord?.[legacyField] ??
      0;
  }

  const amounts = calculatePaymentBreakdown({
    ...inputAmounts,
    totalSales: machine.totalSellingAmount,
  });

  const duplicate = await PaymentCollection.findOne({
    pumpId,
    machineId,
    date: businessDate,
    ...(existingRecord
      ? { _id: { $ne: existingRecord._id } }
      : {}),
  }).lean();

  if (duplicate) {
    const error = new Error(
      "A payment record already exists for this machine and date."
    );
    error.statusCode = 409;
    throw error;
  }

  const fields = {
    machineId: machine.machineId,
    machineName: machine.machineName,
    nozzleIds: machine.nozzleIds,
    readingIds: machine.readingIds,
    date: businessDate,
    businessDate,
    petrolSales: machine.petrolSales,
    dieselSales: machine.dieselSales,
    totalSales: machine.totalSellingAmount,
    totalSellingAmount: machine.totalSellingAmount,
    ...amounts,
    cashAmount: amounts.cash,
    upiAmount: amounts.upi,
    cardAmount: amounts.card,
    ledgerAmount: amounts.ledger,
    totalCollectedAmount: amounts.totalPayment,
    updatedBy: userId,
  };

  if (existingRecord) {
    existingRecord.set(fields);
    await existingRecord.save();
    return existingRecord;
  }

  return PaymentCollection.create({
    pumpId,
    ...fields,
    createdBy: userId,
  });
};

export const createPaymentCollection = async (req, res) => {
  try {
    const record = await savePaymentCollection({ req });

    return res.status(201).json({
      success: true,
      message: "Payment record saved successfully.",
      record,
    });
  } catch (error) {
    console.error("CREATE PAYMENT COLLECTION ERROR:", error);
    return res.status(
      error.code === 11000 ? 409 : error.statusCode || 500
    ).json({
      success: false,
      message:
        error.code === 11000
          ? "A payment record already exists for this machine and date."
          : error.message || "Unable to save payment record.",
    });
  }
};

export const updatePaymentCollection = async (req, res) => {
  try {
    const { pumpId } = getRequestContext(req);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment record ID.",
      });
    }

    const existingRecord = await PaymentCollection.findOne({
      _id: req.params.id,
      pumpId,
    });

    if (!existingRecord) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found.",
      });
    }

    const record = await savePaymentCollection({
      req,
      existingRecord,
    });

    return res.status(200).json({
      success: true,
      message: "Payment record updated successfully.",
      record,
    });
  } catch (error) {
    console.error("UPDATE PAYMENT COLLECTION ERROR:", error);
    return res.status(
      error.code === 11000 ? 409 : error.statusCode || 500
    ).json({
      success: false,
      message:
        error.code === 11000
          ? "A payment record already exists for this machine and date."
          : error.message || "Unable to update payment record.",
    });
  }
};

