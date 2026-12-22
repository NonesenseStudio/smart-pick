import type { D1Database } from "@cloudflare/workers-types";
import { searchProductToolSchema } from "../schemas/product";
import { searchProducts } from "../services/product";

export async function searchProductTool(binding: D1Database, input: unknown) {
  const parsed = searchProductToolSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false as const,
      error: "商品查询参数不合法",
    };
  }
  const products = await searchProducts(binding, parsed.data, {
    inStock: true,
    limit: 10,
  });

  return {
    success: true as const,
    data: products,
  };
}
