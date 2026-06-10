import { z } from "zod";
import { Router } from "express";
import { asyncHandler, ok } from "../../utils/http.js";
import { crudRoutes } from "../common/crud.js";
import { Unit } from "./unit.model.js";

const schema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  isActive: z.boolean().default(true),
  sortOrder: z.number().default(0)
});

export const unitRoutes = Router();
unitRoutes.get("/active", asyncHandler(async (_req, res) => {
  ok(res, await Unit.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }));
}));
unitRoutes.use("/", crudRoutes({ model: Unit, entityType: "unit", createSchema: schema, updateSchema: schema.partial(), adminOnly: true, searchFields: ["name", "code"] }));
