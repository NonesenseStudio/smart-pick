import type { ApiResponse, Category } from "../../shared/types";

export async function getCategories(): Promise<Category[]> {
  const response = await fetch("/api/categories");

  if (!response.ok) {
    throw new Error(`请求失败，HTTP${response.status}`);
  }

  const result: ApiResponse<Category[]> = await response.json();

  if (result.code !== 200) {
    throw new Error(result.message);
  }

  return result.data;
}
