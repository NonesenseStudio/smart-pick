import type { D1Database } from "@cloudflare/workers-types";

export const visitorDailyLimit = 10;

export class AssistantQuotaError extends Error {
  constructor() {
    super("今日 AI 额度已用完");
  }
}

export async function reserveUsage(
  db: D1Database,
  visitor: string,
  kind: "requests" | "calls",
  configuredCap?: string,
) {
  const day = new Date().toISOString().slice(0, 10);
  const cap = configuredCap === undefined ? 80 : Number(configuredCap);
  const siteLimit = Number.isSafeInteger(cap) && cap >= 0 ? cap : 0;
  const request = Number(kind === "requests");
  const result = await db
    .prepare(
      `INSERT INTO assistant_usage (day, visitor, requests, calls)
       SELECT ?, ?, ?, ?
       WHERE COALESCE((SELECT SUM(calls) FROM assistant_usage WHERE day = ?), 0) < ?
         AND (? = 0 OR COALESCE((
            SELECT requests FROM assistant_usage WHERE day = ? AND visitor = ?
         ), 0) < ?)
       ON CONFLICT (day, visitor) DO UPDATE SET
         requests = requests + excluded.requests, calls = calls + excluded.calls
       RETURNING calls`,
    )
    .bind(
      day,
      visitor,
      request,
      1 - request,
      day,
      siteLimit,
      request,
      day,
      visitor,
      visitorDailyLimit,
    )
    .first();
  if (!result) throw new AssistantQuotaError();
}
