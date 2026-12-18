import type { D1Database } from "@cloudflare/workers-types";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { and, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { createProductSchema } from "./schemas/product";
import { categories, database, products } from "./db";
import { answer, complete, hasChatProvider, type ChatEnv } from "./chat";
import type { CartItem } from "../shared/types";

const app = new Hono<{
  Bindings: ChatEnv & { DB: D1Database };
  Variables: { visitor: string };
}>();
const ok = <T>(data: T) => ({ code: 200, message: "成功", data });
const fail = (message: string, code = 400) => ({ code, message, data: null });

app.onError((error, c) => {
  console.error(error);
  return c.json(fail("服务暂时不可用，请稍后重试", 500), 500);
});
app.get("/api/health", (c) =>
  c.json(
    ok({
      name: "SmartPick",
      version: "1.0.0",
      ai: !!c.env.AI || hasChatProvider(c.env),
    }),
  ),
);
app.get("/api/categories", (c) => c.json(ok(categories)));

const querySchema = z.object({
  keyword: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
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

app.use("/api/cart", async (c, next) => {
  const id = z.uuid().safeParse(getCookie(c, "visitor"));
  const visitor = id.success ? id.data : crypto.randomUUID();
  if (!id.success)
    setCookie(c, "visitor", visitor, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/api/cart",
      maxAge: 2592000,
    });
  c.set("visitor", visitor);
  await database(c.env.DB);
  await next();
});

app.get("/api/cart", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT p.*, quantity FROM cart JOIN products p ON productId=p.id WHERE visitor=?",
  )
    .bind(c.get("visitor"))
    .all<CartItem>();
  return c.json(ok(rows.results));
});

app.put("/api/cart", async (c) => {
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      quantity: z.number().int().nonnegative(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(fail("请检查商品和数量"), 400);
  const { productId, quantity } = parsed.data;
  const visitor = c.get("visitor");
  if (!quantity) {
    await c.env.DB.prepare("DELETE FROM cart WHERE visitor=? AND productId=?")
      .bind(visitor, productId)
      .run();
  } else {
    const result = await c.env.DB.prepare(
      "INSERT INTO cart SELECT ?, id, ? FROM products WHERE id=? AND stock>=? ON CONFLICT(visitor, productId) DO UPDATE SET quantity=excluded.quantity",
    )
      .bind(visitor, quantity, productId, quantity)
      .run();
    if (!result.meta.changes) return c.json(fail("商品不存在或库存不足"), 400);
  }
  return c.json(ok(null));
});

app.post("/api/chat", async (c) => {
  const parsed = z
    .object({ message: z.string().trim().min(1).max(500) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(fail("请输入 1 至 500 个字符"), 400);
  const db = await database(c.env.DB);
  const catalog = await db.select().from(products).limit(30);
  try {
    return c.json(ok(await answer(c.env.AI, parsed.data.message, catalog)));
  } catch {
    return c.json(fail("模型暂时无法回答，请稍后重试", 502), 502);
  }
});

const chatSchema = z.object({
  messages: z
    .array(
      z.discriminatedUnion("role", [
        z.object({
          role: z.literal("user"),
          content: z.string().trim().min(1).max(500),
        }),
        z.object({
          role: z.literal("assistant"),
          content: z.string().trim().min(1).max(8000),
        }),
      ]),
    )
    .min(1)
    .max(11)
    .refine((list) => list.at(-1)?.role === "user"),
});

app.post("/api/chat/completions", async (c) => {
  const parsed = chatSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: { message: "请检查对话内容和长度" } }, 400);
  const db = await database(c.env.DB);
  const catalog = await db.select().from(products).limit(30);
  try {
    return await complete(
      c.env,
      parsed.data.messages,
      catalog,
      c.req.raw.signal,
    );
  } catch {
    return c.json({ error: { message: "模型暂时无法回答，请稍后重试" } }, 502);
  }
});

export default app;
