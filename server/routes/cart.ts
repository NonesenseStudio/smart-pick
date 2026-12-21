import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { database } from "../db";
import { getCart, updateCart } from "../services/cart";
import { fail, ok, type AppEnv } from "./shared";

const app = new Hono<AppEnv>();

app.use("/api/cart", async (c, next) => {
  const id = z.uuid().safeParse(getCookie(c, "visitor"));
  const visitor = id.success ? id.data : crypto.randomUUID();
  if (!id.success)
    setCookie(c, "visitor", visitor, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/api/cart",
      maxAge: 2592000,
    });
  c.set("visitor", visitor);
  await database(c.env.DB);
  await next();
});

app.get("/api/cart", async (c) => {
  const rows = await getCart(c.env.DB, c.get("visitor"));
  return c.json(ok(rows));
});

app.put("/api/cart", async (c) => {
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      quantity: z.number().int().nonnegative(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json(fail("请检查商品和数量"), 400);
  const { productId, quantity } = parsed.data;
  const updated = await updateCart(
    c.env.DB,
    c.get("visitor"),
    productId,
    quantity,
  );
  if (!updated) return c.json(fail("商品不存在或库存不足"), 400);
  return c.json(ok(null));
});

export default app;
