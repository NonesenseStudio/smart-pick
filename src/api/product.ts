import type { Product, CreateProductInput } from "../../shared/types";
import { request } from "./request.ts";

export function getProducts(): Promise<Product[]> {
  return request<Product[]>("/api/products");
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
