import { Schema, model } from "mongoose";

const favoriteSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["merchant", "product"], required: true },
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product" }
  },
  { timestamps: true }
);

favoriteSchema.index({ customerId: 1, type: 1, merchantId: 1, productId: 1 }, { unique: true });
export const Favorite = model("Favorite", favoriteSchema);
