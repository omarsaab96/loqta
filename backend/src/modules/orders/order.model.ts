import { Schema, model } from "mongoose";
import { fulfillmentMethods } from "../merchants/merchant.model.js";

export const orderStatuses = ["pending", "accepted", "rejected", "ready_for_pickup", "picked_up", "cancelled", "expired", "completed", "out_for_delivery", "delivered"] as const;

const orderItemSchema = new Schema(
  {
    inventoryId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    variant: { type: Map, of: Schema.Types.Mixed, default: {} },
    quantity: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    totalPrice: { type: Number, required: true },
    productSnapshot: { name: String, image: String, description: String }
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    fulfillmentMethod: { type: String, enum: fulfillmentMethods, required: true },
    status: { type: String, enum: orderStatuses, default: "pending", index: true },
    items: [orderItemSchema],
    subtotal: { type: Number, required: true },
    fees: { type: Number, default: 0 },
    total: { type: Number, required: true },
    currency: { type: String, default: "IQD" },
    pickupCode: String,
    pickupQrCode: String,
    pickupExpiresAt: Date,
    deliveryAddressId: { type: Schema.Types.ObjectId, ref: "CustomerAddress" },
    deliveryAddressSnapshot: Schema.Types.Mixed,
    customerSnapshot: Schema.Types.Mixed,
    merchantSnapshot: Schema.Types.Mixed,
    branchSnapshot: Schema.Types.Mixed,
    statusHistory: [
      {
        status: String,
        changedBy: { type: Schema.Types.ObjectId, ref: "User" },
        note: String,
        changedAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

orderSchema.index({ customerId: 1, status: 1 });
orderSchema.index({ merchantId: 1, branchId: 1, status: 1 });
export const Order = model("Order", orderSchema);
