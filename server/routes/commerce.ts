import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { getCart } from "../services/cart";
import {
  addCartItems,
  checkout,
  getPreferences,
  listOrders,
  resetDemo,
  updatePreferences,
} from "../services/commerce";
import { fail, ok, type AppEnv } from "./shared";
import { visitorSession } from "./visitor";

const app = new Hono<AppEnv>();
const boundedBody = bodyLimit({ maxSize: 12000 });
const item = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(999),
});
const distinct = (items: { productId: number }[]) =>
  new Set(items.map((p) => p.productId)).size === items.length;

app.post("/api/cart/add", visitorSession, boundedBody, async (c) => {
  const input = z
    .object({
      id: z.uuid(),
      items: z.array(item).min(1).max(6).refine(distinct),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(fail("请检查加购数量"), 400);
  const { id, items } = input.data;
  const visitor = c.get("visitor");
  const result = await addCartItems(c.env.DB, visitor, id, items);
  if (result === "replayed") {
    return c.json(
      fail(
        "这份加购清单已处理，请查看当前购物车；如需再次加购，请重新生成清单",
        409,
      ),
      409,
    );
  }
  if (result === "conflict") {
    return c.json(fail("库存不足或商品已变更，请重新核对购物车", 409), 409);
  }
  return c.json(ok(await getCart(c.env.DB, visitor)));
});

app.get("/api/orders", visitorSession, async (c) =>
  c.json(ok(await listOrders(c.env.DB, c.get("visitor")))),
);

app.post("/api/orders", visitorSession, boundedBody, async (c) => {
  const input = z
    .object({
      id: z.uuid(),
      items: z
        .array(item.extend({ price: z.number().nonnegative().max(1000000) }))
        .min(1)
        .max(100)
        .refine(distinct),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(fail("请检查本次下单商品"), 400);
  const { id, items } = input.data;
  const order = await checkout(c.env.DB, c.get("visitor"), id, items);
  return order
    ? c.json(ok(order), 201)
    : c.json(fail("价格、库存或购物车已变化，请刷新后重新确认", 409), 409);
});

app.get("/api/preferences", visitorSession, async (c) =>
  c.json(ok(await getPreferences(c.env.DB, c.get("visitor")))),
);
app.put("/api/preferences", visitorSession, boundedBody, async (c) => {
  const input = z
    .strictObject({
      budget: z.number().positive().max(1000000).nullish(),
      brand: z.string().trim().min(1).max(40).nullish(),
      usage: z.string().trim().min(1).max(80).nullish(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(fail("请检查预算、品牌和用途"), 400);
  return c.json(
    ok(await updatePreferences(c.env.DB, c.get("visitor"), input.data)),
  );
});

app.post("/api/demo/reset", visitorSession, boundedBody, async (c) => {
  await resetDemo(c.env.DB, c.get("visitor"));
  return c.json(ok(null));
});

export default app;
