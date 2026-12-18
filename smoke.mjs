import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5198 },
});
try {
  await server.listen();
  const base = server.resolvedUrls.local[0] + "api/";
  async function call(path, method = "GET", data, cookie = "", status = 200) {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    console.log(path, res.status, result.message ?? result.error?.message);
    assert.equal(res.status, status);
    return {
      data: result.data,
      cookie: res.headers.get("set-cookie")?.split(";")[0],
    };
  }
  assert.equal(
    (await call("products?keyword=mac&categoryId=2&maxPrice=6000")).data[0].id,
    1001,
  );
  assert.equal((await call("products/1001")).data.id, 1001);
  await call("products/abc", "GET", undefined, "", 400);
  await call("products/999999999", "GET", undefined, "", 404);
  assert.deepEqual(
    (await call("products?minPrice=4000&maxPrice=5000")).data.map((p) => p.id),
    [1003],
  );
  await call("products?minPrice=6000&maxPrice=3000", "GET", undefined, "", 400);
  await call("products", "POST", {}, "", 400);
  const { cookie } = await call("cart");
  assert.ok(cookie);
  const put = (quantity, status) =>
    call("cart", "PUT", { productId: 1001, quantity }, cookie, status);
  await put(2);
  assert.equal(
    (await call("cart", "GET", undefined, cookie)).data[0].quantity,
    2,
  );
  assert.equal((await call("cart")).data.length, 0);
  await put(99, 400);
  await put(0);
  assert.equal((await call("cart", "GET", undefined, cookie)).data.length, 0);
  await call("chat", "POST", { message: "   " }, "", 400);
  const answer = (
    await call("chat", "POST", { message: "预算4000元，有哪些现货？" })
  ).data;
  assert.equal(answer.mode, "demo");
  assert.match(answer.reply, /小米/);
  console.log(answer);
  await call(
    "chat/completions",
    "POST",
    { messages: [{ role: "system", content: "test" }] },
    "",
    400,
  );
  assert.equal(
    (await call("health")).data.ai,
    false,
    "请先关闭模型配置，再运行本地筛选测试",
  );
  const demo = await fetch(base + "chat/completions", {
    method: "POST",
    body: JSON.stringify({ messages: [{ role: "user", content: "推荐手机" }] }),
  });
  assert.match((await demo.json()).choices[0].message.content, /小米/);
} finally {
  await server.close();
}
import { answer as generate, complete } from "./server/chat.ts";
const fakeAI = {
  async run(model, { messages, max_tokens }) {
    assert.ok(model.startsWith("@cf/"));
    assert.deepEqual(
      messages.map((m) => m.role),
      ["system", "user"],
    );
    assert.equal(messages[1].content, "推荐手机");
    assert.match(messages[0].content, /测试手机/);
    assert.equal(max_tokens, 300);
    return { response: "测试回复" };
  },
};
assert.deepEqual(
  await generate(fakeAI, "推荐手机", [
    { name: "测试手机", price: 1000, stock: 1, categoryId: 1 },
  ]),
  { mode: "ai", reply: "测试回复" },
);

import { chat } from "./src/api/chat.ts";
const originalFetch = globalThis.fetch;
try {
  const messages = [
    { role: "user", content: "预算4000元" },
    { role: "assistant", content: "请问想买什么？" },
    { role: "user", content: "手机" },
  ];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === "/api/chat/completions") {
      return complete(
        {
          OPENAI_BASE_URL: "https://example.invalid/v1/",
          OPENAI_MODEL: "test-model",
          OPENAI_API_KEY: "test-key",
        },
        body.messages,
        [{ name: "测试手机", price: 3000, stock: 1 }],
        init.signal,
      );
    }
    assert.equal(url, "https://example.invalid/v1/chat/completions");
    assert.equal(init.headers.Authorization, "Bearer test-key");
    assert.equal(body.model, "test-model");
    assert.equal(body.stream, true);
    assert.match(body.messages[0].content, /测试手机/);
    assert.deepEqual(body.messages.slice(1), messages);
    const bytes = new TextEncoder().encode(
      ': ping\r\n\r\ndata: {"choices":[{"delta":{"role":"assistant"}}]}\n\n' +
        'data: {"choices":[{"delta":{"content":"推荐"}}]}\n\n' +
        'data: {"choices":[{"delta":{"content":"手机"}}]}\n\ndata: [DONE]\n\n',
    );
    return new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  };
  const signal = new AbortController().signal;
  assert.deepEqual(await Array.fromAsync(chat(messages, signal)), [
    "推荐",
    "手机",
  ]);
  globalThis.fetch = async () =>
    new Response('data: {"choices":[{"delta":{"content":"中断"}}]}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    });
  await assert.rejects(Array.fromAsync(chat(messages, signal)), /回复中断/);
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (url === "/api/chat/completions")
      return complete(
        {
          CHAT_API_PROTOCOL: "anthropic",
          ANTHROPIC_BASE_URL: "https://example.invalid/v1/",
          ANTHROPIC_MODEL: "test-claude",
          ANTHROPIC_API_KEY: "test-key",
          OPENAI_MODEL: "ignored",
        },
        body.messages,
        [{ name: "测试手机", price: 3000, stock: 1 }],
        init.signal,
      );
    assert.equal(url, "https://example.invalid/v1/messages");
    assert.equal(init.headers["x-api-key"], "test-key");
    assert.equal(init.headers["anthropic-version"], "2023-06-01");
    assert.equal(body.model, "test-claude");
    assert.match(body.system, /测试手机/);
    assert.deepEqual(body.messages, messages);
    return new Response(
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"推荐"}}\n\nevent: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"手机"}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n',
      { headers: { "Content-Type": "text/event-stream" } },
    );
  };
  assert.deepEqual(await Array.fromAsync(chat(messages, signal)), [
    "推荐",
    "手机",
  ]);
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ content: [{ type: "text", text: "普通回复" }] }),
      {
        headers: {
          "Content-Type": "application/json",
          "X-Chat-Protocol": "anthropic",
        },
      },
    );
  assert.deepEqual(await Array.fromAsync(chat(messages, signal)), ["普通回复"]);
  for (const protocol of ["openai", "anthropic"]) {
    globalThis.fetch = async (url, init) => {
      if (url === "/api/products")
        return Response.json({
          code: 200,
          data: [{ name: "测试手机", price: 1000, stock: 1, categoryId: 1 }],
        });
      if (url === "/api/categories")
        return Response.json({ code: 200, data: [{ id: 1, name: "手机" }] });
      assert.equal(
        url,
        `https://example.invalid/v1/${protocol === "openai" ? "chat/completions" : "messages"}`,
      );
      assert.equal(
        protocol === "openai"
          ? init.headers.Authorization
          : init.headers["x-api-key"],
        protocol === "openai" ? "Bearer test-key" : "test-key",
      );
      const body = JSON.parse(init.body);
      assert.match(
        protocol === "openai" ? body.messages[0].content : body.system,
        /测试手机/,
      );
      return Response.json(
        protocol === "openai"
          ? { choices: [{ message: { content: "测试回复" } }] }
          : { content: [{ type: "text", text: "测试回复" }] },
      );
    };
    assert.deepEqual(
      await Array.fromAsync(
        chat(messages, signal, {
          protocol,
          baseUrl: "https://example.invalid/v1",
          model: "test-model",
          apiKey: "test-key",
        }),
      ),
      ["测试回复"],
    );
  }
} finally {
  globalThis.fetch = originalFetch;
}
