import { z } from "zod";
import { Router } from "express";
import { crudRoutes } from "../common/crud.js";
import { Category } from "./category.model.js";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { asyncHandler, ok, pagination, validate, ApiError } from "../../utils/http.js";
import { Merchant } from "../merchants/merchant.model.js";
import { ProductType } from "../product-types/product-type.model.js";

const schema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  productTypeId: z.string().optional(),
  description: z.string().optional(),
  image: z.string().optional(),
  parentId: z.string().optional(),
  allowedPortionUnits: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0)
});

const unitSchema = z.object({
  allowedPortionUnits: z.array(z.string()).default([])
});

export const categoryRoutes = Router();

categoryRoutes.get("/admin", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = req.query.q
    ? { $or: ["name", "slug", "description"].map((field) => ({ [field]: new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") })) }
    : {};
  if (typeof req.query.productTypeId === "string" && req.query.productTypeId) filter.productTypeId = req.query.productTypeId;
  if (req.query.isActive === "true") filter.isActive = true;
  if (req.query.isActive === "false") filter.isActive = false;
  if (typeof req.query.allowedPortionUnit === "string" && req.query.allowedPortionUnit) filter.allowedPortionUnits = req.query.allowedPortionUnit;
  const [items, total] = await Promise.all([
    Category.find(filter).populate("productTypeId", "name slug").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Category.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

categoryRoutes.patch(
  "/admin/:id/portion-units",
  requireAuth,
  authorize("system_admin", "admin"),
  validate(z.object({ body: unitSchema, query: z.any(), params: z.object({ id: z.string() }) })),
  asyncHandler(async (req, res) => {
    const category = await Category.findById(req.params.id);
    if (!category) throw new ApiError(404, "Category not found");
    category.allowedPortionUnits = req.body.allowedPortionUnits;
    await category.save();
    ok(res, category);
  })
);

categoryRoutes.get("/", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findById(req.auth!.merchantId).select("categoryId");
  const productTypeFilter = merchant?.categoryId
    ? { isActive: true, $or: [{ merchantCategoryIds: { $size: 0 } }, { merchantCategoryIds: merchant.categoryId }] }
    : { isActive: true, merchantCategoryIds: { $size: 0 } };
  const productTypes = await ProductType.find(productTypeFilter).select("_id");
  const productTypeIds = productTypes.map((type) => type._id);
  const items = await Category.find({ isActive: true, productTypeId: { $in: productTypeIds } }).populate("productTypeId", "name slug").sort({ sortOrder: 1, name: 1 });
  ok(res, { items, total: items.length, page: 1, limit: items.length });
}));

categoryRoutes.use("/", crudRoutes({ model: Category, entityType: "category", createSchema: schema, updateSchema: schema.partial(), adminOnly: true, searchFields: ["name", "slug", "description"] }));
