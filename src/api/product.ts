import type { ApiResponse, Product } from "../../shared/types";

export async function getProducts(): Promise<Product[]> {
  const response = await fetch("/api/products");

  if (!response.ok) {
    throw new Error(`请求失败：HTTP ${response.status}`);
  }

  const result: ApiResponse<Product[]> = await response.json();

  if (result.code !== 200) {
    throw new Error(result.message);
  }

  return result.data;
}
