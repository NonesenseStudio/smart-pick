import type { Category } from "../../shared/types";
import { request } from "./request.ts";

export function getCategories(): Promise<Category[]> {
  return request<Category[]>("/api/categories");
}
