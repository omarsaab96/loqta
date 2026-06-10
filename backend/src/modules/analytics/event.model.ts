import { Schema, model } from "mongoose";

const eventSchema = new Schema(
  {
    type: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant" },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    productId: { type: Schema.Types.ObjectId, ref: "Product" },
    inventoryId: { type: Schema.Types.ObjectId, ref: "Inventory" },
    orderId: { type: Schema.Types.ObjectId, ref: "Order" },
    metadata: { type: Map, of: Schema.Types.Mixed, default: {} }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

eventSchema.index({ createdAt: -1, type: 1 });
eventSchema.index({ merchantId: 1, type: 1, createdAt: -1 });
export const Event = model("Event", eventSchema);
