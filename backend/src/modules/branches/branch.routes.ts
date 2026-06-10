import { z } from "zod";
import { Router } from "express";
import { asyncHandler, ok, pagination } from "../../utils/http.js";
import { Branch } from "./branch.model.js";
import { crudRoutes } from "../common/crud.js";

const schema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  area: z.string().optional(),
  location: z.object({ type: z.literal("Point").optional(), coordinates: z.tuple([z.number(), z.number()]) }).optional(),
  openingHours: z.array(z.any()).default([]),
  fulfillmentMethods: z.array(z.enum(["pickup", "delivery"])).default(["pickup", "delivery"]),
  isActive: z.boolean().default(true)
});

const normalizeLocation = (payload: Record<string, any>) => {
  if (!payload.location) return;
  payload.location = { type: "Point", coordinates: payload.location.coordinates };
};

export const branchRoutes = Router();
branchRoutes.get("/merchant/:merchantId", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { merchantId: req.params.merchantId, isActive: true };
  const [items, total] = await Promise.all([
    Branch.find(filter).skip(skip).limit(limit),
    Branch.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
branchRoutes.use("/", crudRoutes({
  model: Branch,
  entityType: "branch",
  createSchema: schema,
  updateSchema: schema.partial(),
  merchantOwned: true,
  searchFields: ["name", "slug", "phone", "address", "city", "area"],
  beforeCreate: normalizeLocation,
  beforeUpdate: (_item, payload) => normalizeLocation(payload)
}));
