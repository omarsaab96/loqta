import { z } from "zod";
import { CustomerAddress } from "./address.model.js";
import { crudRoutes } from "../common/crud.js";

const schema = z.object({
  title: z.string().min(1),
  city: z.string().optional(),
  area: z.string().optional(),
  street: z.string().optional(),
  building: z.string().optional(),
  floor: z.string().optional(),
  apartment: z.string().optional(),
  notes: z.string().optional(),
  location: z.object({ type: z.literal("Point").optional(), coordinates: z.tuple([z.number(), z.number()]) }).optional(),
  isDefault: z.boolean().default(false)
});

export const addressRoutes = crudRoutes({ model: CustomerAddress, entityType: "address", createSchema: schema, updateSchema: schema.partial(), customerOwned: "customerId" });
