import { Schema, model } from "mongoose";

export const merchantStatuses = ["pending", "approved", "rejected", "suspended"] as const;
export const fulfillmentMethods = ["pickup", "delivery"] as const;
export const verificationStatuses = ["not_submitted", "pending", "verified", "rejected"] as const;

const openingHoursSchema = new Schema(
  {
    day: { type: String, required: true },
    isOpen: { type: Boolean, default: true },
    openTime: String,
    closeTime: String,
    breaks: [{ startTime: String, endTime: String }]
  },
  { _id: false }
);

const merchantSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "MerchantCategory", index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: String,
    logo: String,
    coverImage: String,
    phone: String,
    email: String,
    city: String,
    area: String,
    address: String,
    location: { type: { type: String, enum: ["Point"], default: "Point" }, coordinates: { type: [Number], default: [0, 0] } },
    status: { type: String, enum: merchantStatuses, default: "pending", index: true },
    currencies: [{ type: String, uppercase: true, trim: true }],
    requiresBranches: { type: Boolean, default: false },
    fulfillmentMethods: [{ type: String, enum: fulfillmentMethods }],
    openingHours: [openingHoursSchema],
    verification: {
      status: { type: String, enum: verificationStatuses, default: "not_submitted" },
      nationalId: String,
      businessRegistration: String,
      taxNumber: String,
      commercialCircular: String,
      documents: [String],
      rejectionReason: String
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
    rejectedReason: String,
    deletedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

merchantSchema.index({ location: "2dsphere" });
merchantSchema.index({ name: "text", description: "text" });

export const Merchant = model("Merchant", merchantSchema);

const merchantUserSchema = new Schema(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: "Merchant", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    role: { type: String, enum: ["owner", "manager", "staff"], default: "owner" },
    permissions: [{ type: String }],
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

merchantUserSchema.index({ merchantId: 1, userId: 1 }, { unique: true });
export const MerchantUser = model("MerchantUser", merchantUserSchema);
