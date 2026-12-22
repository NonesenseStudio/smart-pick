import { Hono } from "hono";
import { z } from "zod";
import { createProductSchema } from "../schemas/product";
import { bodyLimit } from "hono/body-limit";
import { commerceDatabase } from "../commerce-db";
import { productDetails } from "../services/commerce";
import { categories } from "../db";
import { fail, ok, type AppEnv } from "./shared";
import { searchProducts, createProduct } from "../services/product";

const app = new Hono<AppEnv>();

const querySchema = z
  .object({
    keyword: z.string().trim().max(100).optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
  );

app.get("/api/products", async (c) => {
  const query = querySchema.safeParse(c.req.query());
  if (!query.success) return c.json(fail("请检查分类和价格"), 400);
  await commerceDatabase(c.env.DB);
  const rows = await searchProducts(c.env.DB, query.data);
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
  const [product] = await productDetails(c.env.DB, [id.data]);
  if (!product) return c.json(fail("商品不存在", 404), 404);
  return c.json(ok(product));
});

app.get("/api/compare", async (c) => {
  const values = c.req.query("ids")?.split(",").map(Number);
  const ids = z
    .array(z.number().int().positive())
    .min(2)
    .max(4)
    .refine((list) => new Set(list).size === list.length)
    .safeParse(values);
  if (!ids.success) return c.json(fail("请选择 2 至 4 件商品进行比较"), 400);
  const details = await productDetails(c.env.DB, ids.data);
  if (details.length !== ids.data.length)
    return c.json(fail("有商品已下架或不存在", 404), 404);
  return c.json(ok(ids.data.map((id) => details.find((p) => p.id === id)!)));
});

app.post("/api/products", bodyLimit({ maxSize: 8000 }), async (c) => {
  const parsed = createProductSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success) return c.json(fail("商品参数不合法"), 400);
  if (
    !c.env.ADMIN_API_TOKEN ||
    c.req.header("Authorization") !== `Bearer ${c.env.ADMIN_API_TOKEN}`
  ) {
    return c.json(fail("当前账号没有商品写入权限", 403), 403);
  }
  if (!categories.some((item) => item.id === parsed.data.categoryId))
    return c.json(fail("分类不存在"), 400);
  const product = await createProduct(c.env.DB, parsed.data);
  return c.json(ok(product), 201);
});

export default app;
