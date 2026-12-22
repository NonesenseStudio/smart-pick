/// <reference types="vite/client" />

import { Hono } from "hono";
import routes from "./routes";
import { fail, type AppEnv } from "./routes/shared";

const app = new Hono<AppEnv>();

app.use("/api/*", async (c, next) => {
  const started = Date.now();
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  try {
    await next();
  } finally {
    console.log(
      c.req.method,
      requestId,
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

app.route("/", routes);

export default app;
