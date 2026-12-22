import type { Ai, D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { AssistantAttachment, AssistantEvent } from "../../shared/types";
import { categories } from "../db";
import { searchProductToolSchema } from "../schemas/product";
import { searchProductTool } from "./search-products";
import { getCart } from "../services/cart";
import { cents, productDetails } from "../services/commerce";
import { planBundle } from "../services/bundle";
import { searchKnowledge } from "../services/knowledge";

const productId = z.number().int().positive();
const productIds = z.array(productId).min(1).max(6);
const unique = (ids: number[]) => [...new Set(ids)];
const categoryList = categories
  .map(({ id, name }) => `${id}=${name}`)
  .join("、");
type ToolContext = {
  db: D1Database;
  visitor: string;
  embeddingAI?: Ai;
  reserve: () => Promise<void>;
  emit: (attachment: AssistantAttachment) => void;
};

function tool<Input>(
  label: string,
  description: string,
  schema: z.ZodType<Input>,
  execute: (context: ToolContext, input: Input) => Promise<unknown>,
) {
  return {
    label,
    description,
    parameters: z.toJSONSchema(schema, { target: "draft-07", io: "input" }),
    async run(context: ToolContext, input: unknown) {
      const parsed = schema.safeParse(input);
      if (!parsed.success) throw new Error("请检查工具参数");
      return execute(context, parsed.data);
    },
  };
}

async function getDetails(db: D1Database, ids: number[]) {
  const result = await productDetails(db, unique(ids));
  if (result.length !== unique(ids).length)
    throw new Error("有商品已下架或不存在");
  return unique(ids).map((id) => result.find((p) => p.id === id)!);
}

export const tools = {
  search_products: tool(
    "查询现货",
    `按商品名称、分类、价格筛选现货，最多 10 件。分类 ${categoryList}。`,
    searchProductToolSchema,
    async (ctx, input) => {
      const result = await searchProductTool(ctx.db, input);
      if (!result.success) throw new Error(result.error);
      const products = await getDetails(
        ctx.db,
        result.data.map((p) => p.id),
      );
      if (products.length) ctx.emit({ type: "products", products });
      return products;
    },
  ),
  get_product_stock: tool(
    "查询库存",
    "按商品编号查询实时库存和详情。",
    z.strictObject({ productId }),
    async (ctx, input) => {
      const [product] = await getDetails(ctx.db, [input.productId]);
      ctx.emit({ type: "products", products: [product] });
      return product;
    },
  ),
  compare_products: tool(
    "对比商品",
    "按 ID 对比 2 至 4 件商品的真实价格、库存和参数。",
    z.strictObject({
      ids: productIds
        .min(2)
        .max(4)
        .refine((ids) => unique(ids).length === ids.length),
    }),
    async (ctx, input) => {
      const products = await getDetails(ctx.db, input.ids);
      ctx.emit({ type: "comparison", products });
      return products;
    },
  ),
  search_knowledge: tool(
    "检索商品和售后说明",
    "查找演示商城的退货、拆封、保修、订单政策与笔记本购买说明。",
    z.strictObject({ query: z.string().trim().min(1).max(200) }),
    async (ctx, input) => {
      const result = await searchKnowledge(
        ctx.db,
        input.query,
        ctx.embeddingAI,
        ctx.reserve,
      );
      if (result.sources.length)
        ctx.emit({ type: "sources", sources: result.sources });
      return result;
    },
  ),
  plan_bundle: tool(
    "核算组合预算",
    `在总预算内为每个分类选择一件现货，计算总价。分类 ${categoryList}。`,
    z.strictObject({
      categoryIds: z
        .array(productId.max(7))
        .min(2)
        .max(4)
        .refine((ids) => unique(ids).length === ids.length),
      budget: z.number().positive().max(1000000),
      usage: z.string().trim().max(80).optional(),
    }),
    async (ctx, input) => {
      const plan = planBundle(
        await productDetails(ctx.db),
        input.categoryIds,
        input.budget,
        input.usage,
      );
      if (plan) ctx.emit({ type: "bundle", ...plan });
      return plan;
    },
  ),
  propose_cart: tool(
    "准备加入购物车",
    "用户要求加入购物车时准备可确认的清单。实际加购需要用户点击确认。",
    z.strictObject({
      ids: productIds.refine((ids) => unique(ids).length === ids.length),
      quantity: z.number().int().min(1).max(10).optional(),
    }),
    async (ctx, input) => {
      const quantity = input.quantity ?? 1;
      const products = await getDetails(ctx.db, input.ids);
      const cart = await getCart(ctx.db, ctx.visitor);
      if (
        products.some(
          (p) =>
            p.stock <
            quantity + (cart.find((item) => item.id === p.id)?.quantity ?? 0),
        )
      ) {
        throw new Error("库存不足，请减少数量");
      }
      ctx.emit({
        type: "cart_proposal",
        id: crypto.randomUUID(),
        products: products.map((p) => ({ ...p, quantity })),
      });
      return {
        pendingConfirmation: true,
        items: products.map(({ id, name }) => ({ id, name, quantity })),
        total:
          products.reduce((sum, p) => sum + cents(p.price) * quantity, 0) / 100,
      };
    },
  ),
  get_cart: tool(
    "查看购物车",
    "读取当前访客的购物车内容和合计金额。",
    z.strictObject({}),
    async (ctx) => {
      const items = await getCart(ctx.db, ctx.visitor);
      return {
        items,
        total:
          items.reduce((sum, p) => sum + cents(p.price) * p.quantity, 0) / 100,
      };
    },
  ),
};

export type ToolName = keyof typeof tools;
export const toolDefinitions = Object.entries(tools).map(([name, entry]) => ({
  name,
  description: entry.description,
  parameters: entry.parameters,
}));

const describe = (input: unknown) =>
  input && typeof input === "object" ? JSON.stringify(input).slice(0, 180) : "";

export function toolRunner(
  context: ToolContext,
  signal: AbortSignal,
  emit: (event: AssistantEvent) => void,
) {
  return async (
    name: string,
    input: unknown,
    callId = crypto.randomUUID() as string,
  ) => {
    if (!Object.hasOwn(tools, name)) return { error: "不支持的工具" };
    signal.throwIfAborted();
    const entry = tools[name as ToolName];
    const started = performance.now();
    const trace = {
      type: "trace" as const,
      id: callId,
      name: entry.label,
      summary: describe(input),
    };
    emit({ ...trace, state: "running" });
    try {
      const result = await entry.run(context, input);
      signal.throwIfAborted();
      emit({
        ...trace,
        state: "done",
        duration: Math.round(performance.now() - started),
      });
      return result;
    } catch (error) {
      signal.throwIfAborted();
      emit({
        ...trace,
        state: "error",
        duration: Math.round(performance.now() - started),
      });
      // Database errors and stack traces stay on the server.
      const message =
        error instanceof Error &&
        [
          "请检查工具参数",
          "有商品已下架或不存在",
          "库存不足，请减少数量",
        ].includes(error.message)
          ? error.message
          : "查询暂时失败";
      return { error: message };
    }
  };
}

export type RunTool = ReturnType<typeof toolRunner>;
