import mongoose from "mongoose";
import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { ApiError, asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { orderNumber, pickupCode } from "../../utils/ids.js";
import { Cart } from "./cart.model.js";
import { Inventory } from "../inventory/inventory.model.js";
import { Merchant } from "../merchants/merchant.model.js";
import { Product } from "../products/product.model.js";
import { Order } from "../orders/order.model.js";
import { Event } from "../analytics/event.model.js";

export const cartRoutes = Router();
cartRoutes.use(requireAuth, authorize("customer"));

const addItem = z.object({ inventoryId: z.string(), quantity: z.number().int().min(1).default(1) });

const recalc = (items: any[]) => items.reduce((sum, item) => sum + item.unitPriceSnapshot * item.quantity, 0);

cartRoutes.get("/", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { customerId: req.auth!.id, status: "active" };
  const [items, total] = await Promise.all([
    Cart.find(filter).populate("items.productId merchantId branchId").skip(skip).limit(limit),
    Cart.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

cartRoutes.post("/items", validate(z.object({ body: addItem, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const inventory = await Inventory.findById(req.body.inventoryId);
  if (!inventory || inventory.status !== "active" || inventory.quantityAvailable < req.body.quantity) throw new ApiError(409, "Inventory is unavailable");
  const merchant = await Merchant.findById(inventory.merchantId);
  if (!merchant || merchant.status !== "approved") throw new ApiError(409, "Merchant is not available");
  const product = await Product.findById(inventory.productId);
  if (!product || product.status !== "Published") throw new ApiError(409, "Product is not available");
  const cart = await Cart.findOneAndUpdate(
    { customerId: req.auth!.id, merchantId: inventory.merchantId, branchId: inventory.branchId ?? null, status: "active" },
    { $setOnInsert: { customerId: req.auth!.id, merchantId: inventory.merchantId, branchId: inventory.branchId ?? null, status: "active" } },
    { upsert: true, new: true }
  );
  const existing = cart.items.find((item: any) => String(item.inventoryId) === String(inventory._id));
  if (existing) existing.quantity += req.body.quantity;
  else cart.items.push({
    inventoryId: inventory._id,
    productId: product._id,
    variant: inventory.variant,
    quantity: req.body.quantity,
    unitPriceSnapshot: inventory.discountedPrice,
    productSnapshot: { name: product.name, image: product.coverImage, description: product.shortDescription }
  });
  cart.subtotal = recalc(cart.items);
  await cart.save();
  await Event.create({ type: "add_to_cart", userId: req.auth!.id, merchantId: inventory.merchantId, productId: product._id, inventoryId: inventory._id });
  ok(res, cart);
}));

cartRoutes.patch("/:cartId/items/:itemId", validate(z.object({ body: z.object({ quantity: z.number().int().min(1) }), query: z.any(), params: z.object({ cartId: z.string(), itemId: z.string() }) })), asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ _id: req.params.cartId, customerId: req.auth!.id, status: "active" });
  if (!cart) throw new ApiError(404, "Cart not found");
  const item = cart.items.id(req.params.itemId);
  if (!item) throw new ApiError(404, "Cart item not found");
  item.quantity = req.body.quantity;
  cart.subtotal = recalc(cart.items);
  await cart.save();
  ok(res, cart);
}));

cartRoutes.delete("/:cartId/items/:itemId", asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ _id: req.params.cartId, customerId: req.auth!.id, status: "active" });
  if (!cart) throw new ApiError(404, "Cart not found");
  cart.items.pull(req.params.itemId);
  cart.subtotal = recalc(cart.items);
  await cart.save();
  ok(res, cart);
}));

cartRoutes.post("/:cartId/checkout", validate(z.object({ body: z.object({ fulfillmentMethod: z.enum(["pickup", "delivery"]), deliveryAddressId: z.string().optional() }), query: z.any(), params: z.object({ cartId: z.string() }) })), asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  let order;
  await session.withTransaction(async () => {
    const cart = await Cart.findOne({ _id: req.params.cartId, customerId: req.auth!.id, status: "active" }).session(session);
    if (!cart || cart.items.length === 0) throw new ApiError(404, "Active cart not found");
    const merchant = await Merchant.findById(cart.merchantId).session(session);
    if (!merchant || merchant.status !== "approved" || !merchant.fulfillmentMethods.includes(req.body.fulfillmentMethod)) throw new ApiError(409, "Merchant cannot fulfill this order");
    const orderItems = [];
    let subtotal = 0;
    for (const item of cart.items as any[]) {
      const inventory = await Inventory.findById(item.inventoryId).session(session);
      if (!inventory || inventory.status !== "active") throw new ApiError(409, `Inventory unavailable for ${item.productSnapshot.name}`);
      if (inventory.discountedPrice !== item.unitPriceSnapshot) throw new ApiError(409, `Price changed for ${item.productSnapshot.name}`);
      if (inventory.quantityAvailable < item.quantity) throw new ApiError(409, `Insufficient stock for ${item.productSnapshot.name}`);
      inventory.quantityAvailable -= item.quantity;
      inventory.quantityReserved += item.quantity;
      await inventory.save({ session });
      const totalPrice = item.quantity * inventory.discountedPrice;
      subtotal += totalPrice;
      orderItems.push({ inventoryId: inventory._id, productId: item.productId, variant: item.variant, quantity: item.quantity, unitPrice: inventory.discountedPrice, totalPrice, productSnapshot: item.productSnapshot });
    }
    const code = req.body.fulfillmentMethod === "pickup" ? pickupCode() : undefined;
    order = await Order.create([{
      orderNumber: orderNumber(),
      customerId: req.auth!.id,
      merchantId: cart.merchantId,
      branchId: cart.branchId,
      fulfillmentMethod: req.body.fulfillmentMethod,
      items: orderItems,
      subtotal,
      total: subtotal,
      pickupCode: code,
      pickupQrCode: code ? JSON.stringify({ type: "loqta_pickup", code }) : undefined,
      pickupExpiresAt: code ? new Date(Date.now() + 48 * 60 * 60 * 1000) : undefined,
      deliveryAddressId: req.body.deliveryAddressId,
      statusHistory: [{ status: "pending", changedBy: req.auth!.id }]
    }], { session }).then((docs) => docs[0]);
    cart.status = "checked_out";
    await cart.save({ session });
    await Event.create([{ type: "checkout_started", userId: req.auth!.id, merchantId: cart.merchantId }, { type: "order_created", userId: req.auth!.id, merchantId: cart.merchantId, orderId: order._id }], { session });
  });
  await session.endSession();
  req.audit = { action: "ORDER_CREATED", entityType: "order", entityId: (order as any)._id, afterData: order };
  ok(res, order, 201);
}));
