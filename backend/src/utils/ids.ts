import slugify from "slugify";
import { customAlphabet } from "nanoid";

export const slug = (value: string) => slugify(value, { lower: true, strict: true, trim: true });
export const orderNumber = () => `LQ-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${customAlphabet("123456789ABCDEFGHJKLMNPQRSTUVWXYZ", 7)()}`;
export const pickupCode = () => customAlphabet("0123456789", 6)();
