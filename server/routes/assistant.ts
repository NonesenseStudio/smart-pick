import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AssistantEvent } from "../../shared/types";
import { runShoppingAgent } from "../agent";
import { visitorSession } from "./visitor";
import { fail, ok, type AppEnv } from "./shared";

export const messagesSchema = z
  .array(
    z.discriminatedUnion("role", [
      z.object({
        role: z.literal("user"),
        content: z.string().trim().min(1).max(500),
      }),
      z.object({
        role: z.literal("assistant"),
        content: z.string().trim().min(1).max(4000),
      }),
    ]),
  )
  .min(1)
  .max(11)
  .refine(
    (messages) =>
      messages.length % 2 === 1 &&
      messages.every(
        (message, i) => message.role === (i % 2 ? "assistant" : "user"),
      ),
  );
const inputSchema = z.object({
  messages: messagesSchema,
  previousIds: z.array(z.number().int().positive()).max(20).default([]),
  demo: z.boolean().default(false),
});

const app = new Hono<AppEnv>();
const boundedBody = bodyLimit({ maxSize: 120000 });
app.post("/api/assistant", visitorSession, boundedBody, async (c) => {
  const input = inputSchema.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json(fail("请检查对话内容和长度"), 400);

  const cancel = new AbortController();
  const signal = AbortSignal.any([
    cancel.signal,
    c.req.raw.signal,
    AbortSignal.timeout(45000),
  ]);
  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AssistantEvent) => {
        if (!closed)
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
          );
      };
      try {
        emit({ type: "request", id: c.get("requestId") });
        const { messages, previousIds, demo } = input.data;
        await runShoppingAgent(
          c.env,
          c.env.DB,
          c.get("visitor"),
          messages,
          previousIds,
          signal,
          emit,
          demo,
        );
        emit({ type: "done" });
      } catch {
        emit({
          type: "error",
          message: signal.aborted
            ? "查询超时，请重试"
            : "选购助手暂时不可用，请重试",
        });
      } finally {
        if (!closed) controller.close();
      }
    },
    cancel() {
      closed = true;
      cancel.abort();
    },
  });
  return c.newResponse(body, 200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
  });
});

if (import.meta.env.DEV) {
  app.post("/api/agent/test", visitorSession, boundedBody, async (c) => {
    const input = z
      .object({
        message: z.string().trim().min(1).max(500),
        history: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string().trim().min(1).max(4000),
            }),
          )
          .max(10)
          .default([]),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json(fail("请检查对话内容和长度"), 400);
    const history = messagesSchema.safeParse([
      ...input.data.history,
      { role: "user", content: input.data.message },
    ]);
    if (!history.success) return c.json(fail("请检查对话顺序"), 400);
    try {
      const answer = await runShoppingAgent(
        c.env,
        c.env.DB,
        c.get("visitor"),
        history.data,
        [],
        AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(45000)]),
        () => {},
      );
      return c.json(ok(answer));
    } catch {
      return c.json(fail("选购助手暂时不可用，请重试", 502), 502);
    }
  });
}

export default app;
