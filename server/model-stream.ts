import { readServerSentEvents } from "../shared/sse";
import { z } from "zod";
import type { ModelTurn } from "./model";

const openAIChunk = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        delta: z
          .object({
            content: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  index: z.number().int().min(0).max(2),
                  id: z.string().optional(),
                  function: z
                    .object({
                      name: z.string().optional(),
                      arguments: z.string().optional(),
                    })
                    .optional(),
                }),
              )
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  usage: z
    .object({ prompt_tokens: z.number(), completion_tokens: z.number() })
    .nullish(),
  error: z.unknown().optional(),
});

const anthropicChunk = z.object({
  type: z.string(),
  index: z.number().int().nonnegative().optional(),
  content_block: z
    .object({
      type: z.string(),
      text: z.string().optional(),
      id: z.string().optional(),
      name: z.string().optional(),
      input: z.unknown().optional(),
    })
    .optional(),
  message: z
    .object({
      usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
    })
    .optional(),
  usage: z.object({ output_tokens: z.number() }).optional(),
  delta: z
    .object({
      type: z.string().optional(),
      text: z.string().optional(),
      partial_json: z.string().optional(),
      stop_reason: z.string().optional(),
    })
    .optional(),
});

type ToolParts = { id: string; name: string; args: string; initial?: unknown };

export async function readModelStream(
  body: ReadableStream<Uint8Array>,
  anthropic: boolean,
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<ModelTurn> {
  const parts = new Map<number, ToolParts>();
  let text = "";
  let reason: string | undefined;
  let usage: ModelTurn["usage"];
  let stopped = false;

  function addText(chunk?: string | null) {
    if (!chunk) return;
    text += chunk;
    if (!parts.size) onText(chunk);
  }

  for await (const { data, event } of readServerSentEvents(body, signal)) {
    if (event === "error") throw new Error("模型流式响应失败");
    if (data.trim() === "[DONE]") {
      stopped = true;
      break;
    }
    const value: unknown = JSON.parse(data);
    if (anthropic) {
      const chunk = anthropicChunk.parse(value);
      if (chunk.type === "error") throw new Error("模型流式响应失败");
      if (chunk.message) {
        usage = {
          input: chunk.message.usage.input_tokens,
          output: chunk.message.usage.output_tokens,
        };
      }
      if (chunk.type === "content_block_start") {
        const block = chunk.content_block;
        if (block?.type === "tool_use") {
          if (
            chunk.index === undefined ||
            parts.size >= 3 ||
            parts.has(chunk.index)
          )
            throw new Error("工具数量或索引不合法");
          parts.set(chunk.index, {
            id: block.id ?? "",
            name: block.name ?? "",
            args: "",
            initial: block.input,
          });
        } else if (block?.type === "text") addText(block.text);
      }
      if (chunk.delta?.type === "text_delta") addText(chunk.delta.text);
      if (
        chunk.delta?.type === "input_json_delta" &&
        chunk.index !== undefined
      ) {
        const part = parts.get(chunk.index);
        if (!part) throw new Error("工具调用顺序不合法");
        part.args += chunk.delta.partial_json ?? "";
      }
      if (chunk.delta?.stop_reason) reason = chunk.delta.stop_reason;
      if (usage && chunk.usage) usage.output = chunk.usage.output_tokens;
      if (chunk.type === "message_stop") {
        stopped = true;
        break;
      }
    } else {
      const chunk = openAIChunk.parse(value);
      if (chunk.error) throw new Error("模型流式响应失败");
      if (chunk.usage)
        usage = {
          input: chunk.usage.prompt_tokens,
          output: chunk.usage.completion_tokens,
        };
      const choice = chunk.choices?.[0];
      for (const delta of choice?.delta?.tool_calls ?? []) {
        const part = parts.get(delta.index) ?? { id: "", name: "", args: "" };
        part.id += delta.id ?? "";
        part.name += delta.function?.name ?? "";
        part.args += delta.function?.arguments ?? "";
        parts.set(delta.index, part);
      }
      addText(choice?.delta?.content);
      if (choice?.finish_reason) reason = choice.finish_reason;
    }
  }
  const needsTools = reason === "tool_calls" || reason === "tool_use";
  if (
    (!stopped && (anthropic || !reason)) ||
    needsTools !== !!parts.size ||
    (!needsTools &&
      reason &&
      !["stop", "end_turn", "stop_sequence"].includes(reason))
  ) {
    throw new Error("模型回复中断");
  }
  const calls = [...parts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, part]) => {
      if (
        !part.id ||
        !part.name ||
        part.id.length > 150 ||
        part.args.length > 4000
      )
        throw new Error("工具参数不合法");
      return {
        id: part.id,
        name: part.name,
        input: part.args ? (JSON.parse(part.args) as unknown) : part.initial,
      };
    });
  return { text, calls, usage };
}
