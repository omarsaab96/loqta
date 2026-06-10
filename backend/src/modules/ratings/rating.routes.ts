import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { searchFilter } from "../common/crud.js";
import { Order } from "../orders/order.model.js";
import { Rating } from "./rating.model.js";

export const ratingRoutes = Router();

ratingRoutes.post("/", requireAuth, authorize("customer"), validate(z.object({ body: z.object({ orderId: z.string(), rating: z.number().min(1).max(5), comment: z.string().optional() }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.body.orderId, customerId: req.auth!.id, status: { $in: ["completed", "picked_up", "delivered"] } });
  if (!order) throw new ApiError(409, "Only completed orders can be rated");
  const rating = await Rating.create({ ...req.body, customerId: req.auth!.id, merchantId: order.merchantId, branchId: order.branchId, isPublic: false });
  ok(res, rating, 201);
}));

ratingRoutes.get("/merchant", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { merchantId: req.auth!.merchantId, ...searchFilter(req.query.q, ["comment"]) };
  const [items, total, averageResult] = await Promise.all([
    Rating.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Rating.countDocuments(filter),
    Rating.aggregate([
      { $match: filter },
      { $group: { _id: null, average: { $avg: "$rating" } } }
    ])
  ]);
  ok(res, { average: averageResult[0]?.average ?? 0, items, total, page, limit });
}));

ratingRoutes.get("/merchant/export", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const filter = { merchantId: req.auth!.merchantId, ...searchFilter(req.query.q, ["comment"]) };
  const ratings = await Rating.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "merchant-ratings.csv", ratings.map((rating) => ({
    rating: rating.rating,
    comment: rating.comment,
    isPublic: rating.isPublic,
    orderId: rating.orderId,
    createdAt: rating.createdAt
  })));
}));

ratingRoutes.get("/admin", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = searchFilter(req.query.q, ["comment"]);
  const [items, total] = await Promise.all([
    Rating.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Rating.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

ratingRoutes.get("/admin/export", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const filter = searchFilter(req.query.q, ["comment"]);
  const ratings = await Rating.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "ratings.csv", ratings.map((rating) => ({
    rating: rating.rating,
    comment: rating.comment,
    merchantId: rating.merchantId,
    customerId: rating.customerId,
    orderId: rating.orderId,
    isPublic: rating.isPublic,
    createdAt: rating.createdAt
  })));
}));
