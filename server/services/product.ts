import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import type { z } from "zod";
import { database, products } from "../db";
import type { CreateProductInput } from "../../shared/types";
import { searchProductToolSchema } from "../schemas/product";

export async function searchProducts(
  binding: D1Database,
  {
    keyword,
    categoryId,
    brand,
    minPrice,
    maxPrice,
  }: z.infer<typeof searchProductToolSchema>,
  options?: { inStock: true; limit: number },
) {
  const db = await database(binding);
  return db
    .select()
    .from(products)
    .$dynamic()
    .where(
      and(
        keyword
          ? sql`instr(lower(${products.name}), lower(${keyword})) > 0`
          : undefined,
        categoryId !== undefined
          ? eq(products.categoryId, categoryId)
          : undefined,
        brand
          ? sql`EXISTS (SELECT 1 FROM product_details d WHERE d.productId = ${products.id} AND lower(d.brand) = lower(${brand}))`
          : undefined,
        minPrice !== undefined ? gte(products.price, minPrice) : undefined,
        maxPrice !== undefined ? lte(products.price, maxPrice) : undefined,
        options && gte(products.stock, 1),
      ),
    )
    .orderBy(products.id)
    .limit(options?.limit ?? -1);
}

export async function createProduct(
  binding: D1Database,
  input: CreateProductInput,
) {
  const db = await database(binding);
  const [product] = await db.insert(products).values(input).returning();
  return product;
}
