import { z } from "zod";
import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, ok, pagination } from "../../utils/http.js";
import { Inventory } from "./inventory.model.js";
import { crudRoutes, searchFilter } from "../common/crud.js";
import { Product } from "../products/product.model.js";
import { ProductType } from "../product-types/product-type.model.js";
import { Category } from "../categories/category.model.js";
import { Unit } from "../units/unit.model.js";
import { Merchant } from "../merchants/merchant.model.js";

const schema = z.object({
  branchId: z.string().nullable().optional(),
  productId: z.string(),
  variant: z.record(z.any()).default({}),
  sku: z.string().optional(),
  originalPrice: z.number().nonnegative(),
  discountedPrice: z.number().nonnegative(),
  currency: z.string().min(2).max(8).transform((value) => value.trim().toUpperCase()).default("IQD"),
  quantityAvailable: z.number().int().nonnegative().default(0),
  fulfillmentMethods: z.array(z.enum(["pickup", "delivery"])).min(1),
  status: z.enum(["active", "inactive", "out_of_stock", "expired"]).default("active"),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional()
});

export const inventoryRoutes = Router();

const allowedPortionUnits = async (categoryId: unknown) => {
  const activeUnits = async () => (await Unit.find({ isActive: true }).select("code").sort({ sortOrder: 1, name: 1 })).map((unit) => unit.code);
  if (!categoryId) return activeUnits();
  const category = await Category.findById(categoryId).select("allowedPortionUnits");
  return category?.allowedPortionUnits?.length ? category.allowedPortionUnits : activeUnits();
};

const validateVariant = async (payload: Record<string, any>, merchantId?: string) => {
  const product = await Product.findById(payload.productId);
  if (!product) throw new ApiError(422, "Invalid product");
  if (merchantId && String(product.merchantId) !== merchantId) throw new ApiError(403, "Product does not belong to this merchant");

  const productType = await ProductType.findById(product.productTypeId);
  if (!productType) throw new ApiError(422, "Invalid product type");

  const variant = payload.variant ?? {};
  const variantValue = (key: string) => variant instanceof Map ? variant.get(key) : variant[key];
  for (const field of productType.fields as any[]) {
    if (!field.variantField || !field.required) continue;
    const value = variantValue(field.key);
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
      throw new ApiError(422, `Missing inventory variant: ${field.label}`);
    }
    if (field.key === "portionUnit") {
      const allowed = await allowedPortionUnits(product.categoryId);
      if (!allowed.includes(String(value))) throw new ApiError(422, `Invalid portion unit for this category: ${value}`);
    }
  }
};

const validateFulfillmentMethods = async (payload: Record<string, any>, merchantId?: string) => {
  if (!payload.fulfillmentMethods || !merchantId) return;
  const merchant = await Merchant.findById(merchantId).select("fulfillmentMethods");
  if (!merchant) throw new ApiError(422, "Invalid merchant");
  const allowed = merchant.fulfillmentMethods ?? [];
  const invalidMethod = payload.fulfillmentMethods.find((method: string) => !allowed.includes(method as any));
  if (invalidMethod) throw new ApiError(422, `Fulfillment method is not available for this merchant: ${invalidMethod}`);
};

const validateCurrency = async (payload: Record<string, any>, merchantId?: string) => {
  if (!payload.currency || !merchantId) return;
  const merchant = await Merchant.findById(merchantId).select("currencies");
  if (!merchant) throw new ApiError(422, "Invalid merchant");
  const allowed = merchant.currencies?.length ? merchant.currencies : ["IQD"];
  if (!allowed.includes(payload.currency)) throw new ApiError(422, `Currency is not available for this merchant: ${payload.currency}`);
};

inventoryRoutes.get("/available", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = { status: "active", quantityAvailable: { $gt: 0 } };
  if (req.query.merchantId) filter.merchantId = req.query.merchantId;
  if (req.query.branchId === "null") filter.branchId = null;
  else if (req.query.branchId) filter.branchId = req.query.branchId;
  if (req.query.productId) filter.productId = req.query.productId;
  const [items, total] = await Promise.all([
    Inventory.find(filter).populate("productId").skip(skip).limit(limit).sort({ discountedPrice: 1 }),
    Inventory.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

inventoryRoutes.get("/export", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const filter = { merchantId: req.auth!.merchantId, ...searchFilter(req.query.q, ["sku", "currency", "status"]) };
  const items = await Inventory.find(filter).populate("productId branchId").sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "inventory.csv", items.map((item) => ({
    sku: item.sku,
    product: (item.productId as any)?.name ?? "",
    branch: (item.branchId as any)?.name ?? "",
    status: item.status,
    originalPrice: item.originalPrice,
    discountedPrice: item.discountedPrice,
    currency: item.currency,
    quantityAvailable: item.quantityAvailable,
    quantityReserved: item.quantityReserved,
    quantitySold: item.quantitySold,
    fulfillmentMethods: item.fulfillmentMethods.join(", "),
    startAt: item.startAt,
    endAt: item.endAt,
    createdAt: item.createdAt
  })));
}));

inventoryRoutes.use("/", crudRoutes({
  model: Inventory,
  entityType: "inventory",
  createSchema: schema,
  updateSchema: schema.partial(),
  merchantOwned: true,
  searchFields: ["sku", "currency", "status"],
  populate: "productId branchId",
  beforeCreate: async (payload, req) => {
    await validateVariant(payload, req.auth?.merchantId);
    await validateFulfillmentMethods(payload, req.auth?.merchantId);
    await validateCurrency(payload, req.auth?.merchantId);
  },
  beforeUpdate: async (item, payload, req) => {
    await validateVariant({ productId: payload.productId ?? item.productId, variant: payload.variant ?? item.variant }, req.auth?.merchantId);
    await validateFulfillmentMethods(payload, req.auth?.merchantId);
    await validateCurrency(payload, req.auth?.merchantId);
  }
}));
