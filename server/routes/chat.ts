import { Hono } from "hono";
import { z } from "zod";
import { bodyLimit } from "hono/body-limit";
import { database, products } from "../db";
import { answer, complete, hasChatProvider } from "../chat";
import { commerceDatabase } from "../commerce-db";
import { AssistantQuotaError, reserveUsage } from "../services/usage";
import { visitorSession } from "./visitor";
import { fail, ok, type AppEnv } from "./shared";

const app = new Hono<AppEnv>();

const boundedBody = bodyLimit({ maxSize: 120000 });
app.post("/api/chat", visitorSession, boundedBody, async (c) => {
  const parsed = z
    .object({ message: z.string().trim().min(1).max(500) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(fail("请输入 1 至 500 个字符"), 400);
  const db = await database(c.env.DB);
  const catalog = await db.select().from(products).limit(30);
  try {
    if (c.env.AI) {
      await commerceDatabase(c.env.DB);
      await reserveUsage(
        c.env.DB,
        c.get("visitor"),
        "requests",
        c.env.ASSISTANT_DAILY_CALLS,
      );
      await reserveUsage(
        c.env.DB,
        c.get("visitor"),
        "calls",
        c.env.ASSISTANT_DAILY_CALLS,
      );
    }
    return c.json(ok(await answer(c.env.AI, parsed.data.message, catalog)));
  } catch (error) {
    if (error instanceof AssistantQuotaError)
      return c.json(ok(await answer(undefined, parsed.data.message, catalog)));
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

app.post("/api/chat/completions", visitorSession, boundedBody, async (c) => {
  const parsed = chatSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: { message: "请检查对话内容和长度" } }, 400);
  const db = await database(c.env.DB);
  const catalog = await db.select().from(products).limit(30);
  try {
    if (c.env.AI || hasChatProvider(c.env)) {
      await commerceDatabase(c.env.DB);
      await reserveUsage(
        c.env.DB,
        c.get("visitor"),
        "requests",
        c.env.ASSISTANT_DAILY_CALLS,
      );
      await reserveUsage(
        c.env.DB,
        c.get("visitor"),
        "calls",
        c.env.ASSISTANT_DAILY_CALLS,
      );
    }
    return await complete(
      c.env,
      parsed.data.messages,
      catalog,
      AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(45000)]),
    );
  } catch (error) {
    if (error instanceof AssistantQuotaError)
      return complete({}, parsed.data.messages, catalog, c.req.raw.signal);
    return c.json({ error: { message: "模型暂时无法回答，请稍后重试" } }, 502);
  }
});

export default app;
