import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { Event } from "../analytics/event.model.js";
import { Favorite } from "./favorite.model.js";

export const favoriteRoutes = Router();
favoriteRoutes.use(requireAuth, authorize("customer"));

favoriteRoutes.get("/", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { customerId: req.auth!.id };
  const [items, total] = await Promise.all([
    Favorite.find(filter).populate("merchantId productId").skip(skip).limit(limit),
    Favorite.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
favoriteRoutes.post("/", validate(z.object({ body: z.object({ type: z.enum(["merchant", "product"]), merchantId: z.string(), productId: z.string().optional() }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const favorite = await Favorite.findOneAndUpdate({ customerId: req.auth!.id, type: req.body.type, merchantId: req.body.merchantId, productId: req.body.productId }, { $setOnInsert: { ...req.body, customerId: req.auth!.id } }, { upsert: true, new: true });
  await Event.create({ type: "favorite_added", userId: req.auth!.id, merchantId: req.body.merchantId, productId: req.body.productId });
  ok(res, favorite, 201);
}));
favoriteRoutes.delete("/:id", asyncHandler(async (req, res) => {
  await Favorite.deleteOne({ _id: req.params.id, customerId: req.auth!.id });
  ok(res, { success: true });
}));
