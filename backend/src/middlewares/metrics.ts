import type { NextFunction, Request, Response } from "express";

let totalRequests = 0;
let totalResponseMs = 0;
let maxResponseMs = 0;

export const requestMetrics = (req: Request, res: Response, next: NextFunction) => {
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    totalRequests += 1;
    totalResponseMs += elapsedMs;
    maxResponseMs = Math.max(maxResponseMs, elapsedMs);
  });
  next();
};

export const getRequestMetrics = () => ({
  totalRequests,
  averageResponseMs: totalRequests ? totalResponseMs / totalRequests : 0,
  maxResponseMs
});
