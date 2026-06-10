import { z } from "zod";
import { Router } from "express";
import { asyncHandler, ok, pagination } from "../../utils/http.js";
import { crudRoutes, searchFilter } from "../common/crud.js";
import { MerchantCategory } from "./merchant-category.model.js";
import { ProductType } from "../product-types/product-type.model.js";
import { authorize, requireAuth } from "../../middlewares/auth.js";

const schema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().optional(),
  defaultRequiresBranches: z.boolean().default(false),
  defaultFulfillmentMethods: z.array(z.enum(["pickup", "delivery"])).min(1),
  isActive: z.boolean().default(true)
});

export const merchantCategoryRoutes = Router();
merchantCategoryRoutes.get("/active", asyncHandler(async (_req, res) => ok(res, await MerchantCategory.find({ isActive: true }).sort({ name: 1 }))));
merchantCategoryRoutes.get("/", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = searchFilter(req.query.q, ["name", "slug", "description"]);
  if (req.query.isActive === "true") filter.isActive = true;
  if (req.query.isActive === "false") filter.isActive = false;
  if (req.query.defaultRequiresBranches === "true") filter.defaultRequiresBranches = true;
  if (req.query.defaultRequiresBranches === "false") filter.defaultRequiresBranches = false;
  if (req.query.fulfillmentMethod === "pickup" || req.query.fulfillmentMethod === "delivery") filter.defaultFulfillmentMethods = req.query.fulfillmentMethod;
  const [items, total, productTypes] = await Promise.all([
    MerchantCategory.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    MerchantCategory.countDocuments(filter),
    ProductType.find({ isActive: true }).select("name slug merchantCategoryIds").sort({ name: 1 })
  ]);

  const enriched = items.map((category) => {
    const categoryId = String(category._id);
    const allowedProductTypes = productTypes
      .filter((type) => (type.merchantCategoryIds ?? []).some((id) => String(id) === categoryId))
      .map((type) => ({ _id: type._id, name: type.name, slug: type.slug }));
    return { ...category.toObject(), allowedProductTypes };
  });

  ok(res, { items: enriched, total, page, limit });
}));
merchantCategoryRoutes.use("/", crudRoutes({ model: MerchantCategory, entityType: "merchant_category", createSchema: schema, updateSchema: schema.partial(), adminOnly: true, searchFields: ["name", "slug", "description"] }));
