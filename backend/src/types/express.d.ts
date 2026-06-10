import type { Types } from "mongoose";

declare global {
  namespace Express {
    interface User {
      id: string;
      role: "system_admin" | "admin" | "merchant" | "customer";
      merchantId?: string;
    }
    interface Request {
      auth?: User;
      requestId?: string;
      audit?: {
        action: string;
        entityType: string;
        entityId?: string | Types.ObjectId;
        actorId?: string | Types.ObjectId;
        actorRole?: User["role"];
        beforeData?: unknown;
        afterData?: unknown;
        metadata?: unknown;
      };
    }
  }
}
