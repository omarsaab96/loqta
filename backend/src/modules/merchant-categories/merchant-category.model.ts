import { Schema, model } from "mongoose";
import { fulfillmentMethods } from "../merchants/merchant.model.js";

const merchantCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    defaultRequiresBranches: { type: Boolean, default: false },
    defaultFulfillmentMethods: [{ type: String, enum: fulfillmentMethods }],
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const MerchantCategory = model("MerchantCategory", merchantCategorySchema);
