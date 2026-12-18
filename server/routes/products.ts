import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../types";
import { categories } from "../db";
import { createProductSchema } from "../schemas/product";
import {
  searchProducts,
  getProductById,
  createProduct,
} from "../services/product";
import { ok, fail } from "../utils/response";
export const routes = new Hono<AppEnv>();
const querySchema = z.object({
  keyword: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
});
routes.get("/", async (c) => {
  const query = querySchema.safeParse(c.req.query());
  if (!query.success) return c.json(fail("请检查分类和价格"), 400);
  const { categoryId, minPrice, maxPrice, keyword } = query.data;
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)
    return c.json(fail("请检查价格范围"), 400);
  const rows = await searchProducts(c.env.DB, {
    categoryId,
    minPrice,
    maxPrice,
    keyword,
  });
  return c.json(ok(rows));
});

routes.get("/:id", async (c) => {
  const id = z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().positive().safe())
    .safeParse(c.req.param("id"));
  if (!id.success) return c.json(fail("商品 ID 不合法"), 400);
  const product = await getProductById(c.env.DB, id.data);
  if (!product) return c.json(fail("商品不存在", 404), 404);
  return c.json(ok(product));
});
routes.post("/", async (c) => {
  const parsed = createProductSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json(fail("商品参数不合法"), 400);
  if (!categories.some((item) => item.id === parsed.data.categoryId))
    return c.json(fail("分类不存在"), 400);
  const product = await createProduct(c.env.DB, parsed.data);
  return c.json(ok(product), 201);
});
