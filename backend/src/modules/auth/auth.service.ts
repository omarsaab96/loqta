import { ApiError } from "../../utils/http.js";
import { compareHash, hashValue, sanitizeUser, signAccessToken, signRefreshToken, verifyRefreshToken } from "../../utils/security.js";
import { User } from "../users/user.model.js";

const refreshExpiry = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

export const issueTokens = async (user: any, meta: { ip?: string; userAgent?: string; deviceName?: string }) => {
  const accessToken = signAccessToken({ sub: String(user._id), role: user.role });
  const refreshToken = signRefreshToken({ sub: String(user._id), role: user.role, nonce: crypto.randomUUID() });
  const tokenHash = await hashValue(refreshToken);
  user.refreshTokens.push({ tokenHash, expiresAt: refreshExpiry(), ipAddress: meta.ip, userAgent: meta.userAgent, deviceName: meta.deviceName });
  user.lastLoginAt = new Date();
  await user.save();
  return { user: sanitizeUser(user), accessToken, refreshToken };
};

export const register = async (payload: { name: string; email?: string; phone?: string; password: string; role: "merchant" | "customer" }, meta: { ip?: string; userAgent?: string }) => {
  const passwordHash = await hashValue(payload.password);
  const user = await User.create({ ...payload, passwordHash });
  return issueTokens(user, meta);
};

export const login = async (payload: { email?: string; phone?: string; password: string }, meta: { ip?: string; userAgent?: string }) => {
  const user = await User.findOne(payload.email ? { email: payload.email.toLowerCase() } : { phone: payload.phone }).select("+passwordHash +refreshTokens");
  if (!user || !user.isActive || !(await compareHash(payload.password, user.passwordHash))) {
    throw new ApiError(401, "Invalid credentials");
  }
  return issueTokens(user, meta);
};

export const refresh = async (token: string, meta: { ip?: string; userAgent?: string }) => {
  const decoded = verifyRefreshToken(token) as { sub: string };
  const user = await User.findById(decoded.sub).select("+refreshTokens");
  if (!user || !user.isActive) throw new ApiError(401, "Invalid refresh token");
  const active = user.refreshTokens.find((item: any) => !item.revokedAt);
  const matched = active && (await compareHash(token, active.tokenHash));
  if (!matched) throw new ApiError(401, "Invalid refresh token");
  const newRefreshToken = signRefreshToken({ sub: String(user._id), role: user.role, nonce: crypto.randomUUID() });
  active.revokedAt = new Date();
  active.replacedByTokenHash = await hashValue(newRefreshToken);
  user.refreshTokens.push({ tokenHash: active.replacedByTokenHash, expiresAt: refreshExpiry(), ipAddress: meta.ip, userAgent: meta.userAgent });
  await user.save();
  return { user: sanitizeUser(user), accessToken: signAccessToken({ sub: String(user._id), role: user.role }), refreshToken: newRefreshToken };
};

export const logout = async (userId: string, token?: string) => {
  const user = await User.findById(userId).select("+refreshTokens");
  if (!user) return;
  for (const item of user.refreshTokens as any[]) {
    if (!token || (!item.revokedAt && (await compareHash(token, item.tokenHash)))) item.revokedAt = new Date();
  }
  await user.save();
};
