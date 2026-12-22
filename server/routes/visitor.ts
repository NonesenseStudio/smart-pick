import { createMiddleware } from "hono/factory";
import { getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { fail, type AppEnv } from "./shared";

export const visitorSession = createMiddleware<AppEnv>(async (c, next) => {
  const url = new URL(c.req.url);
  const origin = c.req.header("Origin");
  if (c.req.method !== "GET" && origin && origin !== url.origin) {
    return c.json(fail("请从商城页面提交操作", 403), 403);
  }
  const existing = z.uuid().safeParse(getCookie(c, "smartpick_visitor"));
  const legacy = z.uuid().safeParse(getCookie(c, "visitor"));
  const visitor = existing.data ?? legacy.data ?? crypto.randomUUID();
  if (!existing.success) {
    setCookie(c, "smartpick_visitor", visitor, {
      httpOnly: true,
      sameSite: "Lax",
      secure: url.protocol === "https:",
      path: "/api",
      maxAge: 2592000,
    });
  }
  c.header("Cache-Control", "no-store");
  c.set("visitor", visitor);
  await next();
});
