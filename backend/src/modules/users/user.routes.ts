import { Router } from "express";
import { z } from "zod";
import { authorize, requireAuth } from "../../middlewares/auth.js";
import { sendCsv } from "../../utils/csv.js";
import { ApiError, asyncHandler, ok, pagination, validate } from "../../utils/http.js";
import { hashValue, sanitizeUser } from "../../utils/security.js";
import { searchFilter } from "../common/crud.js";
import { User, roles } from "./user.model.js";

export const userRoutes = Router();
const adminGuard = [requireAuth, authorize("system_admin", "admin")] as const;

const userBody = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  role: z.enum(roles).optional(),
  password: z.string().min(8).optional(),
  isActive: z.boolean().optional()
});

const normalizedContact = (body: Record<string, unknown>) => ({
  email: typeof body.email === "string" && body.email.trim() ? body.email.trim().toLowerCase() : undefined,
  phone: typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : undefined
});

const definedContact = (body: Record<string, unknown>) => {
  const contact = normalizedContact(body);
  return Object.fromEntries(Object.entries(contact).filter(([, value]) => value !== undefined));
};

const assertUniqueContact = async (body: Record<string, unknown>, excludeUserId?: string) => {
  const { email, phone } = normalizedContact(body);
  const conditions = [
    ...(email ? [{ email }] : []),
    ...(phone ? [{ phone }] : [])
  ];
  if (!conditions.length) return;

  const existing = await User.findOne({
    deletedAt: null,
    ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}),
    $or: conditions
  });
  if (!existing) return;
  if (email && existing.email === email) throw new ApiError(409, "Email is already in use");
  if (phone && existing.phone === phone) throw new ApiError(409, "Phone is already in use");
};

userRoutes.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth!.id);
  if (!user) throw new ApiError(404, "User not found");
  ok(res, sanitizeUser(user.toObject()));
}));

userRoutes.patch("/me", requireAuth, validate(z.object({ body: userBody.pick({ name: true, email: true, phone: true }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth!.id);
  if (!user) throw new ApiError(404, "User not found");
  await assertUniqueContact(req.body, req.auth!.id);
  const beforeData = sanitizeUser(user.toObject());
  Object.assign(user, req.body, definedContact(req.body));
  await user.save();
  req.audit = { action: "USER_UPDATED", entityType: "user", entityId: user._id, beforeData, afterData: sanitizeUser(user.toObject()) };
  ok(res, sanitizeUser(user.toObject()));
}));

userRoutes.get("/", ...adminGuard, asyncHandler(async (req, res) => {
  const { limit, skip, page } = pagination(req.query);
  const filter: Record<string, unknown> = { deletedAt: null };
  if (typeof req.query.role === "string" && roles.includes(req.query.role as any)) filter.role = req.query.role;
  Object.assign(filter, searchFilter(req.query.q, ["name", "email", "phone", "role"]));
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);
  ok(res, { items: users.map((u) => sanitizeUser(u.toObject())), total, page, limit });
}));

userRoutes.get("/export", ...adminGuard, asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = { deletedAt: null };
  if (typeof req.query.role === "string" && roles.includes(req.query.role as any)) filter.role = req.query.role;
  Object.assign(filter, searchFilter(req.query.q, ["name", "email", "phone", "role"]));
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(5000);
  sendCsv(res, "users.csv", users.map((user) => ({
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  })));
}));

userRoutes.post("/", ...adminGuard, validate(z.object({ body: userBody.required({ name: true, role: true, password: true }), query: z.any(), params: z.any() })), asyncHandler(async (req, res) => {
  if (req.auth!.role === "admin" && req.body.role === "system_admin") throw new ApiError(403, "Admins cannot create system_admin users");
  await assertUniqueContact(req.body);
  const passwordHash = await hashValue(req.body.password);
  const { password: _password, ...userData } = req.body;
  const user = await User.create({ ...userData, ...definedContact(req.body), passwordHash });
  req.audit = { action: "USER_CREATED", entityType: "user", entityId: user._id, afterData: sanitizeUser(user.toObject()) };
  ok(res, sanitizeUser(user.toObject()), 201);
}));

userRoutes.patch("/:id", ...adminGuard, validate(z.object({ body: userBody, query: z.any(), params: z.object({ id: z.string() }) })), asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select("+passwordHash");
  if (!user) throw new ApiError(404, "User not found");
  if (req.auth!.role === "admin" && user.role === "system_admin") throw new ApiError(403, "Admins cannot modify system_admin users");
  if (user.role === "system_admin" && req.body.isActive === false) {
    const count = await User.countDocuments({ role: "system_admin", isActive: true, deletedAt: null });
    if (count <= 1) throw new ApiError(400, "Cannot deactivate the last active system_admin");
  }
  await assertUniqueContact(req.body, req.params.id);
  const beforeData = sanitizeUser(user.toObject());
  const { password: _password, ...userData } = req.body;
  Object.assign(user, userData, definedContact(req.body));
  if (req.body.password) user.passwordHash = await hashValue(req.body.password);
  await user.save();
  req.audit = { action: "USER_UPDATED", entityType: "user", entityId: user._id, beforeData, afterData: sanitizeUser(user.toObject()) };
  ok(res, sanitizeUser(user.toObject()));
}));

userRoutes.delete("/:id", ...adminGuard, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, "User not found");
  if (req.auth!.role === "admin" && user.role === "system_admin") throw new ApiError(403, "Admins cannot delete system_admin users");
  if (user.role === "system_admin") {
    const count = await User.countDocuments({ role: "system_admin", isActive: true, deletedAt: null });
    if (count <= 1) throw new ApiError(400, "Cannot delete the last active system_admin");
  }
  user.deletedAt = new Date();
  user.isActive = false;
  await user.save();
  req.audit = { action: "USER_DELETED", entityType: "user", entityId: user._id };
  ok(res, { success: true });
}));
