import type { NextFunction, Request, Response } from "express";
import { AuditLog } from "../modules/audit-logs/audit-log.model.js";

export const auditWriter = (req: Request, res: Response, next: NextFunction) => {
  res.on("finish", () => {
    if (!req.audit || res.statusCode >= 400) return;
    void AuditLog.create({
      actorId: req.audit.actorId ?? req.auth?.id,
      actorRole: req.audit.actorRole ?? req.auth?.role,
      action: req.audit.action,
      entityType: req.audit.entityType,
      entityId: req.audit.entityId,
      beforeData: req.audit.beforeData,
      afterData: req.audit.afterData,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      metadata: { ...(typeof req.audit.metadata === "object" && req.audit.metadata ? req.audit.metadata : {}), requestId: req.requestId, method: req.method, path: req.originalUrl }
    }).catch(console.error);
  });
  next();
};
