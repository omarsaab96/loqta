import { Router } from "express";
import { z } from "zod";
import { asyncHandler, ok } from "../../utils/http.js";
import { crudRoutes } from "../common/crud.js";
import { Currency } from "./currency.model.js";

const schema = z.object({
  code: z.string().min(2).max(8).transform((value) => value.trim().toUpperCase()),
  name: z.string().min(2),
  symbol: z.string().optional(),
  rateToDefault: z.number().positive().default(1),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0)
});

export const currencyRoutes = Router();

const ensureSingleDefault = async (payload: Record<string, any>, currentId?: unknown) => {
  if (!payload.isDefault) return;
  await Currency.updateMany({ _id: { $ne: currentId } }, { isDefault: false });
  payload.isActive = true;
};

currencyRoutes.get("/active", asyncHandler(async (_req, res) => {
  ok(res, await Currency.find({ isActive: true }).sort({ sortOrder: 1, code: 1 }));
}));

currencyRoutes.get("/default", asyncHandler(async (_req, res) => {
  ok(res, await Currency.findOne({ isDefault: true, isActive: true }) ?? await Currency.findOne({ isActive: true }).sort({ sortOrder: 1, code: 1 }));
}));

currencyRoutes.use("/", crudRoutes({
  model: Currency,
  entityType: "currency",
  createSchema: schema,
  updateSchema: schema.partial(),
  adminOnly: true,
  searchFields: ["code", "name", "symbol"],
  beforeCreate: (payload) => ensureSingleDefault(payload),
  beforeUpdate: (item, payload) => ensureSingleDefault(payload, item._id)
}));
