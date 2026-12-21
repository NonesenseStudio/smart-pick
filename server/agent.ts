import type { ChatEnv } from "./chat";
import {
  searchProductToolDefinition,
  searchProductTool,
} from "./tools/search-products";
import { z } from "zod";
import type { D1Database } from "@cloudflare/workers-types";

const toolCallSchema = z.object({
  id: z.string().min(1),
  type: z.literal("function"),
  function: z.object({
    name: z.string(),
    arguments: z.string(),
  }),
});

const agentResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string(),
        message: z.object({
          role: z.literal("assistant"),
          content: z.string().nullish(),
          tool_calls: z.array(toolCallSchema).nullish(),
        }),
      }),
    )
    .min(1),
});

type AssistantMessage = z.infer<
  typeof agentResponseSchema
>["choices"][number]["message"];

type AgentMessage =
  | { role: "system" | "user"; content: string }
  | AssistantMessage
  | {
      role: "tool";
      tool_call_id: string;
      content: string;
    };

export function parseAgentResponse(input: unknown) {
  const parsed = agentResponseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false as const,
      error: "参数不合法",
    };
  }
  const choice = parsed.data.choices[0];
  if (
    choice.finish_reason !== "stop" &&
    choice.finish_reason !== "tool_calls"
  ) {
    return {
      success: false as const,
      error: `模型响应异常结束：${choice.finish_reason}`,
    };
  }

  const toolCalls: { id: string; name: string; input: unknown }[] = [];
  if (choice.finish_reason === "tool_calls") {
    if (!choice.message.tool_calls?.length) {
      return { success: false as const, error: "模型未返回工具调用" };
    }

    for (const call of choice.message.tool_calls) {
      if (call.function.name !== "search_products") {
        return { success: false as const, error: "不支持的工具" };
      }

      try {
        toolCalls.push({
          id: call.id,
          name: call.function.name,
          input: JSON.parse(call.function.arguments),
        });
      } catch {
        return {
          success: false as const,
          error: "工具调用参数不是有效的 JSON",
        };
      }
    }
  }

  return {
    success: true as const,
    finishReason: choice.finish_reason,
    assistantMessage: choice.message,
    toolCalls,
  };
}

export async function requestAgentTurn(
  env: ChatEnv,
  messages: AgentMessage[],
  signal: AbortSignal,
  toolChoice: "auto" | "none" = "auto",
) {
  if (!env.OPENAI_MODEL?.trim()) {
    throw new Error("未配置模型名称");
  }

  const baseUrl = (env.OPENAI_BASE_URL || "https://api.deepseek.com").replace(
    /\/+$/,
    "",
  );
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-type": "application/json",
      Accept: "application/json",
      ...(env.OPENAI_API_KEY
        ? { Authorization: `Bearer ${env.OPENAI_API_KEY}` }
        : {}),
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      messages,
      tools: [searchProductToolDefinition],
      tool_choice: toolChoice,
      stream: false,
      max_tokens: 600,
      thinking: {
        type: "disabled",
      },
    }),
    redirect: "manual",
    signal,
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`模型请求失败：${response.status}`);
  }

  const result: unknown = await response.json();
  return parseAgentResponse(result);
}

export async function runShoppingAgent(
  env: ChatEnv,
  db: D1Database,
  userMessage: string,
  signal: AbortSignal,
  history: { role: "user" | "assistant"; content: string }[] = [],
) {
  const messages: AgentMessage[] = [
    {
      role: "system",
      content:
        "你是 SmartPick 智能导购助手。" +
        "需要查询商品时使用工具。" +
        "只能依据工具返回的数据推荐商品，不得编造。",
    },
    ...history,
    {
      role: "user",
      content: userMessage,
    },
  ];

  // 第一次模型请求
  const first = await requestAgentTurn(env, messages, signal);

  if (!first.success) {
    throw new Error(first.error);
  }

  // 如果模型不需要调用工具，直接返回回答
  if (first.finishReason === "stop") {
    const reply = first.assistantMessage.content?.trim();

    if (!reply) {
      throw new Error("模型未返回有效回答");
    }

    return reply;
  }

  // 保存模型生成的工具调用消息
  messages.push(first.assistantMessage);

  for (const call of first.toolCalls) {
    const result = await searchProductTool(db, call.input);
    messages.push({
      role: "tool",
      tool_call_id: call.id,
      content: JSON.stringify(result),
    });
  }

  const second = await requestAgentTurn(env, messages, signal, "none");
  if (!second.success) {
    throw new Error(second.error);
  }
  if (second.finishReason !== "stop") {
    throw new Error("模型未返回最终回答");
  }

  const reply = second.assistantMessage.content?.trim();
  if (!reply) {
    throw new Error("模型未返回有效回答");
  }
  return reply;
}
