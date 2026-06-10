import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { ApiError } from "../utils/http.js";
import { verifyAccessToken } from "../utils/security.js";
import { User } from "../modules/users/user.model.js";
import { Merchant } from "../modules/merchants/merchant.model.js";

export const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next(new ApiError(401, "Authentication required"));
  try {
    const decoded = verifyAccessToken(header.slice(7)) as { sub: string; role: Express.User["role"] };
    const user = await User.findOne({ _id: decoded.sub, isActive: true, deletedAt: null }).select("_id role");
    if (!user) throw new ApiError(401, "Invalid token");
    const merchant = decoded.role === "merchant" ? await Merchant.findOne({ ownerUserId: user._id }).select("_id") : null;
    req.auth = { id: String(user._id), role: user.role, merchantId: merchant ? String(merchant._id) : undefined };
    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError(401, "Invalid token"));
  }
};

export const authorize =
  (...roles: Express.User["role"][]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(new ApiError(401, "Authentication required"));
    if (!roles.includes(req.auth.role)) return next(new ApiError(403, "Forbidden"));
    next();
  };

export const requireMerchantScope = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.auth?.merchantId || !Types.ObjectId.isValid(req.auth.merchantId)) return next(new ApiError(403, "Merchant profile required"));
  next();
};
