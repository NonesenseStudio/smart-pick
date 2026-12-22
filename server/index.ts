/// <reference types="vite/client" />

import { Hono } from "hono";
import routes from "./routes";
import { fail, type AppEnv } from "./routes/shared";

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

app.route("/", routes);

export default app;
