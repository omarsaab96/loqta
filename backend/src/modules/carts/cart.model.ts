import { Schema, model } from "mongoose";

export const cartStatuses = ["active", "checked_out", "abandoned"] as const;

const cartItemSchema = new Schema(
  {
    inventoryId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    variant: { type: Map, of: Schema.Types.Mixed, default: {} },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceSnapshot: { type: Number, required: true },
    productSnapshot: {
      name: String,
      image: String,
      description: String
    }
  },
  { _id: true }
);

const cartSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    items: [cartItemSchema],
    subtotal: { type: Number, default: 0 },
    status: { type: String, enum: cartStatuses, default: "active", index: true }
  },
  { timestamps: true }
);

cartSchema.index({ customerId: 1, merchantId: 1, branchId: 1, status: 1 });
export const Cart = model("Cart", cartSchema);
