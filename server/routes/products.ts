import { Hono } from "hono";
import { and, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { createProductSchema } from "../schemas/product";
import { categories, database, products } from "../db";
import { fail, ok, type AppEnv } from "./shared";
import {
  searchProducts,
  getProductById,
  createProduct,
} from "../services/product";

const app = new Hono<AppEnv>();

const querySchema = z.object({
  keyword: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
});

app.get("/api/products", async (c) => {
  const query = querySchema.safeParse(c.req.query());
  if (!query.success) return c.json(fail("请检查分类和价格"), 400);
  const { categoryId, maxPrice, keyword } = query.data;
  const db = await database(c.env.DB);
  const rows = await db
    .select()
    .from(products)
    .where(
      and(
        categoryId ? eq(products.categoryId, categoryId) : undefined,
        maxPrice !== undefined ? lte(products.price, maxPrice) : undefined,
        keyword
          ? sql`instr(lower(${products.name}), lower(${keyword})) > 0`
          : undefined,
      ),
    );
  return c.json(ok(rows));
});

app.get("/api/products/:id", async (c) => {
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

app.post("/api/products", async (c) => {
  const parsed = createProductSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json(fail("商品参数不合法"), 400);
  if (!categories.some((item) => item.id === parsed.data.categoryId))
    return c.json(fail("分类不存在"), 400);
  const db = await database(c.env.DB);
  const [product] = await db.insert(products).values(parsed.data).returning();
  return c.json(ok(product), 201);
});

export default app;
