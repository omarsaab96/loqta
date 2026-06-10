import { Schema, model, type InferSchemaType } from "mongoose";

export const roles = ["system_admin", "admin", "merchant", "customer"] as const;

const refreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    deviceName: String,
    userAgent: String,
    ipAddress: String,
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedByTokenHash: String
  },
  { _id: true, timestamps: true }
);

const userSchema = new Schema(
  {
    role: { type: String, enum: roles, required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true, sparse: true, unique: true },
    phone: { type: String, trim: true, sparse: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: Date,
    refreshTokens: [refreshTokenSchema],
    deletedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

userSchema.index({ role: 1, isActive: 1 });

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);
