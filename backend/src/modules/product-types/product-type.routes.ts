import { z } from "zod";
import { Router } from "express";
import { asyncHandler, ok } from "../../utils/http.js";
import { crudRoutes } from "../common/crud.js";
import { ProductType, dynamicFieldTypes } from "./product-type.model.js";
import { requireAuth, authorize } from "../../middlewares/auth.js";
import { Merchant } from "../merchants/merchant.model.js";

const field = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(dynamicFieldTypes),
  options: z.array(z.string()).default([]),
  required: z.boolean().default(false),
  variantField: z.boolean().default(false)
});
const schema = z.object({ name: z.string().min(2), slug: z.string().min(2), merchantCategoryIds: z.array(z.string()).default([]), fields: z.array(field).default([]), isActive: z.boolean().default(true) });

const normalizeDynamicUnitFields = (payload: Record<string, any>) => {
  if (!Array.isArray(payload.fields)) return;
  payload.fields = payload.fields.map((item: any) => item.key === "portionUnit" ? { ...item, options: [] } : item);
};

export const productTypeRoutes = Router();
productTypeRoutes.get("/active", asyncHandler(async (_req, res) => ok(res, await ProductType.find({ isActive: true }).sort({ name: 1 }))));
productTypeRoutes.get("/merchant", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findOne({ ownerUserId: req.auth!.id }).select("categoryId");
  const filter = merchant?.categoryId
    ? { isActive: true, $or: [{ merchantCategoryIds: { $size: 0 } }, { merchantCategoryIds: merchant.categoryId }] }
    : { isActive: true, merchantCategoryIds: { $size: 0 } };
  ok(res, await ProductType.find(filter).sort({ name: 1 }));
}));
productTypeRoutes.use("/", crudRoutes({
  model: ProductType,
  entityType: "product_type",
  createSchema: schema,
  updateSchema: schema.partial(),
  adminOnly: true,
  searchFields: ["name", "slug", "fields.key", "fields.label", "fields.type"],
  beforeCreate: normalizeDynamicUnitFields,
  beforeUpdate: (_item, payload) => normalizeDynamicUnitFields(payload)
}));
