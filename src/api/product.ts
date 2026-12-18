import type { Product, CreateProductInput } from "../../shared/types";
import { request } from "./request.ts";

export function getProducts(
  filters: {
    keyword?: string;
    categoryId?: number;
    minPrice?: number;
    maxPrice?: number;
  } = {},
): Promise<Product[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined && value !== "") params.set(key, String(value));
  const query = params.toString();
  return request<Product[]>(query ? `/api/products?${query}` : "/api/products");
}

export function createProduct(input: CreateProductInput): Promise<Product> {
  return request<Product>("/api/products", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}
