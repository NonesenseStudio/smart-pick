import { Hono } from "hono";
import { categories } from "../db";
import { ok, type AppEnv } from "./shared";

const app = new Hono<AppEnv>();

app.get("/api/categories", (c) => c.json(ok(categories)));

export default app;
