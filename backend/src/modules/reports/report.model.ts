import { Schema, model } from "mongoose";

export const reportStatuses = ["open", "under_review", "resolved", "rejected"] as const;

const reportSchema = new Schema(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reporterRole: { type: String, required: true },
    targetType: { type: String, enum: ["merchant", "product", "order", "customer"], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true, index: true },
    reason: { type: String, required: true },
    description: String,
    images: [String],
    status: { type: String, enum: reportStatuses, default: "open", index: true },
    adminNotes: String,
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    resolvedAt: Date
  },
  { timestamps: true }
);

export const Report = model("Report", reportSchema);
