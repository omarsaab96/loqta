import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { slug } from "../../utils/ids.js";
import { Product } from "./product.model.js";
import { ProductType } from "../product-types/product-type.model.js";
import { Merchant } from "../merchants/merchant.model.js";
import { Event } from "../analytics/event.model.js";
import { searchFilter } from "../common/crud.js";
import { Category } from "../categories/category.model.js";
import { Unit } from "../units/unit.model.js";

export const productRoutes = Router();

const schema = z.object({
  categoryId: z.string().optional(),
  productTypeId: z.string(),
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  description: z.string().optional(),
  shortDescription: z.string().optional(),
  images: z.array(z.string()).default([]),
  coverImage: z.string().optional(),
  attributes: z.record(z.any()).default({}),
  status: z.enum(["Published", "Draft", "Scheduled", "Expired", "Archived"]).default("Draft"),
  publishAt: z.coerce.date().optional(),
  expireAt: z.coerce.date().optional(),
  isFeatured: z.boolean().default(false)
});

const allowedPortionUnits = async (categoryId: unknown) => {
  const activeUnits = async () => (await Unit.find({ isActive: true }).select("code").sort({ sortOrder: 1, name: 1 })).map((unit) => unit.code);
  if (!categoryId) return activeUnits();
  const category = await Category.findById(categoryId).select("allowedPortionUnits");
  return category?.allowedPortionUnits?.length ? category.allowedPortionUnits : activeUnits();
};

const validateAttributes = async (productTypeId: string, attrs: Record<string, unknown>, merchantCategoryId?: unknown, productCategoryId?: unknown) => {
  const productType = await ProductType.findById(productTypeId);
  if (!productType) throw new ApiError(422, "Invalid product type");
  const allowedCategoryIds = (productType.merchantCategoryIds ?? []).map(String);
  if (allowedCategoryIds.length && (!merchantCategoryId || !allowedCategoryIds.includes(String(merchantCategoryId)))) {
    throw new ApiError(403, "This product type is not available for your merchant category");
  }
  for (const field of productType.fields as any[]) {
    if (field.variantField) continue;
    const value = attrs[field.key];
    if (field.required && (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))) {
      throw new ApiError(422, `Missing product attribute: ${field.label}`);
    }
    if (field.key === "portionUnit" && value !== undefined && value !== "") {
      const allowed = await allowedPortionUnits(productCategoryId);
      if (!allowed.includes(String(value))) throw new ApiError(422, `Invalid portion unit for this category: ${value}`);
    }
  }
};

const validateProductCategory = async (categoryId: string | undefined, productTypeId: string) => {
  if (!categoryId) return;
  const category = await Category.findById(categoryId);
  if (!category) throw new ApiError(422, "Invalid category");
  if (category.productTypeId && String(category.productTypeId) !== productTypeId) {
    throw new ApiError(422, "Category is not available for this product type");
  }
};

productRoutes.get("/browse", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = { status: "Published", deletedAt: null };
  if (req.query.merchantId) filter.merchantId = req.query.merchantId;
  if (req.query.productTypeId) filter.productTypeId = req.query.productTypeId;
  if (req.query.q) filter.$text = { $search: String(req.query.q) };
  const [items, total] = await Promise.all([
    Product.find(filter).populate("merchantId productTypeId categoryId").sort({ isFeatured: -1, createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

productRoutes.get("/admin", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { deletedAt: null, ...searchFilter(req.query.q, ["name", "description", "shortDescription", "slug", "status"]) };
  const [items, total] = await Promise.all([Product.find(filter).populate("merchantId productTypeId categoryId").sort({ createdAt: -1 }).skip(skip).limit(limit), Product.countDocuments(filter)]);
  ok(res, { items, total, page, limit });
}));

productRoutes.get("/admin/export", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const filter = { deletedAt: null, ...searchFilter(req.query.q, ["name", "description", "shortDescription", "slug", "status"]) };
  const products = await Product.find(filter).populate("merchantId productTypeId categoryId").sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "products.csv", products.map((product) => ({
    name: product.name,
    slug: product.slug,
    status: product.status,
    merchant: (product.merchantId as any)?.name ?? "",
    productType: (product.productTypeId as any)?.name ?? "",
    category: (product.categoryId as any)?.name ?? "",
    isFeatured: product.isFeatured,
    publishAt: product.publishAt,
    expireAt: product.expireAt,
    createdAt: product.createdAt
  })));
}));

productRoutes.get("/", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { merchantId: req.auth!.merchantId, deletedAt: null, ...searchFilter(req.query.q, ["name", "description", "shortDescription", "slug", "status"]) };
  const [items, total] = await Promise.all([
    Product.find(filter).populate("merchantId categoryId productTypeId").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

productRoutes.get("/export", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const filter = { merchantId: req.auth!.merchantId, deletedAt: null, ...searchFilter(req.query.q, ["name", "description", "shortDescription", "slug", "status"]) };
  const products = await Product.find(filter).populate("categoryId productTypeId").sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "merchant-products.csv", products.map((product) => ({
    name: product.name,
    slug: product.slug,
    status: product.status,
    productType: (product.productTypeId as any)?.name ?? "",
    category: (product.categoryId as any)?.name ?? "",
    isFeatured: product.isFeatured,
    publishAt: product.publishAt,
    expireAt: product.expireAt,
    createdAt: product.createdAt
  })));
}));

productRoutes.post("/", requireAuth, authorize("merchant"), validate(z.object({ body: schema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findById(req.auth!.merchantId);
  if (!merchant || merchant.status !== "approved") throw new ApiError(403, "Merchant must be approved before publishing offers");
  await validateAttributes(req.body.productTypeId, req.body.attributes, merchant.categoryId, req.body.categoryId);
  await validateProductCategory(req.body.categoryId, req.body.productTypeId);
  const productSlug = req.body.slug ?? `${slug(req.body.name)}-${Date.now().toString(36)}`;
  const existing = await Product.findOne({ merchantId: req.auth!.merchantId, slug: productSlug, deletedAt: null });
  if (existing) throw new ApiError(409, "Product slug is already in use");
  const product = await Product.create({ ...req.body, merchantId: req.auth!.merchantId, slug: productSlug });
  req.audit = { action: "PRODUCT_CREATED", entityType: "product", entityId: product._id, afterData: product };
  ok(res, product, 201);
}));

productRoutes.patch("/:id", requireAuth, authorize("merchant"), validate(z.object({ body: schema.partial(), query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, merchantId: req.auth!.merchantId });
  if (!product) throw new ApiError(404, "Product not found");
  const merchant = await Merchant.findById(req.auth!.merchantId);
  if (req.body.productTypeId || req.body.attributes || req.body.categoryId) await validateAttributes(req.body.productTypeId ?? String(product.productTypeId), req.body.attributes ?? Object.fromEntries(product.attributes), merchant?.categoryId, req.body.categoryId ?? product.categoryId);
  if (req.body.categoryId || req.body.productTypeId) await validateProductCategory(req.body.categoryId ?? String(product.categoryId), req.body.productTypeId ?? String(product.productTypeId));
  if (req.body.slug && req.body.slug !== product.slug) {
    const existing = await Product.findOne({ merchantId: req.auth!.merchantId, slug: req.body.slug, deletedAt: null, _id: { $ne: product._id } });
    if (existing) throw new ApiError(409, "Product slug is already in use");
  }
  Object.assign(product, req.body);
  await product.save();
  req.audit = { action: "PRODUCT_UPDATED", entityType: "product", entityId: product._id, afterData: product };
  ok(res, product);
}));

productRoutes.delete("/:id", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, merchantId: req.auth!.merchantId, deletedAt: null });
  if (!product) throw new ApiError(404, "Product not found");
  product.deletedAt = new Date();
  await product.save();
  req.audit = { action: "PRODUCT_DELETED", entityType: "product", entityId: product._id, beforeData: product };
  ok(res, { success: true });
}));

productRoutes.post("/:id/view", asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (product) await Event.create({ type: "product_view", productId: product._id, merchantId: product.merchantId });
  ok(res, { success: true });
}));
