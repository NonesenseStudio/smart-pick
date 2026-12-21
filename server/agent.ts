import { usesOpenAI, type ChatEnv } from "./chat";
import { searchProductToolDefinition } from "./tools/search-products";
import { z } from "zod";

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

export function parseAgentResponse(input: unknown) {
  const parsed = agentResponseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "参数不合法",
    };
  }
  const choice = parsed.data.choices[0];
  if (
    choice.finish_reason !== "stop" &&
    choice.finish_reason !== "tool_calls"
  ) {
    return {
      success: false,
      error: `模型响应异常结束：${choice.finish_reason}`,
    };
  }

  const toolCalls: { id: string; name: string; input: unknown }[] = [];
  if (choice.finish_reason === "tool_calls") {
    if (!choice.message.tool_calls?.length) {
      return { success: false, error: "模型未返回工具调用" };
    }

    for (const call of choice.message.tool_calls) {
      if (call.function.name !== "search_products") {
        return { success: false, error: "不支持的工具" };
      }

      try {
        toolCalls.push({
          id: call.id,
          name: call.function.name,
          input: JSON.parse(call.function.arguments),
        });
      } catch {
        return { success: false, error: "工具调用参数不是有效的 JSON" };
      }
    }
  }

  return {
    finishReason: choice.finish_reason,
    assistantMessage: choice.message,
    toolCalls,
  };
}

export async function requestAgentTurn(
  env: ChatEnv,
  message: string,
  signal: AbortSignal,
) {
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-type": "application/json",
      Accept: "application/json",
      Authorization: "Bearer API_KEY",
    },
    body: JSON.stringify({
      model: "deepseek-flash",
      messages: [
        {
          role: "system",
          content:
            "你是 SmartPick 智能导购助手。" +
            "需要查询商品、价格或库存时，使用提供的工具。" +
            "不要编造商城中的商品信息。",
        },
        {
          role: "user",
          content: message,
        },
      ],
      tools: [searchProductToolDefinition],
      tool_choice: "auto",
      stream: false,
      max_tokens: 600,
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
