import crypto from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middlewares/auth.js";
import { ApiError, asyncHandler, ok, validate } from "../../utils/http.js";
import { sendMail } from "../../utils/mail.js";
import { compareHash, hashValue, sanitizeUser } from "../../utils/security.js";
import { User } from "../users/user.model.js";
import { PasswordResetToken } from "./password-reset-token.model.js";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, refreshSchema, registerBaseSchema, resetPasswordSchema } from "./auth.validation.js";
import * as authService from "./auth.service.js";

export const authRoutes = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 25 });
const resetTokenHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const genericResetMessage = "If that account exists, password reset instructions will be sent.";

authRoutes.post("/register/customer", authLimiter, validate(z.object({ body: registerBaseSchema.omit({ role: true }).extend({ role: z.literal("customer").optional() }).refine((v) => v.email || v.phone, "Email or phone is required"), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const result = await authService.register({ ...req.body, role: "customer" }, { ip: req.ip, userAgent: req.get("user-agent") });
  req.audit = { action: "USER_CREATED", entityType: "user", entityId: result.user._id, actorId: result.user._id, actorRole: result.user.role, afterData: result.user };
  ok(res, result, 201);
}));

authRoutes.post("/register/merchant", authLimiter, validate(z.object({ body: registerBaseSchema.omit({ role: true }).extend({ role: z.literal("merchant").optional() }).refine((v) => v.email || v.phone, "Email or phone is required"), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const result = await authService.register({ ...req.body, role: "merchant" }, { ip: req.ip, userAgent: req.get("user-agent") });
  req.audit = { action: "USER_CREATED", entityType: "user", entityId: result.user._id, actorId: result.user._id, actorRole: result.user.role, afterData: result.user };
  ok(res, result, 201);
}));

authRoutes.post("/login", authLimiter, validate(z.object({ body: loginSchema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, { ip: req.ip, userAgent: req.get("user-agent") });
  req.audit = { action: result.user.role === "admin" || result.user.role === "system_admin" ? "ADMIN_LOGIN" : "USER_LOGIN", entityType: "user", entityId: result.user._id, actorId: result.user._id, actorRole: result.user.role };
  ok(res, result);
}));

authRoutes.post("/refresh", validate(z.object({ body: refreshSchema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  ok(res, await authService.refresh(req.body.refreshToken, { ip: req.ip, userAgent: req.get("user-agent") }));
}));

authRoutes.post("/logout", requireAuth, validate(z.object({ body: refreshSchema.partial(), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  await authService.logout(req.auth!.id, req.body.refreshToken);
  req.audit = { action: "USER_LOGOUT", entityType: "user", entityId: req.auth!.id, actorId: req.auth!.id, actorRole: req.auth!.role };
  ok(res, { success: true });
}));

authRoutes.post("/logout-all", requireAuth, asyncHandler(async (req, res) => {
  await authService.logout(req.auth!.id);
  req.audit = { action: "USER_LOGOUT_ALL", entityType: "user", entityId: req.auth!.id, actorId: req.auth!.id, actorRole: req.auth!.role };
  ok(res, { success: true });
}));

authRoutes.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth!.id);
  ok(res, sanitizeUser(user!.toObject()));
}));

authRoutes.post("/change-password", requireAuth, validate(z.object({ body: changePasswordSchema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.auth!.id, isActive: true, deletedAt: null }).select("+passwordHash +refreshTokens");
  if (!user) throw new ApiError(401, "Authentication required");
  if (!(await compareHash(req.body.currentPassword, user.passwordHash))) throw new ApiError(400, "Current password is incorrect.");

  user.passwordHash = await hashValue(req.body.newPassword);
  user.refreshTokens.splice(0, user.refreshTokens.length);
  await user.save();
  req.audit = { action: "USER_PASSWORD_CHANGED", entityType: "user", entityId: user._id, actorId: user._id, actorRole: user.role };
  ok(res, { success: true });
}));

authRoutes.post("/forgot-password", authLimiter, validate(z.object({ body: forgotPasswordSchema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const user = await User.findOne({ email, isActive: true, deletedAt: null });
  if (!user) {
    ok(res, { message: genericResetMessage });
    return;
  }

  await PasswordResetToken.updateMany({ userId: user._id, usedAt: null }, { usedAt: new Date() });
  const token = crypto.randomBytes(32).toString("hex");
  const resetUrl = `${env.DASHBOARD_BASE_URL.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  await PasswordResetToken.create({
    userId: user._id,
    tokenHash: resetTokenHash(token),
    expiresAt: new Date(Date.now() + 1000 * 60 * 30)
  });
  await sendMail({
    to: email,
    subject: "Reset your Loqta password",
    text: `Use this link to reset your password. It expires in 30 minutes.\n\n${resetUrl}`,
    html: `<p>Use this link to reset your password. It expires in 30 minutes.</p><p><a href="${resetUrl}">Reset password</a></p>`
  });
  console.log(resetUrl)
  ok(res, { message: genericResetMessage });
}));

authRoutes.post("/reset-password", authLimiter, validate(z.object({ body: resetPasswordSchema, query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const resetToken = await PasswordResetToken.findOne({
    tokenHash: resetTokenHash(req.body.token),
    usedAt: null,
    expiresAt: { $gt: new Date() }
  });
  if (!resetToken) throw new ApiError(400, "Password reset link is invalid or expired.");
  const user = await User.findOne({ _id: resetToken.userId, isActive: true, deletedAt: null }).select("+passwordHash +refreshTokens");
  if (!user) throw new ApiError(400, "Password reset link is invalid or expired.");

  user.passwordHash = await hashValue(req.body.password);
  user.refreshTokens.splice(0, user.refreshTokens.length);
  resetToken.usedAt = new Date();
  await Promise.all([user.save(), resetToken.save()]);
  req.audit = { action: "USER_PASSWORD_RESET", entityType: "user", entityId: user._id };
  ok(res, { success: true });
}));
