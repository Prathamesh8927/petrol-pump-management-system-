import Machine from "../models/Machine.js";
import Nozzle from "../models/Nozzle.js";
import NozzleReading from "../models/NozzleReading.js";
import PaymentCollection from "../models/PaymentCollection.js";

const roundMoney = (value) =>
  Number(Number(value).toFixed(2));

const getMachineIdentity = (
  nozzle,
  machineById,
  machineByLegacyId
) => {
  const configuredMachineId = String(nozzle.machineId || "");
  const configuredMachine = machineById.get(configuredMachineId);

  if (configuredMachine) {
    return {
      machineId: configuredMachine.machineId,
      machineName: configuredMachine.machineName,
    };
  }

  const machineName = String(nozzle.name || "").trim();
  const legacyMachineId = machineName
    ? `name:${machineName.toLowerCase()}`
    : `nozzle:${nozzle._id}`;
  const migratedMachine = machineByLegacyId.get(legacyMachineId);

  if (migratedMachine) {
    return {
      machineId: migratedMachine.machineId,
      machineName: migratedMachine.machineName,
    };
  }

  if (machineName) {
    return {
      machineId: legacyMachineId,
      machineName,
    };
  }

  return {
    machineId: legacyMachineId,
    machineName: `Nozzle ${nozzle.nozzleNumber}`,
  };
};

const normalizeFuelType = (value) => {
  const fuelType = String(value || "").trim().toLowerCase();

  if (["petrol", "ms"].includes(fuelType)) {
    return "petrol";
  }

  if (["diesel", "hs", "disel"].includes(fuelType)) {
    return "diesel";
  }

  return "";
};

export const getDailyMachineSummary = async (
  pumpId,
  businessDate,
  session = null
) => {
  const nozzleQuery = Nozzle.find({ pumpId })
    .select("_id nozzleNumber name fuelType machineId");
  const machineQuery = Machine.find({ pumpId })
    .select("_id name legacyKey legacyMachineIds");
  const readingQuery = NozzleReading.find({
    pumpId,
    readingDate: businessDate,
  }).select("_id nozzleId fuelType litresSold totalAmount");
  const paymentQuery = PaymentCollection.find({
    pumpId,
    $or: [
      { businessDate },
      {
        businessDate: { $exists: false },
        date: businessDate,
      },
    ],
  });

  if (session) {
    nozzleQuery.session(session);
    machineQuery.session(session);
    readingQuery.session(session);
    paymentQuery.session(session);
  }

  const [nozzles, machineDocuments, readings, paymentRecords] = await Promise.all([
    nozzleQuery.lean(),
    machineQuery.lean(),
    readingQuery.lean(),
    paymentQuery.lean(),
  ]);

  const machinesById = new Map();
  const machineById = new Map();
  const machineByLegacyId = new Map();
  const nozzleById = new Map();

  machineDocuments.forEach((machine) => {
    const identity = {
      machineId: String(machine._id),
      machineName: machine.name,
    };
    const row = {
      ...identity,
      nozzleIds: [],
      readingIds: [],
      petrolSales: 0,
      dieselSales: 0,
      petrolLitres: 0,
      dieselLitres: 0,
      totalSales: 0,
      totalLitres: 0,
    };

    machinesById.set(identity.machineId, row);
    machineById.set(identity.machineId, identity);

    (machine.legacyMachineIds || []).forEach((legacyId) => {
      machineByLegacyId.set(legacyId, identity);
    });

    if (machine.legacyKey) {
      machineByLegacyId.set(machine.legacyKey, identity);
    }

    const legacyNameId = `name:${String(machine.name || "")
      .trim()
      .toLowerCase()}`;
    if (machine.name) {
      machineByLegacyId.set(legacyNameId, identity);
    }
  });

  nozzles.forEach((nozzle) => {
    const identity = getMachineIdentity(
      nozzle,
      machineById,
      machineByLegacyId
    );
    const machine = machinesById.get(identity.machineId) || {
      ...identity,
      nozzleIds: [],
      readingIds: [],
      petrolSales: 0,
      dieselSales: 0,
      petrolLitres: 0,
      dieselLitres: 0,
      totalSales: 0,
      totalLitres: 0,
    };

    machine.nozzleIds.push(nozzle._id);
    machinesById.set(identity.machineId, machine);
    nozzleById.set(String(nozzle._id), nozzle);
  });

  readings.forEach((reading) => {
    const nozzle = nozzleById.get(String(reading.nozzleId));
    if (!nozzle) {
      return;
    }

    const machineId = getMachineIdentity(
      nozzle,
      machineById,
      machineByLegacyId
    ).machineId;
    const machine = machinesById.get(machineId);
    const fuelType = normalizeFuelType(
      reading.fuelType || nozzle.fuelType
    );
    const amount = Number(reading.totalAmount || 0);
    const litres = Number(reading.litresSold || 0);

    if (!Number.isFinite(amount) || !Number.isFinite(litres)) {
      return;
    }

    machine.readingIds.push(reading._id);

    if (fuelType === "petrol") {
      machine.petrolSales = roundMoney(
        machine.petrolSales + amount
      );
      machine.totalSales = roundMoney(
        machine.totalSales + amount
      );
      machine.totalLitres = Number(
        (machine.totalLitres + litres).toFixed(2)
      );
      machine.petrolLitres = Number(
        (machine.petrolLitres + litres).toFixed(2)
      );
    } else if (fuelType === "diesel") {
      machine.dieselSales = roundMoney(
        machine.dieselSales + amount
      );
      machine.totalSales = roundMoney(
        machine.totalSales + amount
      );
      machine.totalLitres = Number(
        (machine.totalLitres + litres).toFixed(2)
      );
      machine.dieselLitres = Number(
        (machine.dieselLitres + litres).toFixed(2)
      );
    }
  });

  const paymentsByMachine = new Map();

  paymentRecords.forEach((record) => {
    const storedMachineId = String(record.machineId || "");
    const legacyMachine = machineByLegacyId.get(storedMachineId);
    const machineId = machineById.has(storedMachineId)
      ? storedMachineId
      : legacyMachine?.machineId || storedMachineId;

    paymentsByMachine.set(machineId, record);
  });

  const machineSummaries = Array.from(machinesById.values())
    .map((machine) => {
      const record = paymentsByMachine.get(machine.machineId);
      const cash = roundMoney(
        record?.cash ?? record?.cashAmount ?? 0
      );
      const upi = roundMoney(
        record?.upi ?? record?.upiAmount ?? 0
      );
      const card = roundMoney(
        record?.card ?? record?.cardAmount ?? 0
      );
      const totalPayment = roundMoney(cash + upi + card);

      return {
        ...machine,
        businessDate,
        totalSellingAmount: machine.totalSales,
        paymentId: record?._id || null,
        cash,
        upi,
        card,
        totalPayment,
        ledger: roundMoney(
          Math.max(0, machine.totalSales - totalPayment)
        ),
      };
    })
    .sort((left, right) =>
      left.machineName.localeCompare(right.machineName)
    );

  const summary = machineSummaries.reduce(
    (totals, machine) => {
      totals.petrolSales += machine.petrolSales;
      totals.dieselSales += machine.dieselSales;
      totals.petrolLitres += machine.petrolLitres;
      totals.dieselLitres += machine.dieselLitres;
      totals.totalSales += machine.totalSales;
      totals.totalLitres += machine.totalLitres;
      totals.cash += machine.cash;
      totals.upi += machine.upi;
      totals.card += machine.card;
      totals.totalPayment += machine.totalPayment;
      totals.ledger += machine.ledger;
      return totals;
    },
    {
      petrolSales: 0,
      dieselSales: 0,
      petrolLitres: 0,
      dieselLitres: 0,
      totalSales: 0,
      totalLitres: 0,
      cash: 0,
      upi: 0,
      card: 0,
      totalPayment: 0,
      ledger: 0,
    }
  );

  Object.keys(summary).forEach((key) => {
    summary[key] = key.endsWith("Litres")
      ? Number(summary[key].toFixed(2))
      : roundMoney(summary[key]);
  });

  return {
    businessDate,
    machines: machineSummaries,
    summary,
  };
};
