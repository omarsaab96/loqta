import { Schema, model } from "mongoose";

const customerAddressSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    city: String,
    area: String,
    street: String,
    building: String,
    floor: String,
    apartment: String,
    notes: String,
    location: { type: { type: String, enum: ["Point"], default: "Point" }, coordinates: { type: [Number], default: [0, 0] } },
    isDefault: { type: Boolean, default: false }
  },
  { timestamps: true }
);

customerAddressSchema.index({ location: "2dsphere" });
export const CustomerAddress = model("CustomerAddress", customerAddressSchema);
