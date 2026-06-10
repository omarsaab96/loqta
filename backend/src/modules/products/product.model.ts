import { Schema, model } from "mongoose";

export const productStatuses = ["Published", "Draft", "Scheduled", "Expired", "Archived"] as const;

const productSchema = new Schema(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", index: true },
    productTypeId: { type: Schema.Types.ObjectId, ref: "ProductType", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    description: String,
    shortDescription: String,
    images: [{ type: String }],
    coverImage: String,
    attributes: { type: Map, of: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: productStatuses, default: "Draft", index: true },
    publishAt: Date,
    expireAt: Date,
    isFeatured: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

productSchema.index({ merchantId: 1, status: 1 });
productSchema.index({ name: "text", description: "text", shortDescription: "text" });
productSchema.index({ merchantId: 1, slug: 1 }, { unique: true });
export const Product = model("Product", productSchema);
