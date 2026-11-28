import mongoose from "mongoose";

const machineSchema = new mongoose.Schema(
  {
    pumpId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pump",
      required: true,
      immutable: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    nameKey: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 100,
    },

    machineNumber: {
      type: String,
      trim: true,
      maxlength: 50,
    },

    legacyKey: {
      type: String,
      default: null,
    },

    legacyMachineIds: {
      type: [String],
      default: [],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
  }
);

machineSchema.pre("validate", function normalizeMachineName() {
  if (typeof this.name !== "string") {
    return;
  }

  this.name = this.name.trim().replace(/\s+/g, " ");
  this.nameKey = this.name.toLowerCase();
});

machineSchema.index(
  {
    pumpId: 1,
    nameKey: 1,
  },
  {
    unique: true,
    name: "uniq_machine_pump_name",
  }
);

machineSchema.index(
  {
    pumpId: 1,
    machineNumber: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      machineNumber: { $type: "string" },
    },
    name: "uniq_machine_pump_number",
  }
);

machineSchema.index(
  {
    pumpId: 1,
    legacyKey: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      legacyKey: { $type: "string" },
    },
    name: "uniq_machine_pump_legacy_key",
  }
);

const Machine =
  mongoose.models.Machine ||
  mongoose.model("Machine", machineSchema);

export default Machine;
