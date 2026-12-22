import type { D1Database } from "@cloudflare/workers-types";
import type { ChatEnv } from "../chat";

export type AppEnv = {
  Bindings: ChatEnv & { DB: D1Database };
  Variables: { visitor: string; requestId: string };
};

export const ok = <T>(data: T) => ({ code: 200, message: "成功", data });
export const fail = (message: string, code = 400) => ({
  code,
  message,
  data: null,
});
