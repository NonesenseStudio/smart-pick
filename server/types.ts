import type { D1Database } from "@cloudflare/workers-types";
import type { ChatEnv } from "./chat";
export type AppEnv = {
  Bindings: ChatEnv & { DB: D1Database };
  Variables: { visitor: string };
};
