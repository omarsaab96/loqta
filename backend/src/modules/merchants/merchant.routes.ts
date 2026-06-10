import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, created, ok, pagination, validate } from "../../utils/http.js";
import { slug } from "../../utils/ids.js";
import { Merchant, MerchantUser } from "./merchant.model.js";
import { MerchantCategory } from "../merchant-categories/merchant-category.model.js";
import { Notification } from "../notifications/notification.model.js";
import { searchFilter } from "../common/crud.js";
import { User } from "../users/user.model.js";
import { Currency } from "../currencies/currency.model.js";

export const merchantRoutes = Router();

const merchantBody = z.object({
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  description: z.string().optional(),
  categoryId: z.string().min(1),
  currencies: z.array(z.string().min(2).max(8).transform((value) => value.trim().toUpperCase())).min(1).default(["IQD"]),
  logo: z.string().optional(),
  coverImage: z.string().optional(),
  city: z.string().optional(),
  area: z.string().optional(),
  address: z.string().optional(),
  location: z.object({ coordinates: z.tuple([z.number(), z.number()]) }).optional()
});

const adminMerchantBody = merchantBody.extend({
  ownerUserId: z.string().min(1),
  status: z.enum(["pending", "approved", "rejected", "suspended"]).default("pending")
});

const merchantUpdateBody = adminMerchantBody.partial().extend({ categoryId: z.string().min(1).optional() });
const verificationSubmissionBody = z.object({
  documents: z.array(z.string().url()).min(1)
});

const merchantData = async (body: Record<string, any>, applyDefaults = false) => {
  const category = body.categoryId ? await MerchantCategory.findById(body.categoryId) : null;
  const data = { ...body };
  if (data.currencies) {
    data.currencies = [...new Set(data.currencies.map((currency: string) => currency.trim().toUpperCase()))];
    const activeCount = await Currency.countDocuments({ code: { $in: data.currencies }, isActive: true });
    if (activeCount !== data.currencies.length) throw new ApiError(422, "Select only active currencies.");
  }
  if (body.location) data.location = { type: "Point", coordinates: body.location.coordinates };
  else delete data.location;
  if (applyDefaults || body.categoryId) {
    data.requiresBranches = category?.defaultRequiresBranches ?? false;
    data.fulfillmentMethods = category?.defaultFulfillmentMethods ?? ["delivery"];
    if (data.requiresBranches) {
      data.city = "";
      data.area = "";
      data.address = "";
      data.location = { type: "Point", coordinates: [0, 0] };
    }
  }
  return data;
};

merchantRoutes.post("/me", requireAuth, authorize("merchant"), validate(z.object({ body: merchantBody, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const existing = await Merchant.findOne({ ownerUserId: req.auth!.id });
  if (existing) throw new ApiError(409, "Merchant profile already exists");
  const merchantSlug = req.body.slug ?? `${slug(req.body.name)}-${Date.now().toString(36)}`;
  const existingSlug = await Merchant.findOne({ slug: merchantSlug, deletedAt: null });
  if (existingSlug) throw new ApiError(409, "Merchant slug is already in use");
  const category = req.body.categoryId ? await MerchantCategory.findById(req.body.categoryId) : null;
  const requiresBranches = category?.defaultRequiresBranches ?? false;
  const merchant = await Merchant.create({
    ...req.body,
    ownerUserId: req.auth!.id,
    slug: merchantSlug,
    status: "pending",
    city: requiresBranches ? "" : req.body.city,
    area: requiresBranches ? "" : req.body.area,
    address: requiresBranches ? "" : req.body.address,
    requiresBranches,
    fulfillmentMethods: category?.defaultFulfillmentMethods ?? ["delivery"],
    location: requiresBranches ? { type: "Point", coordinates: [0, 0] } : req.body.location ? { type: "Point", coordinates: req.body.location.coordinates } : undefined
  });
  await MerchantUser.create({ merchantId: merchant._id, userId: req.auth!.id, role: "owner", permissions: ["*"] });
  req.audit = { action: "MERCHANT_CREATED", entityType: "merchant", entityId: merchant._id, afterData: merchant };
  created(res, merchant);
}));

merchantRoutes.get("/me", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  ok(res, await Merchant.findOne({ ownerUserId: req.auth!.id })
    .populate("ownerUserId", "name email phone role isActive createdAt lastLoginAt")
    .populate("categoryId", "name slug defaultRequiresBranches defaultFulfillmentMethods"));
}));

merchantRoutes.patch("/me", requireAuth, authorize("merchant"), validate(z.object({ body: merchantBody.partial(), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const payload = await merchantData(req.body);
  if (payload.slug) {
    const existingSlug = await Merchant.findOne({ slug: payload.slug, ownerUserId: { $ne: req.auth!.id }, deletedAt: null });
    if (existingSlug) throw new ApiError(409, "Merchant slug is already in use");
  }
  const merchant = await Merchant.findOneAndUpdate({ ownerUserId: req.auth!.id }, payload, { new: true });
  if (!merchant) throw new ApiError(404, "Merchant profile not found");
  req.audit = { action: "MERCHANT_UPDATED", entityType: "merchant", entityId: merchant._id, afterData: merchant };
  ok(res, merchant);
}));

merchantRoutes.patch("/me/verification", requireAuth, authorize("merchant"), validate(z.object({ body: verificationSubmissionBody, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findOne({ ownerUserId: req.auth!.id });
  if (!merchant) throw new ApiError(404, "Merchant profile not found");
  if (merchant.verification?.status && merchant.verification.status !== "not_submitted") throw new ApiError(409, "Verification has already been submitted");
  const beforeData = merchant.toObject();
  merchant.verification = {
    ...(merchant.verification ?? {}),
    status: "pending",
    documents: req.body.documents
  };
  await merchant.save();
  req.audit = { action: "MERCHANT_VERIFICATION_SUBMITTED", entityType: "merchant", entityId: merchant._id, beforeData, afterData: merchant };
  ok(res, merchant);
}));

merchantRoutes.get("/", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = { deletedAt: null, ...(req.query.status ? { status: req.query.status } : {}) };
  Object.assign(filter, searchFilter(req.query.q, ["name", "description", "slug", "city", "area", "address", "status"]));
  const [items, total] = await Promise.all([
    Merchant.find(filter).populate("ownerUserId", "name email phone role isActive createdAt lastLoginAt").populate("categoryId", "name slug defaultRequiresBranches defaultFulfillmentMethods").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Merchant.countDocuments(filter)
  ]);
  ok(res, { items, page, limit, total });
}));

merchantRoutes.get("/export", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = { deletedAt: null, ...(req.query.status ? { status: req.query.status } : {}) };
  Object.assign(filter, searchFilter(req.query.q, ["name", "description", "slug", "city", "area", "address", "status"]));
  const merchants = await Merchant.find(filter)
    .populate("ownerUserId", "name email phone")
    .populate("categoryId", "name")
    .sort({ createdAt: -1 })
    .limit(5000);
  sendCsv(res, "merchants.csv", merchants.map((merchant) => ({
    name: merchant.name,
    slug: merchant.slug,
    status: merchant.status,
    verificationStatus: merchant.verification?.status,
    type: (merchant.categoryId as any)?.name ?? "",
    owner: (merchant.ownerUserId as any)?.name ?? "",
    ownerContact: (merchant.ownerUserId as any)?.email ?? (merchant.ownerUserId as any)?.phone ?? "",
    currencies: merchant.currencies.join(", "),
    city: merchant.city,
    area: merchant.area,
    createdAt: merchant.createdAt
  })));
}));

merchantRoutes.post("/", requireAuth, authorize("system_admin", "admin"), validate(z.object({ body: adminMerchantBody, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const owner = await User.findOne({ _id: req.body.ownerUserId, role: "merchant", deletedAt: null });
  if (!owner) throw new ApiError(422, "Invalid merchant owner");
  const existing = await Merchant.findOne({ ownerUserId: owner._id, deletedAt: null });
  if (existing) throw new ApiError(409, "Merchant owner already has a merchant");

  const payload = await merchantData(req.body, true);
  const merchantSlug = req.body.slug ?? `${slug(req.body.name)}-${Date.now().toString(36)}`;
  const existingSlug = await Merchant.findOne({ slug: merchantSlug, deletedAt: null });
  if (existingSlug) throw new ApiError(409, "Merchant slug is already in use");
  const merchant = await Merchant.create({
    ...payload,
    slug: merchantSlug,
    approvedBy: req.body.status === "approved" ? req.auth!.id : undefined,
    approvedAt: req.body.status === "approved" ? new Date() : undefined
  });
  await MerchantUser.create({ merchantId: merchant._id, userId: owner._id, role: "owner", permissions: ["*"] });
  req.audit = { action: "MERCHANT_CREATED", entityType: "merchant", entityId: merchant._id, afterData: merchant };
  created(res, merchant);
}));

merchantRoutes.patch("/:id", requireAuth, authorize("system_admin", "admin"), validate(z.object({ body: merchantUpdateBody, query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findOne({ _id: req.params.id, deletedAt: null });
  if (!merchant) throw new ApiError(404, "Merchant not found");

  if (req.body.ownerUserId && String(req.body.ownerUserId) !== String(merchant.ownerUserId)) {
    const owner = await User.findOne({ _id: req.body.ownerUserId, role: "merchant", deletedAt: null });
    if (!owner) throw new ApiError(422, "Invalid merchant owner");
    const existing = await Merchant.findOne({ ownerUserId: owner._id, deletedAt: null, _id: { $ne: merchant._id } });
    if (existing) throw new ApiError(409, "Merchant owner already has a merchant");
    await MerchantUser.updateOne({ merchantId: merchant._id, userId: merchant.ownerUserId }, { isActive: false });
    await MerchantUser.updateOne({ merchantId: merchant._id, userId: owner._id }, { merchantId: merchant._id, userId: owner._id, role: "owner", permissions: ["*"], isActive: true }, { upsert: true });
  }

  const beforeData = merchant.toObject();
  const payload = await merchantData(req.body);
  if (req.body.slug && req.body.slug !== merchant.slug) {
    const existingSlug = await Merchant.findOne({ slug: req.body.slug, deletedAt: null, _id: { $ne: merchant._id } });
    if (existingSlug) throw new ApiError(409, "Merchant slug is already in use");
  }
  Object.assign(merchant, payload);
  if (req.body.status === "approved" && !merchant.approvedAt) {
    merchant.approvedBy = req.auth!.id as any;
    merchant.approvedAt = new Date();
  }
  await merchant.save();
  req.audit = { action: "MERCHANT_UPDATED", entityType: "merchant", entityId: merchant._id, beforeData, afterData: merchant };
  ok(res, merchant);
}));

merchantRoutes.delete("/:id", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findOne({ _id: req.params.id, deletedAt: null });
  if (!merchant) throw new ApiError(404, "Merchant not found");
  merchant.deletedAt = new Date();
  await merchant.save();
  await MerchantUser.updateMany({ merchantId: merchant._id }, { isActive: false });
  req.audit = { action: "MERCHANT_DELETED", entityType: "merchant", entityId: merchant._id };
  ok(res, { success: true });
}));

merchantRoutes.get("/public", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = { status: "approved", deletedAt: null };
  if (req.query.categoryId) filter.categoryId = req.query.categoryId;
  if (req.query.q) filter.$text = { $search: String(req.query.q) };
  const [items, total] = await Promise.all([
    Merchant.find(filter).skip(skip).limit(limit).sort({ isFeatured: -1, createdAt: -1 }),
    Merchant.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

const decisionBody = z.object({
  categoryId: z.string().optional(),
  currencies: z.array(z.string().min(2).max(8).transform((value) => value.trim().toUpperCase())).optional(),
  reason: z.string().optional()
});

merchantRoutes.post("/:id/approve", requireAuth, authorize("system_admin", "admin"), validate(z.object({ body: decisionBody, query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const payload: Record<string, unknown> = { status: "approved", approvedBy: req.auth!.id, approvedAt: new Date() };
  if (req.body.categoryId) Object.assign(payload, await merchantData({ categoryId: req.body.categoryId }));
  if (req.body.currencies) Object.assign(payload, await merchantData({ currencies: req.body.currencies }));
  const merchant = await Merchant.findByIdAndUpdate(req.params.id, payload, { new: true });
  if (!merchant) throw new ApiError(404, "Merchant not found");
  await Notification.create({ userId: merchant.ownerUserId, title: "Merchant approved", body: "Your Loqta merchant account is approved.", type: "merchant_approved" });
  req.audit = { action: "MERCHANT_APPROVED", entityType: "merchant", entityId: merchant._id, afterData: merchant };
  ok(res, merchant);
}));

merchantRoutes.post("/:id/reject", requireAuth, authorize("system_admin", "admin"), validate(z.object({ body: decisionBody, query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findByIdAndUpdate(req.params.id, { status: "rejected", rejectedReason: req.body.reason }, { new: true });
  if (!merchant) throw new ApiError(404, "Merchant not found");
  req.audit = { action: "MERCHANT_REJECTED", entityType: "merchant", entityId: merchant._id, afterData: merchant };
  ok(res, merchant);
}));

merchantRoutes.post("/:id/suspend", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const merchant = await Merchant.findByIdAndUpdate(req.params.id, { status: "suspended" }, { new: true });
  if (!merchant) throw new ApiError(404, "Merchant not found");
  req.audit = { action: "MERCHANT_SUSPENDED", entityType: "merchant", entityId: merchant._id };
  ok(res, merchant);
}));
