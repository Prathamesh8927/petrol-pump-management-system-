import mongoose from "mongoose";

const paymentCollectionSchema = new mongoose.Schema(
  {
    pumpId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pump",
      required: true,
      immutable: true,
      index: true,
    },

    machineId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    machineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    nozzleIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Nozzle",
        },
      ],
      default: [],
    },

    readingIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "NozzleReading",
        },
      ],
      default: [],
    },

    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },

    businessDate: {
      type: String,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },

    petrolSales: {
      type: Number,
      min: 0,
      default: 0,
    },

    dieselSales: {
      type: Number,
      min: 0,
      default: 0,
    },

    totalSales: {
      type: Number,
      min: 0,
      default: 0,
    },

    cash: {
      type: Number,
      min: 0,
      default: 0,
    },

    upi: {
      type: Number,
      min: 0,
      default: 0,
    },

    card: {
      type: Number,
      min: 0,
      default: 0,
    },

    totalPayment: {
      type: Number,
      min: 0,
      default: 0,
    },

    ledger: {
      type: Number,
      min: 0,
      default: 0,
    },

    totalSellingAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    cashAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    upiAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    cardAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    ledgerAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    totalCollectedAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    strict: true,
  }
);

paymentCollectionSchema.index(
  {
    pumpId: 1,
    machineId: 1,
    date: 1,
  },
  {
    unique: true,
    name: "uniq_payment_collection_pump_machine_date",
  }
);

paymentCollectionSchema.index({
  pumpId: 1,
  date: -1,
  machineName: 1,
});

const PaymentCollection =
  mongoose.models.PaymentCollection ||
  mongoose.model(
    "PaymentCollection",
    paymentCollectionSchema
  );

export default PaymentCollection;
