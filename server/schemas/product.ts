import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "商品名称不能为空"),

  categoryId: z.number().int().positive(),

  price: z.number().nonnegative(),

  stock: z.number().int().nonnegative(),
});

export const searchProductToolSchema = z
  .object({
    keyword: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe("商品名称关键词，例如小米、MacBook"),
    categoryId: z.number().int().positive().optional(),
    minPrice: z.number().nonnegative().optional(),
    maxPrice: z.number().nonnegative().optional(),
  })
  .strict()
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { message: "最低价格不能大于最高价格" },
  );
