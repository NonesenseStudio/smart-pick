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
    minPrice,
    maxPrice,
  }: z.infer<typeof searchProductToolSchema>,
) {
  const db = await database(binding);
  return db
    .select()
    .from(products)
    .where(
      and(
        keyword
          ? sql`instr(lower(${products.name}), lower(${keyword})) > 0`
          : undefined,
        categoryId !== undefined
          ? eq(products.categoryId, categoryId)
          : undefined,
        minPrice !== undefined ? gte(products.price, minPrice) : undefined,
        maxPrice !== undefined ? lte(products.price, maxPrice) : undefined,
      ),
    );
}

export async function getProductById(binding: D1Database, id: number) {
  const db = await database(binding);
  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  return product;
}
export async function createProduct(
  binding: D1Database,
  input: CreateProductInput,
) {
  const db = await database(binding);
  const [product] = await db.insert(products).values(input).returning();
  return product;
}
