import { z } from "zod";

export const orderSchema = z.object({
  symbol: z.string().min(1),
  side: z.enum(["BUY", "SELL"]),
  type: z.enum(["LIMIT", "MARKET", "STOP", "STOP_LIMIT"]),
  tif: z.enum(["GTC", "IOC", "FOK", "POST_ONLY"]),
  quantity: z.number().int().positive(),
  price: z.number().int().positive().optional(),
  stopPrice: z.number().int().positive().optional(),
  idempotencyKey: z.string().min(8).max(80).optional(),
});
