import type { D1Database } from "@cloudflare/workers-types";
import { searchProductToolSchema } from "../schemas/product";
import { searchProducts } from "../services/product";
import { z } from "zod";
import { categories } from "../db";

export async function searchProductTool(binding: D1Database, input: unknown) {
  const parsed = searchProductToolSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "商品查询参数不合法",
    };
  }
  const products = await searchProducts(binding, parsed.data);

  const result = products.filter((p) => p.stock > 0).slice(0, 10);

  return {
    success: true,
    data: result,
  };
}

export const searchProductToolDefinition = {
  type: "function" as const,
  function: {
    name: "search_products",
    description:
      "根据商品名称、分类和价格范围查询商城中有库存的商品，最多返回10件。" +
      "商品分类：" +
      categories.map((c) => `${c.id}=${c.name}`).join("、"),
    parameters: z.toJSONSchema(searchProductToolSchema, {
      target: "draft-07",
      io: "input",
    }),
  },
};
