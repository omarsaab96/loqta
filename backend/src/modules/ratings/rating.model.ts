import { Schema, model } from "mongoose";

const ratingSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
    isPublic: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Rating = model("Rating", ratingSchema);
