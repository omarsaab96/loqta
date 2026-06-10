import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { searchFilter } from "../common/crud.js";
import { Report } from "./report.model.js";

export const reportRoutes = Router();

reportRoutes.post("/", requireAuth, validate(z.object({ body: z.object({ targetType: z.enum(["merchant", "product", "order", "customer"]), targetId: z.string(), reason: z.string().min(2), description: z.string().optional(), images: z.array(z.string()).optional() }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const report = await Report.create({ ...req.body, reporterId: req.auth!.id, reporterRole: req.auth!.role });
  req.audit = { action: "REPORT_CREATED", entityType: "report", entityId: report._id, afterData: report };
  ok(res, report, 201);
}));

reportRoutes.get("/admin", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = searchFilter(req.query.q, ["reporterRole", "targetType", "reason", "description", "status", "adminNotes"]);
  const [items, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Report.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
reportRoutes.get("/admin/export", requireAuth, authorize("system_admin", "admin"), asyncHandler(async (req, res) => {
  const filter = searchFilter(req.query.q, ["reporterRole", "targetType", "reason", "description", "status", "adminNotes"]);
  const reports = await Report.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "reports.csv", reports.map((report) => ({
    status: report.status,
    targetType: report.targetType,
    targetId: report.targetId,
    reporterRole: report.reporterRole,
    reason: report.reason,
    description: report.description,
    adminNotes: report.adminNotes,
    createdAt: report.createdAt,
    resolvedAt: report.resolvedAt
  })));
}));
reportRoutes.get("/merchant", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = { targetId: req.auth!.merchantId, ...searchFilter(req.query.q, ["reporterRole", "targetType", "reason", "description", "status", "adminNotes"]) };
  const [items, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Report.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));
reportRoutes.get("/merchant/export", requireAuth, authorize("merchant"), asyncHandler(async (req, res) => {
  const filter = { targetId: req.auth!.merchantId, ...searchFilter(req.query.q, ["reporterRole", "targetType", "reason", "description", "status", "adminNotes"]) };
  const reports = await Report.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "merchant-reports.csv", reports.map((report) => ({
    status: report.status,
    targetType: report.targetType,
    targetId: report.targetId,
    reporterRole: report.reporterRole,
    reason: report.reason,
    description: report.description,
    adminNotes: report.adminNotes,
    createdAt: report.createdAt,
    resolvedAt: report.resolvedAt
  })));
}));
reportRoutes.patch("/:id", requireAuth, authorize("system_admin", "admin"), validate(z.object({ body: z.object({ status: z.enum(["open", "under_review", "resolved", "rejected"]), adminNotes: z.string().optional() }), query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const report = await Report.findByIdAndUpdate(req.params.id, { ...req.body, resolvedBy: req.auth!.id, resolvedAt: req.body.status === "resolved" ? new Date() : undefined }, { new: true });
  req.audit = { action: "REPORT_RESOLVED", entityType: "report", entityId: report?._id, afterData: report };
  ok(res, report);
}));
