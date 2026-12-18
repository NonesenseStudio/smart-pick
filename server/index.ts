import { Hono } from "hono";
import { z } from "zod";
import { categories, database, products } from "./db";
import { answer, complete, hasChatProvider } from "./chat";
import type { AppEnv } from "./types";
import { routes as productRoutes } from "./routes/products";
import { routes as cartRoutes } from "./routes/cart";
import { ok, fail } from "./utils/response";

const app = new Hono<AppEnv>();
app.use("/api/*", async (c, next) => {
  const started = Date.now();
  try {
    await next();
  } finally {
    console.log(
      c.req.method,
      new URL(c.req.url).pathname,
      c.res.status,
      Date.now() - started + "ms",
    );
  }
});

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

app.route("/api/products", productRoutes);
app.route("/api/cart", cartRoutes);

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
