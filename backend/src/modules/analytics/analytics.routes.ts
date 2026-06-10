import { Router } from "express";
import mongoose, { Types } from "mongoose";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { clearRecentErrors, syncRecentErrorsFromIncidents } from "../../middlewares/error.js";
import { getRequestMetrics } from "../../middlewares/metrics.js";
import { asyncHandler, ok } from "../../utils/http.js";
import { Inventory } from "../inventory/inventory.model.js";
import { Currency } from "../currencies/currency.model.js";
import { Merchant } from "../merchants/merchant.model.js";
import { Order } from "../orders/order.model.js";
import { PasswordResetToken } from "../auth/password-reset-token.model.js";
import { Product } from "../products/product.model.js";
import { Report } from "../reports/report.model.js";
import { SystemIncident } from "../system-incidents/system-incident.model.js";
import { User } from "../users/user.model.js";
import { Event } from "./event.model.js";

export const analyticsRoutes = Router();
analyticsRoutes.use(requireAuth);

const completedStatuses = ["completed", "picked_up", "delivered"];

const defaultCurrency = async () => Currency.findOne({ isDefault: true, isActive: true }) ?? Currency.findOne({ isActive: true }).sort({ sortOrder: 1, code: 1 });
const activeCurrencyCodes = async () => (await Currency.find({ isActive: true }).select("code").sort({ sortOrder: 1, code: 1 })).map((currency) => currency.code);
const dateWindow = (query: Record<string, unknown>) => {
  const from = typeof query.dateFrom === "string" && query.dateFrom ? new Date(query.dateFrom) : null;
  const to = typeof query.dateTo === "string" && query.dateTo ? new Date(query.dateTo) : null;
  if (to && typeof query.dateTo === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo)) to.setHours(23, 59, 59, 999);
  const validFrom = from && !Number.isNaN(from.getTime()) ? from : null;
  const validTo = to && !Number.isNaN(to.getTime()) ? to : null;
  return { from: validFrom, to: validTo };
};
const dateRangeFilter = (query: Record<string, unknown>) => {
  const createdAt: Record<string, Date> = {};
  const window = dateWindow(query);
  if (window.from) createdAt.$gte = window.from;
  if (window.to) createdAt.$lte = window.to;
  return Object.keys(createdAt).length ? { createdAt } : {};
};

const previousPeriodFilter = (query: Record<string, unknown>) => {
  const window = dateWindow(query);
  if (!window.from || !window.to) return null;
  const duration = window.to.getTime() - window.from.getTime();
  if (duration <= 0) return null;
  const previousTo = new Date(window.from.getTime() - 1);
  const previousFrom = new Date(previousTo.getTime() - duration);
  return { createdAt: { $gte: previousFrom, $lte: previousTo } };
};

const percentChange = (current: number, previous: number) => {
  if (!previous) return current ? 100 : 0;
  return ((current - previous) / previous) * 100;
};

const revenueInCurrency = async (match: Record<string, unknown>, targetCode?: string) => {
  const currencies = await Currency.find({ isActive: true });
  const fallbackCurrency = await defaultCurrency();
  const target = currencies.find((currency) => currency.code === targetCode) ?? fallbackCurrency ?? currencies[0];
  const targetRate = target?.rateToDefault || 1;
  const rates = new Map(currencies.map((currency) => [currency.code, currency.rateToDefault || 1]));
  const totals = await Order.aggregate([
    { $match: { ...match, status: { $in: completedStatuses } } },
    { $group: { _id: "$currency", total: { $sum: "$total" } } }
  ]);
  const revenue = totals.reduce((sum, item) => {
    const sourceRate = rates.get(item._id) ?? targetRate;
    return sum + (item.total * sourceRate) / targetRate;
  }, 0);
  return { revenue, currency: target?.code ?? "" };
};

const averageCompletedOrderValue = async (match: Record<string, unknown>) => {
  const [result] = await Order.aggregate([
    { $match: { ...match, status: { $in: completedStatuses } } },
    { $group: { _id: null, average: { $avg: "$total" } } }
  ]);
  return Number(result?.average ?? 0);
};

analyticsRoutes.get("/admin", authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const periodFilter = dateRangeFilter(req.query);
  const previousFilter = previousPeriodFilter(req.query);
  const revenueResult = await revenueInCurrency(periodFilter, typeof req.query.currency === "string" ? req.query.currency : undefined);
  const previousRevenueResult = previousFilter ? await revenueInCurrency(previousFilter, revenueResult.currency) : { revenue: 0, currency: revenueResult.currency };
  const [
    orders,
    previousOrders,
    revenue,
    averageOrderValue,
    previousAverageOrderValue,
    events,
    lowStock,
    lowStockCount,
    usersTotal,
    activeUsers,
    usersByRole,
    ordersByStatus,
    merchantsTotal,
    merchantsByStatus,
    verificationPending,
    productsTotal,
    productsByStatus,
    openReports,
    databasePing
  ] = await Promise.all([
    Order.countDocuments(periodFilter),
    previousFilter ? Order.countDocuments(previousFilter) : Promise.resolve(0),
    Promise.resolve(revenueResult),
    averageCompletedOrderValue(periodFilter),
    previousFilter ? averageCompletedOrderValue(previousFilter) : Promise.resolve(0),
    Event.aggregate([{ $match: periodFilter }, { $group: { _id: "$type", count: { $sum: 1 } } }]),
    Inventory.find({ quantityAvailable: { $lte: 5 }, status: "active" }).limit(20),
    Inventory.countDocuments({ quantityAvailable: { $lte: 5 }, status: "active" }),
    User.countDocuments({ deletedAt: null, ...periodFilter }),
    User.countDocuments({ deletedAt: null, isActive: true, ...periodFilter }),
    User.aggregate([{ $match: { deletedAt: null, ...periodFilter } }, { $group: { _id: "$role", count: { $sum: 1 }, lastLoginAt: { $max: "$lastLoginAt" } } }]),
    Order.aggregate([{ $match: periodFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Merchant.countDocuments({ deletedAt: null, ...periodFilter }),
    Merchant.aggregate([{ $match: { deletedAt: null, ...periodFilter } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Merchant.countDocuments({ deletedAt: null, "verification.status": "pending" }),
    Product.countDocuments({ deletedAt: null, ...periodFilter }),
    Product.aggregate([{ $match: { deletedAt: null, ...periodFilter } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Report.countDocuments({ status: { $in: ["open", "under_review"] }, ...periodFilter }),
    mongoose.connection.db?.admin().ping().then(() => true).catch(() => false) ?? Promise.resolve(false)
  ]);
  const [recentErrors, openIncidents, resolvedIncidents] = await Promise.all([
    syncRecentErrorsFromIncidents(),
    SystemIncident.countDocuments({ status: "open" }),
    SystemIncident.countDocuments({ status: "resolved" })
  ]);
  const healthChecks = [
    { key: "server", label: "Backend server", status: "ok", detail: "Analytics endpoint responded" },
    { key: "database", label: "Database", status: databasePing && mongoose.connection.readyState === 1 ? "ok" : "down", detail: mongoose.connection.readyState === 1 ? "Connected" : "Disconnected" },
    { key: "api", label: "API routes", status: "ok", detail: "Protected API mounted" },
    { key: "latency", label: "API latency", status: getRequestMetrics().averageResponseMs > 1000 ? "warning" : "ok", detail: `${Math.round(getRequestMetrics().averageResponseMs)} ms average` },
    { key: "errors", label: "Open API incidents", status: openIncidents ? "warning" : "ok", detail: openIncidents ? `${openIncidents} open incident${openIncidents === 1 ? "" : "s"}` : "No open incidents" }
  ];
  ok(res, {
    orders,
    revenue: revenue.revenue,
    currency: revenue.currency,
    averageOrderValue,
    comparison: {
      hasPreviousPeriod: Boolean(previousFilter),
      orders: { current: orders, previous: previousOrders, change: percentChange(orders, previousOrders) },
      revenue: { current: revenue.revenue, previous: previousRevenueResult.revenue, change: percentChange(revenue.revenue, previousRevenueResult.revenue) },
      averageOrderValue: { current: averageOrderValue, previous: previousAverageOrderValue, change: percentChange(averageOrderValue, previousAverageOrderValue) }
    },
    events,
    lowStock,
    lowStockCount,
    users: { total: usersTotal, active: activeUsers, byRole: usersByRole },
    ordersByStatus,
    merchants: { total: merchantsTotal, byStatus: merchantsByStatus, verificationPending },
    products: { total: productsTotal, byStatus: productsByStatus },
    reports: { open: openReports },
    period: { dateFrom: req.query.dateFrom ?? null, dateTo: req.query.dateTo ?? null },
    health: {
      allSystemsGo: healthChecks.every((check) => check.status === "ok"),
      checks: healthChecks,
      ops: {
        uptimeSeconds: Math.round(process.uptime()),
        memory: process.memoryUsage(),
        requests: getRequestMetrics()
      }
    },
    recentErrors,
    incidents: { open: openIncidents, resolved: resolvedIncidents }
  });
}));

analyticsRoutes.get("/admin/ops", authorize("system_admin", "admin"), asyncHandler(async (_req, res) => {
  const [databasePing, openIncidents, resolvedIncidents] = await Promise.all([
    mongoose.connection.db?.admin().ping().then(() => true).catch(() => false) ?? Promise.resolve(false),
    SystemIncident.countDocuments({ status: "open" }),
    SystemIncident.countDocuments({ status: "resolved" })
  ]);
  ok(res, {
    uptimeSeconds: Math.round(process.uptime()),
    memory: process.memoryUsage(),
    requests: getRequestMetrics(),
    database: { connected: mongoose.connection.readyState === 1, ping: databasePing },
    incidents: { open: openIncidents, resolved: resolvedIncidents }
  });
}));

analyticsRoutes.post("/admin/maintenance/cleanup", authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const dryRun = req.query.dryRun === "true" || req.body?.dryRun === true;
  const now = new Date();
  const oldIncidentDate = new Date(now.getTime() - 1000 * 60 * 60 * 24 * 30);
  const expiredResetFilter = { $or: [{ expiresAt: { $lte: now } }, { usedAt: { $ne: null } }] };
  const expiredInventoryFilter = { endAt: { $lte: now }, status: { $ne: "expired" } };
  const expiredProductFilter = { expireAt: { $lte: now }, status: { $ne: "Expired" }, deletedAt: null };
  const oldResolvedIncidentFilter = { status: "resolved", resolvedAt: { $lte: oldIncidentDate } };
  const counts = {
    passwordResetTokens: await PasswordResetToken.countDocuments(expiredResetFilter),
    inventoryExpired: await Inventory.countDocuments(expiredInventoryFilter),
    productsExpired: await Product.countDocuments(expiredProductFilter),
    oldResolvedIncidents: await SystemIncident.countDocuments(oldResolvedIncidentFilter)
  };
  if (!dryRun) {
    await Promise.all([
      PasswordResetToken.deleteMany(expiredResetFilter),
      Inventory.updateMany(expiredInventoryFilter, { $set: { status: "expired" } }),
      Product.updateMany(expiredProductFilter, { $set: { status: "Expired" } }),
      SystemIncident.deleteMany(oldResolvedIncidentFilter)
    ]);
    req.audit = { action: "run_system_cleanup", entityType: "SystemMaintenance", afterData: counts };
  }
  ok(res, { dryRun, ...counts });
}));

analyticsRoutes.post("/admin/errors/resolve", authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const openIncidentIds = await SystemIncident.find({ status: "open" }).select("_id");
  const resolvedAt = new Date();
  const result = await SystemIncident.updateMany(
    { status: "open" },
    {
      $set: {
        status: "resolved",
        resolvedBy: req.auth!.id,
        resolvedAt,
        resolutionNote: typeof req.body?.note === "string" ? req.body.note.trim() : "Acknowledged from dashboard"
      }
    }
  );
  clearRecentErrors();
  const databaseOk = await (mongoose.connection.db?.admin().ping().then(() => true).catch(() => false) ?? Promise.resolve(false));
  const healthChecks = [
    { key: "server", label: "Backend server", status: "ok", detail: "Analytics endpoint responded" },
    { key: "database", label: "Database", status: databaseOk && mongoose.connection.readyState === 1 ? "ok" : "down", detail: mongoose.connection.readyState === 1 ? "Connected" : "Disconnected" },
    { key: "api", label: "API routes", status: "ok", detail: "Protected API mounted" },
    { key: "errors", label: "Recent API errors", status: "ok", detail: "No recent errors" }
  ];
  req.audit = {
    action: "resolve_system_incidents",
    entityType: "SystemIncident",
    afterData: { resolvedCount: result.modifiedCount, resolvedAt },
    metadata: { incidentIds: openIncidentIds.map((incident) => incident._id) }
  };
  ok(res, {
    resolvedCount: result.modifiedCount,
    recentErrors: [],
    health: {
      allSystemsGo: healthChecks.every((check) => check.status === "ok"),
      checks: healthChecks
    }
  });
}));

analyticsRoutes.get("/merchant", authorize("merchant"), asyncHandler(async (req, res) => {
  const merchantId = req.auth!.merchantId;
  const merchantObjectId = new Types.ObjectId(merchantId);
  const periodFilter = dateRangeFilter(req.query);
  const previousFilter = previousPeriodFilter(req.query);
  const orderMatch = { merchantId: merchantObjectId, ...periodFilter };
  const eventMatch = { merchantId: merchantObjectId, ...periodFilter };
  const previousOrderMatch = previousFilter ? { merchantId: merchantObjectId, ...previousFilter } : null;
  const previousEventMatch = previousFilter ? { merchantId: merchantObjectId, ...previousFilter } : null;
  const merchant = await Merchant.findById(merchantId).select("currencies");
  const allowedCurrencies = merchant?.currencies?.length ? merchant.currencies : await activeCurrencyCodes();
  const requestedCurrency = typeof req.query.currency === "string" && allowedCurrencies.includes(req.query.currency) ? req.query.currency : allowedCurrencies[0];
  const revenueResult = await revenueInCurrency(orderMatch, requestedCurrency);
  const previousRevenueResult = previousOrderMatch ? await revenueInCurrency(previousOrderMatch, revenueResult.currency) : { revenue: 0, currency: revenueResult.currency };
  const [
    orders,
    previousOrders,
    revenue,
    averageOrderValue,
    previousAverageOrderValue,
    views,
    previousViews,
    lowStock,
    lowStockCount,
    ordersByStatus,
    productsTotal,
    productsByStatus,
    inventoryTotal,
    recentOrders,
    topProducts
  ] = await Promise.all([
    Order.countDocuments(orderMatch),
    previousOrderMatch ? Order.countDocuments(previousOrderMatch) : Promise.resolve(0),
    Promise.resolve(revenueResult),
    averageCompletedOrderValue(orderMatch),
    previousOrderMatch ? averageCompletedOrderValue(previousOrderMatch) : Promise.resolve(0),
    Event.countDocuments({ ...eventMatch, type: { $in: ["merchant_view", "product_view"] } }),
    previousEventMatch ? Event.countDocuments({ ...previousEventMatch, type: { $in: ["merchant_view", "product_view"] } }) : Promise.resolve(0),
    Inventory.find({ merchantId: merchantObjectId, quantityAvailable: { $lte: 5 }, status: "active" }).populate("productId", "name coverImage").limit(20),
    Inventory.countDocuments({ merchantId: merchantObjectId, quantityAvailable: { $lte: 5 }, status: "active" }),
    Order.aggregate([{ $match: orderMatch }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Product.countDocuments({ merchantId: merchantObjectId, deletedAt: null }),
    Product.aggregate([{ $match: { merchantId: merchantObjectId, deletedAt: null } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Inventory.countDocuments({ merchantId: merchantObjectId }),
    Order.find(orderMatch).select("orderNumber status total currency createdAt customerSnapshot").sort({ createdAt: -1 }).limit(5),
    Event.aggregate([
      { $match: { ...eventMatch, type: "product_view", productId: { $exists: true, $ne: null } } },
      { $group: { _id: "$productId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "product" } },
      { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
      { $project: { _id: 1, count: 1, name: { $ifNull: ["$product.name", "Unknown product"] }, coverImage: "$product.coverImage" } }
    ])
  ]);
  ok(res, {
    orders,
    revenue: revenue.revenue,
    currency: revenue.currency,
    averageOrderValue,
    comparison: {
      hasPreviousPeriod: Boolean(previousFilter),
      orders: { current: orders, previous: previousOrders, change: percentChange(orders, previousOrders) },
      revenue: { current: revenue.revenue, previous: previousRevenueResult.revenue, change: percentChange(revenue.revenue, previousRevenueResult.revenue) },
      views: { current: views, previous: previousViews, change: percentChange(views, previousViews) },
      averageOrderValue: { current: averageOrderValue, previous: previousAverageOrderValue, change: percentChange(averageOrderValue, previousAverageOrderValue) },
      conversionRate: {
        current: views ? (orders / views) * 100 : 0,
        previous: previousViews ? (previousOrders / previousViews) * 100 : 0,
        change: percentChange(views ? (orders / views) * 100 : 0, previousViews ? (previousOrders / previousViews) * 100 : 0)
      }
    },
    currencies: allowedCurrencies,
    views,
    lowStock,
    lowStockCount,
    ordersByStatus,
    products: { total: productsTotal, byStatus: productsByStatus },
    inventory: { total: inventoryTotal },
    recentOrders,
    topProducts,
    period: { dateFrom: req.query.dateFrom ?? null, dateTo: req.query.dateTo ?? null }
  });
}));
