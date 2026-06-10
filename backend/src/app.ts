import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import path from "node:path";
import { env } from "./config/env.js";
import { auditWriter } from "./middlewares/audit.js";
import { errorHandler, notFound } from "./middlewares/error.js";
import { requestMetrics } from "./middlewares/metrics.js";
import { requestId } from "./middlewares/request-id.js";
import { router } from "./routes.js";

export const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.CORS_ORIGIN.split(","), credentials: true }));
app.use(compression());
app.use(requestId);
app.use(requestMetrics);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
app.use("/uploads", express.static(path.resolve(env.UPLOAD_DIR)));
app.use(auditWriter);
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/v1", router);
app.use(notFound);
app.use(errorHandler);
