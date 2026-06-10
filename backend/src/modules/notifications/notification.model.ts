import { Schema, model } from "mongoose";

const deviceTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    token: { type: String, required: true },
    platform: { type: String, enum: ["ios", "android", "web"], required: true },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

deviceTokenSchema.index({ userId: 1, token: 1 }, { unique: true });
export const DeviceToken = model("DeviceToken", deviceTokenSchema);

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: { type: String, required: true },
    data: { type: Map, of: Schema.Types.Mixed, default: {} },
    readAt: Date
  },
  { timestamps: true }
);

export const Notification = model("Notification", notificationSchema);

const notificationSendSchema = new Schema(
  {
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: { type: String, required: true },
    target: { type: String, enum: ["all", "roles", "users"], required: true },
    roles: [{ type: String }],
    userIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    recipientCount: { type: Number, required: true, default: 0 },
    sentBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true }
);

notificationSendSchema.index({ createdAt: -1 });
notificationSendSchema.index({ title: "text", body: "text", type: "text", target: "text" });

export const NotificationSend = model("NotificationSend", notificationSendSchema);
