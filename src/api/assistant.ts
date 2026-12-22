import type { AssistantEvent, ChatMessage } from "../../shared/types";
import { readServerSentEvents } from "../../shared/sse";

export async function* assistant(
  messages: ChatMessage[],
  previousIds: number[],
  signal: AbortSignal,
  demo: boolean,
): AsyncGenerator<AssistantEvent> {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, previousIds, demo }),
    signal,
  });
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get("content-type")?.includes("text/event-stream")
  ) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.message || "选购助手暂时不可用");
  }
  for await (const { data } of readServerSentEvents(response.body, signal)) {
    const event = JSON.parse(data) as AssistantEvent;
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "done") return;
    yield event;
  }
  throw new Error("回复中断，请重试");
}
