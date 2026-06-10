import { Schema, model } from "mongoose";

export const systemIncidentStatuses = ["open", "resolved"] as const;

const systemIncidentSchema = new Schema(
  {
    status: { type: String, enum: systemIncidentStatuses, default: "open", index: true },
    method: { type: String, required: true },
    path: { type: String, required: true, index: true },
    statusCode: { type: Number, required: true, index: true },
    message: { type: String, required: true },
    requestId: { type: String, index: true },
    stack: String,
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    resolvedAt: Date,
    resolutionNote: String,
    metadata: Schema.Types.Mixed
  },
  { timestamps: true }
);

systemIncidentSchema.index({ createdAt: -1 });
systemIncidentSchema.index({ status: 1, createdAt: -1 });

export const SystemIncident = model("SystemIncident", systemIncidentSchema);
