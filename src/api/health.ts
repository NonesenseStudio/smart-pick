import type { ApiResponse, HealthData } from "../../shared/types";

export async function getHealth(): Promise<HealthData> {
  const response = await fetch("/api/health");

  if (!response.ok) {
    throw new Error(`请求失败，HTTP${response.status}`);
  }

  const result: ApiResponse<HealthData> = await response.json();

  if (result.code !== 200) {
    throw new Error(result.message);
  }

  return result.data;
}
