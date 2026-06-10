import { Schema, model } from "mongoose";
import { fulfillmentMethods } from "../merchants/merchant.model.js";

const openingHoursSchema = new Schema(
  {
    day: { type: String, required: true },
    isOpen: { type: Boolean, default: true },
    openTime: String,
    closeTime: String,
    breaks: [{ startTime: String, endTime: String }]
  },
  { _id: false }
);

const branchSchema = new Schema(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    phone: String,
    address: String,
    city: String,
    area: String,
    location: { type: { type: String, enum: ["Point"], default: "Point" }, coordinates: { type: [Number], default: [0, 0] } },
    openingHours: [openingHoursSchema],
    fulfillmentMethods: [{ type: String, enum: fulfillmentMethods }],
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

branchSchema.index({ location: "2dsphere" });
branchSchema.index({ merchantId: 1, slug: 1 }, { unique: true });
export const Branch = model("Branch", branchSchema);
