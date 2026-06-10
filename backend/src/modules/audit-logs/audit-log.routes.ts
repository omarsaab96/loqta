import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { asyncHandler, ok, pagination } from "../../utils/http.js";
import { AuditLog } from "./audit-log.model.js";
import { User } from "../users/user.model.js";

export const auditLogRoutes = Router();
auditLogRoutes.use(requireAuth, authorize("system_admin"));

const auditFilter = async (query: Record<string, unknown>) => {
  const filter: Record<string, unknown> = {};
  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    const actors = await User.find({
      $or: ["name", "email", "phone", "role"].map((field) => ({ [field]: regex }))
    }).select("_id");
    filter.$or = [
      "actorRole",
      "action",
      "entityType",
      "ipAddress",
      "userAgent",
      "afterData.name",
      "afterData.title",
      "afterData.body",
      "afterData.email",
      "afterData.phone",
      "afterData.slug",
      "afterData.status",
      "afterData.type",
      "afterData.target",
      "beforeData.name",
      "beforeData.title",
      "beforeData.body",
      "beforeData.email",
      "beforeData.phone",
      "beforeData.slug",
      "beforeData.status",
      "beforeData.type",
      "beforeData.target",
      "metadata.method",
      "metadata.path"
    ].map((field) => ({ [field]: regex }));
    if (/^[a-f\d]{24}$/i.test(q)) (filter.$or as Record<string, unknown>[]).push({ entityId: q }, { actorId: q });
    if (actors.length) (filter.$or as Record<string, unknown>[]).push({ actorId: { $in: actors.map((actor) => actor._id) } });
  }
  if (typeof query.actorId === "string" && /^[a-f\d]{24}$/i.test(query.actorId)) filter.actorId = query.actorId;
  if (typeof query.actorRole === "string" && query.actorRole.trim()) filter.actorRole = query.actorRole.trim();
  if (typeof query.action === "string" && query.action.trim()) filter.action = query.action.trim();
  const createdAt: Record<string, Date> = {};
  if (typeof query.dateFrom === "string" && query.dateFrom) {
    const date = new Date(query.dateFrom);
    if (!Number.isNaN(date.getTime())) createdAt.$gte = date;
  }
  if (typeof query.dateTo === "string" && query.dateTo) {
    const date = new Date(query.dateTo);
    if (!Number.isNaN(date.getTime())) createdAt.$lte = date;
  }
  if (Object.keys(createdAt).length) filter.createdAt = createdAt;
  return filter;
};

auditLogRoutes.get("/", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = await auditFilter(req.query);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).populate("actorId", "name email phone role").sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
auditLogRoutes.get("/actions", asyncHandler(async (_req, res) => ok(res, await AuditLog.distinct("action"))));
auditLogRoutes.get("/export", asyncHandler(async (req, res) => {
  const logs = await AuditLog.find(await auditFilter(req.query)).populate("actorId", "name email phone role").sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "audit-logs.csv", logs.map((log) => ({
    createdAt: log.createdAt,
    actor: (log.actorId as any)?.name ?? "",
    actorRole: log.actorRole ?? (log.actorId as any)?.role ?? "",
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    ipAddress: log.ipAddress,
    requestId: (log.metadata as any)?.requestId,
    path: (log.metadata as any)?.path
  })));
}));
auditLogRoutes.delete("/:id", asyncHandler(async (req, res) => {
  await AuditLog.deleteOne({ _id: req.params.id });
  ok(res, { success: true });
}));
