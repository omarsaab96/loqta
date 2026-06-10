import { Schema, model } from "mongoose";
import { fulfillmentMethods } from "../merchants/merchant.model.js";

export const inventoryStatuses = ["active", "inactive", "out_of_stock", "expired"] as const;

const inventorySchema = new Schema(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    variant: { type: Map, of: Schema.Types.Mixed, default: {} },
    sku: { type: String, index: true },
    originalPrice: { type: Number, required: true, min: 0 },
    discountedPrice: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "IQD" },
    quantityAvailable: { type: Number, default: 0, min: 0 },
    quantityReserved: { type: Number, default: 0, min: 0 },
    quantitySold: { type: Number, default: 0, min: 0 },
    fulfillmentMethods: [{ type: String, enum: fulfillmentMethods }],
    status: { type: String, enum: inventoryStatuses, default: "active", index: true },
    startAt: Date,
    endAt: Date
  },
  { timestamps: true }
);

inventorySchema.index({ merchantId: 1, branchId: 1, productId: 1, status: 1 });
export const Inventory = model("Inventory", inventorySchema);
