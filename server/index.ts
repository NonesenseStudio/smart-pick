/// <reference types="vite/client" />

import { Hono } from "hono";
import { z } from "zod";
import { runShoppingAgent } from "./agent";
import routes from "./routes";
import { fail, ok, type AppEnv } from "./routes/shared";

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

if (import.meta.env.DEV) {
  app.post("/api/agent/test", async (c) => {
    const parsed = z
      .object({
        message: z.string().trim().min(1).max(500),
        history: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string().trim().min(1).max(4000),
            }),
          )
          .max(20)
          .default([]),
      })
      .safeParse(await c.req.json().catch(() => null));

    if (!parsed.success) {
      return c.json(fail("请输入有效消息"), 400);
    }

    try {
      const result = await runShoppingAgent(
        c.env,
        c.env.DB,
        parsed.data.message,
        c.req.raw.signal,
        parsed.data.history,
      );
      return c.json(ok(result));
    } catch (error) {
      console.error(error);
      return c.json(fail("Agent 请求失败", 502), 502);
    }
  });
}

app.route("/", routes);

export default app;
