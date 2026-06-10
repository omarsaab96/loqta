import { Schema, model } from "mongoose";

const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    productTypeId: { type: Schema.Types.ObjectId, ref: "ProductType", index: true },
    description: String,
    image: String,
    parentId: { type: Schema.Types.ObjectId, ref: "Category" },
    allowedPortionUnits: [{ type: String }],
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 }
  },
  { timestamps: true }
);

categorySchema.index({ productTypeId: 1, slug: 1 }, { unique: true });
export const Category = model("Category", categorySchema);
