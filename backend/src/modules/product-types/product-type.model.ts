import { Schema, model } from "mongoose";

export const dynamicFieldTypes = ["text", "number", "select", "multi_select", "boolean", "date", "textarea"] as const;

const dynamicFieldSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: dynamicFieldTypes, required: true },
    options: [{ type: String }],
    required: { type: Boolean, default: false },
    variantField: { type: Boolean, default: false }
  },
  { _id: false }
);

const productTypeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    merchantCategoryIds: [{ type: Schema.Types.ObjectId, ref: "MerchantCategory", index: true }],
    fields: [dynamicFieldSchema],
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

export const ProductType = model("ProductType", productTypeSchema);
