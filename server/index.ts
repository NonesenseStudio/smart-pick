import { Hono } from "hono";
import routes from "./routes";
import { fail, type AppEnv } from "./routes/shared";

const app = new Hono<AppEnv>();

app.onError((error, c) => {
  console.error(error);
  return c.json(fail("服务暂时不可用，请稍后重试", 500), 500);
});

app.route("/", routes);

export default app;
