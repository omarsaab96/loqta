import type { NextFunction, Request, Response } from "express";
import { SystemIncident } from "../modules/system-incidents/system-incident.model.js";
import { ZodError } from "zod";
import { ApiError } from "../utils/http.js";

type ErrorLogEntry = {
  at: Date;
  method: string;
  path: string;
  statusCode: number;
  message: string;
  requestId?: string;
};

const recentErrors: ErrorLogEntry[] = [];
const pushErrorLog = (entry: ErrorLogEntry) => {
  recentErrors.unshift(entry);
  recentErrors.splice(25);
  void SystemIncident.create({
    method: entry.method,
    path: entry.path,
    statusCode: entry.statusCode,
    message: entry.message,
    requestId: entry.requestId
  }).catch(console.error);
};

export const getRecentErrors = () => recentErrors;

export const clearRecentErrors = () => {
  recentErrors.splice(0);
};

export const syncRecentErrorsFromIncidents = async () => {
  const incidents = await SystemIncident.find({ status: "open" }).sort({ createdAt: -1 }).limit(25);
  recentErrors.splice(0, recentErrors.length, ...incidents.map((incident) => ({
    at: incident.createdAt,
    method: incident.method,
    path: incident.path,
    statusCode: incident.statusCode,
    message: incident.message,
    requestId: incident.requestId ?? undefined
  })));
  return recentErrors;
};

export const notFound = (req: Request, _res: Response, next: NextFunction) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    pushErrorLog({ at: new Date(), method: req.method, path: req.originalUrl, statusCode: 422, message: "Validation failed", requestId: req.requestId });
    return res.status(422).json({ error: { message: "Validation failed", details: err.flatten() } });
  }
  if (err instanceof ApiError) {
    pushErrorLog({ at: new Date(), method: req.method, path: req.originalUrl, statusCode: err.statusCode, message: err.message, requestId: req.requestId });
    return res.status(err.statusCode).json({ error: { message: err.message, details: err.details } });
  }
  pushErrorLog({ at: new Date(), method: req.method, path: req.originalUrl, statusCode: 500, message: err.message || "Internal server error", requestId: req.requestId });
  console.error(err);
  return res.status(500).json({ error: { message: "Internal server error" } });
};
