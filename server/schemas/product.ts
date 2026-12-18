import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "商品名称不能为空"),

  categoryId: z.number().int().positive(),

  price: z.number().nonnegative(),

  stock: z.number().int().nonnegative(),
});
