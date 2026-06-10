import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export const requestId = (req: Request, res: Response, next: NextFunction) => {
  const header = req.get("x-request-id");
  req.requestId = header?.trim() || randomUUID();
  res.setHeader("x-request-id", req.requestId);
  next();
};
