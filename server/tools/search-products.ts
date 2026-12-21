import type { D1Database } from "@cloudflare/workers-types";
import { searchProductToolSchema } from "../schemas/product";
import { searchProducts } from "../services/product";
import { success } from "zod";

export async function serachProductTool(binding: D1Database, input: unknown) {
  const parsed = searchProductToolSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "商品查询参数不合法",
    };
  }
  const products = await searchProducts(binding, parsed.data);

  const result = products.filter((p) => p.stock > 0).slice(0, 10) || [];

  return {
    success: true,
    data: result,
  };
}
