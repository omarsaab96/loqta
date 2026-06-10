import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";

export const hashValue = (value: string) => bcrypt.hash(value, env.BCRYPT_SALT_ROUNDS);
export const compareHash = (value: string, hash: string) => bcrypt.compare(value, hash);

export const signAccessToken = (payload: object) =>
  jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_EXPIRES_IN } as SignOptions);

export const signRefreshToken = (payload: object) =>
  jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.REFRESH_TOKEN_EXPIRES_IN } as SignOptions);

export const verifyAccessToken = (token: string) => jwt.verify(token, env.JWT_ACCESS_SECRET);
export const verifyRefreshToken = (token: string) => jwt.verify(token, env.JWT_REFRESH_SECRET);

export const sanitizeUser = <T extends { passwordHash?: string; refreshTokens?: unknown }>(user: T) => {
  const data = typeof (user as { toObject?: () => unknown }).toObject === "function" ? ((user as unknown) as { toObject: () => T }).toObject() : user;
  delete data.passwordHash;
  delete data.refreshTokens;
  return data;
};
