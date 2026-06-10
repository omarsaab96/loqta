import { z } from "zod";

export const registerBaseSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().optional(),
  phone: z.string().min(6).optional(),
  password: z.string().min(8),
  role: z.enum(["customer", "merchant"]).default("customer")
});

export const registerSchema = registerBaseSchema.refine((v) => v.email || v.phone, "Email or phone is required");

export const loginSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().min(6).optional(),
  password: z.string().min(1)
}).refine((v) => v.email || v.phone, "Email or phone is required");

export const refreshSchema = z.object({ refreshToken: z.string().min(20) });
export const changePasswordSchema = z.object({ currentPassword: z.string(), newPassword: z.string().min(8) });
export const forgotPasswordSchema = z.object({
  email: z.string().email()
});
export const resetPasswordSchema = z.object({
  token: z.string().min(32),
  password: z.string().min(8)
});
