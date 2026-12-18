import type { ApiResponse } from "../../shared/types";

export async function request<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, options);
  const result: ApiResponse<T> | null = await response.json().catch(() => null);
  if (!response.ok || result?.code !== 200) {
    throw new Error(result?.message || `请求失败，HTTP ${response.status}`);
  }
  return result.data as T;
}
