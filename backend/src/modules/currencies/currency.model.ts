import { Schema, model } from "mongoose";

const currencySchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    symbol: { type: String, trim: true },
    rateToDefault: { type: Number, required: true, min: 0, default: 1 },
    isDefault: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export const Currency = model("Currency", currencySchema);
