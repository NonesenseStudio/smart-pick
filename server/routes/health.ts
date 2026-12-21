import { Hono } from "hono";
import { hasChatProvider } from "../chat";
import { ok, type AppEnv } from "./shared";

const app = new Hono<AppEnv>();

app.get("/api/health", (c) =>
  c.json(
    ok({
      name: "SmartPick",
      version: "1.0.0",
      ai: !!c.env.AI || hasChatProvider(c.env),
    }),
  ),
);

export default app;
