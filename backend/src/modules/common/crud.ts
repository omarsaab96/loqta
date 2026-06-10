import type { Model } from "mongoose";
import { z } from "zod";
import { asyncHandler, created, ok, pagination, validate, ApiError } from "../../utils/http.js";
import { Router } from "express";
import { requireAuth, authorize } from "../../middlewares/auth.js";

export const searchFilter = (q: unknown, fields: string[]) => {
  const value = typeof q === "string" ? q.trim() : "";
  if (!value || !fields.length) return {};
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");
  return { $or: fields.map((field) => ({ [field]: regex })) };
};

type CrudOptions = {
  model: Model<any>;
  entityType: string;
  createSchema: z.ZodTypeAny;
  updateSchema: z.ZodTypeAny;
  adminOnly?: boolean;
  merchantOwned?: boolean;
  customerOwned?: string;
  searchFields?: string[];
  populate?: string;
  beforeCreate?: (payload: Record<string, any>, req: any) => Promise<void> | void;
  beforeUpdate?: (item: any, payload: Record<string, any>, req: any) => Promise<void> | void;
};

export const crudRoutes = (options: CrudOptions) => {
  const router = Router();
  const guards = options.adminOnly ? [requireAuth, authorize("system_admin", "admin")] : [requireAuth];

  router.get(
    "/",
    ...guards,
    asyncHandler(async (req, res) => {
      const { limit, skip, page } = pagination(req.query);
      const filter: Record<string, unknown> = {};
      if (options.merchantOwned) filter.merchantId = req.auth?.merchantId;
      if (options.customerOwned) filter[options.customerOwned] = req.auth?.id;
      Object.assign(filter, searchFilter(req.query.q, options.searchFields ?? []));
      const query = options.model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
      if (options.populate) query.populate(options.populate);
      const [items, total] = await Promise.all([
        query,
        options.model.countDocuments(filter)
      ]);
      ok(res, { items, page, limit, total });
    })
  );

  router.get(
    "/:id",
    ...guards,
    asyncHandler(async (req, res) => {
      const item = await options.model.findById(req.params.id);
      if (!item) throw new ApiError(404, `${options.entityType} not found`);
      if (options.merchantOwned && String(item.merchantId) !== req.auth?.merchantId) throw new ApiError(403, "Forbidden");
      if (options.customerOwned && String(item[options.customerOwned]) !== req.auth?.id) throw new ApiError(403, "Forbidden");
      ok(res, item);
    })
  );

  router.post(
    "/",
    ...guards,
    validate(z.object({ body: options.createSchema, query: z.any(), params: z.any() })),
    asyncHandler(async (req, res) => {
      const payload = { ...req.body };
      if (options.merchantOwned) payload.merchantId = req.auth?.merchantId;
      if (options.customerOwned) payload[options.customerOwned] = req.auth?.id;
      await options.beforeCreate?.(payload, req);
      const item = await options.model.create(payload);
      req.audit = { action: `${options.entityType.toUpperCase()}_CREATED`, entityType: options.entityType, entityId: item._id, afterData: item };
      created(res, item);
    })
  );

  router.patch(
    "/:id",
    ...guards,
    validate(z.object({ body: options.updateSchema, query: z.any(), params: z.any() })),
    asyncHandler(async (req, res) => {
      const item = await options.model.findById(req.params.id);
      if (!item) throw new ApiError(404, `${options.entityType} not found`);
      if (options.merchantOwned && String(item.merchantId) !== req.auth?.merchantId) throw new ApiError(403, "Forbidden");
      if (options.customerOwned && String(item[options.customerOwned]) !== req.auth?.id) throw new ApiError(403, "Forbidden");
      const beforeData = item.toObject();
      await options.beforeUpdate?.(item, req.body, req);
      Object.assign(item, req.body);
      await item.save();
      req.audit = { action: `${options.entityType.toUpperCase()}_UPDATED`, entityType: options.entityType, entityId: item._id, beforeData, afterData: item };
      ok(res, item);
    })
  );

  router.delete(
    "/:id",
    ...guards,
    asyncHandler(async (req, res) => {
      const item = await options.model.findById(req.params.id);
      if (!item) throw new ApiError(404, `${options.entityType} not found`);
      if (options.merchantOwned && String(item.merchantId) !== req.auth?.merchantId) throw new ApiError(403, "Forbidden");
      if (options.customerOwned && String(item[options.customerOwned]) !== req.auth?.id) throw new ApiError(403, "Forbidden");
      if ("deletedAt" in item) item.deletedAt = new Date();
      else await item.deleteOne();
      if ("deletedAt" in item) await item.save();
      req.audit = { action: `${options.entityType.toUpperCase()}_DELETED`, entityType: options.entityType, entityId: item._id, beforeData: item };
      ok(res, { success: true });
    })
  );

  return router;
};

export const objectId = z.string().regex(/^[a-f\d]{24}$/i);
export const fulfillmentSchema = z.array(z.enum(["pickup", "delivery"])).min(1);
export const pageQuery = z.object({ page: z.coerce.number().optional(), limit: z.coerce.number().optional() }).passthrough();
