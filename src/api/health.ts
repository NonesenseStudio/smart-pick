import type { HealthData } from "../../shared/types";
import { request } from "./request";

export function getHealth(): Promise<HealthData> {
  return request<HealthData>("/api/health");
}
