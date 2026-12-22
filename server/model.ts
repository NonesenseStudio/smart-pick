import { z } from "zod";
import type { Ai_Cf_Meta_Llama_3_3_70B_Instruct_Fp8_Fast_Messages } from "@cloudflare/workers-types";
import type { ChatMessage } from "../shared/types";
import type { ChatEnv } from "./chat";
import { toolDefinitions } from "./tools/registry";
import { readModelStream } from "./model-stream";

type ToolCall = { id: string; name: string; input: unknown };
export type ModelTurn = {
  text: string;
  calls: ToolCall[];
  usage?: { input: number; output: number };
};
export type Exchange = { turn: ModelTurn; results: unknown[] };

const callsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(150),
      function: z.object({
        name: z.string().min(1),
        arguments: z.string().max(4000),
      }),
    }),
  )
  .max(3);
const usageSchema = z.object({
  prompt_tokens: z.number().nonnegative(),
  completion_tokens: z.number().nonnegative(),
});

function parseUsage(value: unknown) {
  const parsed = usageSchema.safeParse(value);
  if (parsed.success) {
    return {
      input: parsed.data.prompt_tokens,
      output: parsed.data.completion_tokens,
    };
  }
}

export function parseAgentResponse(value: unknown): ModelTurn {
  const { choices, usage } = z
    .object({
      choices: z
        .array(
          z.object({
            finish_reason: z.enum(["stop", "tool_calls"]),
            message: z.object({
              role: z.literal("assistant"),
              content: z.string().nullish(),
              tool_calls: callsSchema.nullish(),
            }),
          }),
        )
        .min(1),
      usage: z.unknown().optional(),
    })
    .parse(value);
  const [{ finish_reason, message }] = choices;
  const calls = (message.tool_calls ?? []).map((call) => ({
    id: call.id,
    name: call.function.name,
    input: JSON.parse(call.function.arguments) as unknown,
  }));
  if ((finish_reason === "tool_calls") !== !!calls.length)
    throw new Error("工具调用状态不一致");
  return {
    text: message.content?.trim() ?? "",
    calls,
    usage: parseUsage(usage),
  };
}

const anthropicResponse = z.object({
  stop_reason: z.enum(["end_turn", "tool_use", "stop_sequence"]),
  content: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("text"), text: z.string() }),
      z.object({
        type: z.literal("tool_use"),
        id: z.string().min(1).max(150),
        name: z.string(),
        input: z.unknown(),
      }),
    ]),
  ),
  usage: z
    .object({ input_tokens: z.number(), output_tokens: z.number() })
    .optional(),
});

const workersResponse = z.object({
  response: z.string().nullish(),
  tool_calls: z
    .array(z.object({ name: z.string(), arguments: z.unknown() }))
    .max(3)
    .nullish(),
  usage: z.unknown().optional(),
});

export function agentProvider(env: ChatEnv) {
  if (env.CHAT_API_PROTOCOL === "anthropic")
    return env.ANTHROPIC_MODEL ? "anthropic" : undefined;
  if (env.OPENAI_MODEL) return "openai";
  if (env.ANTHROPIC_MODEL) return "anthropic";
  if (env.AI) return "workers";
}

const toolContent = (result: unknown) => JSON.stringify(result).slice(0, 10000);

export async function requestAgentTurn(
  env: ChatEnv,
  provider: NonNullable<ReturnType<typeof agentProvider>>,
  system: string,
  history: ChatMessage[],
  exchanges: Exchange[],
  allowTools: boolean,
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<ModelTurn> {
  signal.throwIfAborted();
  if (provider === "workers") {
    const messages = [
      { role: "system", content: system },
      ...history,
      ...exchanges.flatMap(({ turn, results }) => [
        {
          role: "assistant",
          content: JSON.stringify(
            turn.calls.map(({ name, input }) => ({ name, arguments: input })),
          ),
        },
        ...results.map((result) => ({
          role: "tool",
          content: toolContent(result),
        })),
      ]),
    ];
    const result = workersResponse.parse(
      await env.AI!.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages,
        max_tokens: 600,
        ...(allowTools
          ? {
              tools:
                toolDefinitions as Ai_Cf_Meta_Llama_3_3_70B_Instruct_Fp8_Fast_Messages["tools"],
            }
          : {}),
      }),
    );
    return {
      text: result.response?.trim() ?? "",
      calls: (result.tool_calls ?? []).map(({ name, arguments: args }) => ({
        id: crypto.randomUUID(),
        name,
        input: typeof args === "string" ? JSON.parse(args) : args,
      })),
      usage: parseUsage(result.usage),
    };
  }

  const anthropic = provider === "anthropic";
  const base = (
    anthropic
      ? env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1"
      : env.OPENAI_BASE_URL || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const key = anthropic ? env.ANTHROPIC_API_KEY : env.OPENAI_API_KEY;
  const messages = anthropic
    ? [
        ...history,
        ...exchanges.flatMap(({ turn, results }) => [
          {
            role: "assistant",
            content: [
              ...(turn.text ? [{ type: "text", text: turn.text }] : []),
              ...turn.calls.map(({ id, name, input }) => ({
                type: "tool_use",
                id,
                name,
                input,
              })),
            ],
          },
          {
            role: "user",
            content: results.map((result, index) => ({
              type: "tool_result",
              tool_use_id: turn.calls[index].id,
              content: toolContent(result),
            })),
          },
        ]),
      ]
    : [
        { role: "system", content: system },
        ...history,
        ...exchanges.flatMap(({ turn, results }) => [
          {
            role: "assistant",
            content: turn.text || null,
            tool_calls: turn.calls.map(({ id, name, input }) => ({
              id,
              type: "function",
              function: { name, arguments: JSON.stringify(input) },
            })),
          },
          ...results.map((result, index) => ({
            role: "tool",
            tool_call_id: turn.calls[index].id,
            content: toolContent(result),
          })),
        ]),
      ];
  const response = await fetch(
    base + (anthropic ? "/messages" : "/chat/completions"),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream, application/json",
        ...(anthropic
          ? {
              "anthropic-version": "2023-06-01",
              ...(key ? { "x-api-key": key } : {}),
            }
          : key
            ? { Authorization: `Bearer ${key}` }
            : {}),
      },
      body: JSON.stringify({
        model: anthropic ? env.ANTHROPIC_MODEL : env.OPENAI_MODEL,
        messages,
        max_tokens: 600,
        stream: true,
        ...(anthropic
          ? {
              system,
              ...(allowTools
                ? {
                    tools: toolDefinitions.map(({ parameters, ...tool }) => ({
                      ...tool,
                      input_schema: parameters,
                    })),
                  }
                : {}),
            }
          : {
              tools: toolDefinitions.map((fn) => ({
                type: "function",
                function: fn,
              })),
              tool_choice: allowTools ? "auto" : "none",
              ...(new URL(base).hostname === "api.deepseek.com"
                ? { thinking: { type: "disabled" } }
                : {}),
            }),
      }),
      redirect: "manual",
      signal,
    },
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`模型请求失败 (${response.status})`);
  }
  if (
    response.body &&
    response.headers.get("content-type")?.includes("text/event-stream")
  ) {
    return readModelStream(response.body, anthropic, signal, onText);
  }
  const data: unknown = await response.json();
  if (!anthropic) return parseAgentResponse(data);
  const result = anthropicResponse.parse(data);
  const calls = result.content.flatMap((part) =>
    part.type === "tool_use"
      ? [{ id: part.id, name: part.name, input: part.input }]
      : [],
  );
  if (
    calls.length > 3 ||
    (result.stop_reason === "tool_use") !== !!calls.length
  )
    throw new Error("工具调用状态不一致");
  return {
    calls,
    text: result.content
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n")
      .trim(),
    usage: result.usage && {
      input: result.usage.input_tokens,
      output: result.usage.output_tokens,
    },
  };
}
