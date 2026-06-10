import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { searchFilter } from "../common/crud.js";
import { SystemIncident } from "./system-incident.model.js";

export const systemIncidentRoutes = Router();
systemIncidentRoutes.use(requireAuth, authorize("system_admin", "admin"));

const incidentFilter = (query: Record<string, unknown>) => {
  const filter: Record<string, unknown> = {};
  if (typeof query.status === "string" && ["open", "resolved"].includes(query.status)) filter.status = query.status;
  Object.assign(filter, searchFilter(query.q, ["method", "path", "message", "requestId", "resolutionNote"]));
  return filter;
};

systemIncidentRoutes.get("/", asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter = incidentFilter(req.query);
  const [items, total] = await Promise.all([
    SystemIncident.find(filter).populate("resolvedBy", "name email phone role").sort({ createdAt: -1 }).skip(skip).limit(limit),
    SystemIncident.countDocuments(filter)
  ]);
  ok(res, { items, total, page, limit });
}));

systemIncidentRoutes.get("/export", asyncHandler(async (req, res) => {
  const incidents = await SystemIncident.find(incidentFilter(req.query)).populate("resolvedBy", "name email phone").sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "system-incidents.csv", incidents.map((incident) => ({
    status: incident.status,
    statusCode: incident.statusCode,
    method: incident.method,
    path: incident.path,
    message: incident.message,
    requestId: incident.requestId,
    resolvedBy: (incident.resolvedBy as any)?.name ?? "",
    resolvedAt: incident.resolvedAt,
    resolutionNote: incident.resolutionNote,
    createdAt: incident.createdAt
  })));
}));

systemIncidentRoutes.patch("/:id/resolve", validate(z.object({ body: z.object({ note: z.string().optional() }), query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const incident = await SystemIncident.findById(req.params.id);
  if (!incident) return ok(res, { success: true });
  const beforeData = incident.toObject();
  incident.status = "resolved";
  incident.resolvedBy = req.auth!.id as any;
  incident.resolvedAt = new Date();
  incident.resolutionNote = req.body.note?.trim() || "Resolved from incidents page";
  await incident.save();
  req.audit = { action: "resolve_system_incident", entityType: "SystemIncident", entityId: incident._id, beforeData, afterData: incident };
  ok(res, incident);
}));

systemIncidentRoutes.patch("/:id/reopen", asyncHandler(async (req, res) => {
  const incident = await SystemIncident.findById(req.params.id);
  if (!incident) return ok(res, { success: true });
  const beforeData = incident.toObject();
  incident.status = "open";
  incident.resolvedBy = undefined;
  incident.resolvedAt = undefined;
  incident.resolutionNote = undefined;
  await incident.save();
  req.audit = { action: "reopen_system_incident", entityType: "SystemIncident", entityId: incident._id, beforeData, afterData: incident };
  ok(res, incident);
}));
