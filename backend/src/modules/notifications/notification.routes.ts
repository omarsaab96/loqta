import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { requireAuth } from "../../middlewares/auth.js";
import { authorize } from "../../middlewares/auth.js";
import { asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { verifyAccessToken } from "../../utils/security.js";
import { searchFilter } from "../common/crud.js";
import { User, roles } from "../users/user.model.js";
import { DeviceToken, Notification, NotificationSend } from "./notification.model.js";

export const notificationRoutes = Router();
const notificationClients = new Map<string, Set<Response>>();

const emitNotificationChange = (userIds: string[]) => {
  for (const userId of userIds) {
    const clients = notificationClients.get(userId);
    if (!clients) continue;
    for (const client of clients) {
      client.write(`event: notifications.changed\ndata: {}\n\n`);
    }
  }
};

notificationRoutes.get("/stream", asyncHandler(async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const decoded = verifyAccessToken(token) as { sub: string };
  const user = await User.findOne({ _id: decoded.sub, isActive: true, deletedAt: null }).select("_id");
  if (!user) {
    res.status(401).end();
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  res.write(`event: connected\ndata: {}\n\n`);

  const userId = String(user._id);
  const clients = notificationClients.get(userId) ?? new Set<Response>();
  clients.add(res);
  notificationClients.set(userId, clients);

  const keepAlive = setInterval(() => res.write(`: keep-alive\n\n`), 25000);
  req.on("close", () => {
    clearInterval(keepAlive);
    clients.delete(res);
    if (!clients.size) notificationClients.delete(userId);
  });
}));

notificationRoutes.use(requireAuth);

notificationRoutes.post("/device-tokens", validate(z.object({ body: z.object({ token: z.string().min(6), platform: z.enum(["ios", "android", "web"]) }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const token = await DeviceToken.findOneAndUpdate({ userId: req.auth!.id, token: req.body.token }, { ...req.body, userId: req.auth!.id, active: true }, { upsert: true, new: true });
  ok(res, token, 201);
}));

const sendBody = z.object({
  title: z.string().min(2),
  body: z.string().min(2),
  type: z.enum(["test", "promotion", "announcement"]).default("announcement"),
  target: z.enum(["all", "roles", "users"]),
  roles: z.array(z.enum(roles)).default([]),
  userIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).default([])
}).refine((value) => value.target !== "roles" || value.roles.length > 0, "Select at least one role")
  .refine((value) => value.target !== "users" || value.userIds.length > 0, "Select at least one user");

notificationRoutes.post("/admin/send", authorize("system_admin", "admin"), validate(z.object({ body: sendBody, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = { isActive: true, deletedAt: null };
  if (req.body.target === "roles") filter.role = { $in: req.body.roles };
  if (req.body.target === "users") filter._id = { $in: req.body.userIds };

  const users = await User.find(filter).select("_id");
  const recipientIds = users.map((user) => String(user._id));
  const notifications = users.map((user) => ({
    userId: user._id,
    title: req.body.title,
    body: req.body.body,
    type: req.body.type,
    data: { sentBy: req.auth!.id, target: req.body.target }
  }));

  if (notifications.length) await Notification.insertMany(notifications);
  emitNotificationChange(recipientIds);
  const sendRecord = await NotificationSend.create({
    title: req.body.title,
    body: req.body.body,
    type: req.body.type,
    target: req.body.target,
    roles: req.body.roles,
    userIds: req.body.userIds,
    recipientCount: notifications.length,
    sentBy: req.auth!.id
  });
  req.audit = {
    action: "NOTIFICATION_SENT",
    entityType: "notification",
    entityId: sendRecord._id,
    actorId: req.auth!.id,
    actorRole: req.auth!.role,
    afterData: {
      title: req.body.title,
      body: req.body.body,
      type: req.body.type,
      target: req.body.target,
      count: notifications.length
    }
  };
  ok(res, { sent: notifications.length, send: sendRecord });
}));

notificationRoutes.get("/admin/sent", authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = searchFilter(req.query.q, ["title", "body", "type", "target"]);
  const [items, total] = await Promise.all([
    NotificationSend.find(filter)
      .populate("sentBy", "name email phone role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    NotificationSend.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

notificationRoutes.get("/unread-count", asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ userId: req.auth!.id, readAt: { $exists: false } });
  ok(res, { count });
}));

notificationRoutes.get("/", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { userId: req.auth!.id, ...searchFilter(req.query.q, ["title", "body", "type"]) };
  const [items, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
notificationRoutes.patch("/read-all", asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ userId: req.auth!.id, readAt: { $exists: false } }, { readAt: new Date() });
  emitNotificationChange([req.auth!.id]);
  ok(res, { modified: result.modifiedCount });
}));
notificationRoutes.patch("/:id/read", asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.auth!.id }, { readAt: new Date() }, { new: true });
  emitNotificationChange([req.auth!.id]);
  ok(res, notification);
}));
