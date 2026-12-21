import { Hono } from "hono";
import { z } from "zod";
import { database, products } from "../db";
import { answer, complete } from "../chat";
import { fail, ok, type AppEnv } from "./shared";

const app = new Hono<AppEnv>();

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
