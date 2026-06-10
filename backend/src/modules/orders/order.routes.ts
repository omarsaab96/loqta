import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { Inventory } from "../inventory/inventory.model.js";
import { searchFilter } from "../common/crud.js";
import { Order } from "./order.model.js";

export const orderRoutes = Router();

orderRoutes.get("/mine", requireAuth, authorize("customer"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { customerId: req.auth!.id, ...searchFilter(req.query.q, ["orderNumber", "status", "fulfillmentMethod", "currency", "pickupCode", "items.productSnapshot.name"]) };
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

orderRoutes.get("/merchant", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { merchantId: req.auth!.merchantId, ...searchFilter(req.query.q, ["orderNumber", "status", "fulfillmentMethod", "currency", "pickupCode", "items.productSnapshot.name"]) };
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

orderRoutes.get("/admin", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = searchFilter(req.query.q, ["orderNumber", "status", "fulfillmentMethod", "currency", "pickupCode", "items.productSnapshot.name"]);
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

orderRoutes.get("/merchant/export", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const filter = { merchantId: req.auth!.merchantId, ...searchFilter(req.query.q, ["orderNumber", "status", "fulfillmentMethod", "currency", "pickupCode", "items.productSnapshot.name"]) };
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "merchant-orders.csv", orders.map((order) => ({
    orderNumber: order.orderNumber,
    status: order.status,
    fulfillmentMethod: order.fulfillmentMethod,
    total: order.total,
    currency: order.currency,
    items: order.items.length,
    customer: (order.customerSnapshot as any)?.name ?? "",
    createdAt: order.createdAt
  })));
}));

orderRoutes.get("/admin/export", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const filter = searchFilter(req.query.q, ["orderNumber", "status", "fulfillmentMethod", "currency", "pickupCode", "items.productSnapshot.name"]);
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "orders.csv", orders.map((order) => ({
    orderNumber: order.orderNumber,
    status: order.status,
    merchant: (order.merchantSnapshot as any)?.name ?? "",
    customer: (order.customerSnapshot as any)?.name ?? "",
    fulfillmentMethod: order.fulfillmentMethod,
    total: order.total,
    currency: order.currency,
    items: order.items.length,
    createdAt: order.createdAt
  })));
}));

const statusBody = z.object({ status: z.enum(["accepted", "rejected", "ready_for_pickup", "picked_up", "cancelled", "expired", "completed", "out_for_delivery", "delivered"]), note: z.string().optional() });

orderRoutes.patch("/:id/status", requireAuth, authorize("merchant", "system_admin", "admin"), validate(z.object({ body: statusBody, query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.auth!.role === "merchant" && String(order.merchantId) !== req.auth!.merchantId) throw new ApiError(403, "Forbidden");
  if (["cancelled", "expired", "rejected"].includes(req.body.status) && !["cancelled", "expired", "rejected"].includes(order.status)) {
    for (const item of order.items as any[]) {
      await Inventory.findByIdAndUpdate(item.inventoryId, { $inc: { quantityReserved: -item.quantity, quantityAvailable: item.quantity } });
    }
  }
  if (["picked_up", "completed", "delivered"].includes(req.body.status) && !["picked_up", "completed", "delivered"].includes(order.status)) {
    for (const item of order.items as any[]) {
      await Inventory.findByIdAndUpdate(item.inventoryId, { $inc: { quantityReserved: -item.quantity, quantitySold: item.quantity } });
    }
  }
  order.status = req.body.status;
  order.statusHistory.push({ status: req.body.status, changedBy: req.auth!.id, note: req.body.note });
  await order.save();
  req.audit = { action: "ORDER_STATUS_CHANGED", entityType: "order", entityId: order._id, afterData: order };
  ok(res, order);
}));

orderRoutes.post("/verify-pickup", requireAuth, authorize("merchant"), validate(z.object({ body: z.object({ pickupCode: z.string().min(4) }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const order = await Order.findOne({ merchantId: req.auth!.merchantId, pickupCode: req.body.pickupCode });
  if (!order) throw new ApiError(404, "Pickup code not found");
  ok(res, order);
}));
