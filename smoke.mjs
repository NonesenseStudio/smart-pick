import { createServer } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { createServer as createHttpServer } from "node:http";
import { resolve } from "node:path";
import { mkdir, mkdtemp } from "node:fs/promises";
import assert from "node:assert/strict";
import { planBundle } from "./server/services/bundle.ts";
process.env.CLOUDFLARE_DEV_REGISTRY_PATH ??= resolve(
  ".cloudflare",
  "smoke-registry",
);
await mkdir(".cloudflare", { recursive: true });
const statePath = await mkdtemp(resolve(".cloudflare", "smoke-state-"));
const upstream = createHttpServer(async (request, response) => {
  let data = "";
  for await (const part of request) data += part;
  const body = JSON.parse(data);
  response.setHeader("Content-Type", "application/json");
  assert.equal(body.model, "smoke-model");
  const message = body.messages.at(-1);
  if (message.role === "user" && message.content === "幻觉测试") {
    response.setHeader("Content-Type", "text/event-stream");
    response.write(
      `data: ${JSON.stringify({ choices: [{ delta: { content: "虚构商品售价 1 元" } }] })}\n\n`,
    );
    response.write(
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`,
    );
    response.end("data: [DONE]\n\n");
    return;
  }
  if (message.role === "tool" && JSON.parse(message.content).length) {
    response.setHeader("Content-Type", "text/event-stream");
    for (const content of ["找到了", "符合预算的手机。"]) {
      response.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`,
      );
    }
    response.write(
      `data: ${JSON.stringify({ choices: [{ finish_reason: "stop", delta: {} }] })}\n\n`,
    );
    response.write(
      `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 4 } })}\n\n`,
    );
    response.end("data: [DONE]\n\n");
    return;
  }
  if (message.role === "user") {
    response.setHeader("Content-Type", "text/event-stream");
    const deltas = [
      {
        index: 0,
        id: "search-initial",
        function: { name: "search_products", arguments: '{"categoryId":1,' },
      },
      { index: 0, function: { arguments: '"maxPrice":1000}' } },
    ];
    for (const delta of deltas) {
      response.write(
        `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [delta] } }] })}\n\n`,
      );
    }
    response.write(
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "tool_calls" }] })}\n\n`,
    );
    response.end("data: [DONE]\n\n");
    return;
  }
  const followUp = message.role === "tool";
  response.end(
    JSON.stringify({
      choices: [
        {
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: followUp ? "search-expanded" : "search-initial",
                function: {
                  name: "search_products",
                  arguments: JSON.stringify({
                    categoryId: 1,
                    maxPrice: followUp ? 4000 : 1000,
                  }),
                },
              },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 4 },
    }),
  );
});
await new Promise((resolve, reject) => {
  upstream.once("error", reject);
  upstream.listen(0, "127.0.0.1", resolve);
});
const server = await createServer({
  configFile: false,
  envDir: ".cloudflare",
  cacheDir: "node_modules/.vite-smoke",
  plugins: [
    cloudflare({
      persistState: { path: statePath },
      remoteBindings: false,
      inspectorPort: false,
      types: { generate: false },
      config: (loaded) => ({
        ...loaded,
        worker: {
          ...loaded.worker,
          name: "smart-pick-smoke",
          env: {
            DB: loaded.worker.env.DB,
            OPENAI_BASE_URL: {
              type: "text",
              value: `http://127.0.0.1:${upstream.address().port}/v1`,
            },
            OPENAI_MODEL: { type: "text", value: "smoke-model" },
            ASSISTANT_DAILY_CALLS: { type: "text", value: "4" },
          },
        },
      }),
    }),
  ],
  server: { host: "127.0.0.1", port: 5198, hmr: false },
});
try {
  await server.listen();
  const bundleCandidates = Array.from({ length: 9 }, (_, index) => ({
    id: index + 1,
    categoryId: 1,
    price: index + 1,
    stock: 1,
    name: `商品${index + 1}`,
    specs: { 用途: index === 8 ? "前端开发" : "办公" },
  }));
  const candidatePlan = planBundle(
    [
      ...bundleCandidates,
      { id: 10, categoryId: 2, price: 1, stock: 1, name: "配件", specs: {} },
    ],
    [1, 2],
    20,
    "前端开发",
  );
  assert.equal(candidatePlan.products[0].id, 9);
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
    [1003, 2001],
  );
  await call("products?minPrice=6000&maxPrice=3000", "GET", undefined, "", 400);
  await call("products", "POST", {}, "", 400);
  await call(
    "products",
    "POST",
    { name: "测试", categoryId: 1, price: 1, stock: 1 },
    "",
    403,
  );
  assert.equal((await call("products/2001")).data.specs["内存"], "32 GB");
  assert.equal((await call("compare?ids=2002,2001")).data[0].id, 2002);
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
  assert.equal((await call("health")).data.ai, true);
  const assistant = async (content, options = {}) => {
    const response = await fetch(base + "assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        messages: [{ role: "user", content }],
        demo: true,
        ...options,
      }),
    });
    assert.equal(response.status, 200);
    const events = (await response.text())
      .trim()
      .split("\n\n")
      .map((line) => JSON.parse(line.slice(6)));
    assert.equal(events[0]?.type, "request");
    assert.match(events[0].id, /^[0-9a-f-]{36}$/);
    assert.equal(events[0].id, response.headers.get("x-request-id"));
    assert.equal(events.at(-1)?.type, "done", JSON.stringify(events));
    return events;
  };
  const model = await assistant("1000 元内有手机吗？如果没有就提高到 4000 元", {
    demo: false,
  });
  const hallucinationCookie = (await call("cart")).cookie;
  const hallucinationResponse = await fetch(base + "assistant", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: hallucinationCookie,
    },
    body: JSON.stringify({ messages: [{ role: "user", content: "幻觉测试" }] }),
  });
  const hallucinationEvents = (await hallucinationResponse.text())
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)));
  assert.equal(
    hallucinationEvents.find((event) => event.type === "mode").mode,
    "ai",
  );
  assert.equal(
    hallucinationEvents.filter((event) => event.type === "mode").at(-1).mode,
    "demo",
  );
  assert.ok(
    !hallucinationEvents.some(
      (event) => event.type === "text" && event.text.includes("虚构商品"),
    ),
  );
  assert.equal(model.find((event) => event.type === "mode").mode, "ai");
  assert.equal(
    model.filter((event) => event.type === "trace" && event.state === "done")
      .length,
    2,
  );
  assert.equal(model.find((event) => event.type === "usage").calls, 3);
  assert.deepEqual(
    model.filter((event) => event.type === "text").map((event) => event.text),
    ["找到了符合预算的手机。"],
  );
  const limited = await assistant("推荐一台手机", { demo: false });
  assert.equal(limited.find((event) => event.type === "mode").mode, "demo");
  const brandOnly = await assistant("只考虑联想的笔记本");
  const brandedProducts = brandOnly
    .filter((event) => event.type === "products")
    .flatMap((event) => event.products);
  assert.ok(brandedProducts.length);
  assert.ok(brandedProducts.every((product) => product.brand === "联想"));
  const negative = await assistant("不要把第一款加入购物车", {
    previousIds: [2001],
  });
  assert.ok(!negative.some((event) => event.type === "cart_proposal"));
  const comparison = await assistant("对比第一款和第二款", {
    previousIds: [2001, 2002],
  });
  assert.equal(
    comparison.find((event) => event.type === "comparison").products.length,
    2,
  );
  const policies = await assistant("拆封之后七天内可以退货吗？");
  assert.ok(
    policies
      .find((event) => event.type === "sources")
      .sources.some((source) => source.id === "opened"),
  );
  const bundle = await assistant("预算 8000 元搭配笔记本、显示器和无线鼠标");
  const plan = bundle.find((event) => event.type === "bundle");
  assert.equal(plan.products.length, 3);
  assert.equal(
    plan.total,
    plan.products.reduce((sum, product) => sum + product.price, 0),
  );
  assert.ok(plan.total <= 8000);
  const proposal = (
    await assistant("把第一款加入购物车", { previousIds: [2001] })
  ).find((event) => event.type === "cart_proposal");
  assert.ok(proposal.id);
  assert.deepEqual((await call("cart", "GET", undefined, cookie)).data, []);
  const add = { id: proposal.id, items: [{ productId: 2001, quantity: 1 }] };
  const adds = await Promise.all(
    [1, 2].map(() =>
      fetch(base + "cart/add", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify(add),
      }),
    ),
  );
  assert.deepEqual(adds.map((response) => response.status).sort(), [200, 409]);
  assert.equal(
    (await call("cart", "GET", undefined, cookie)).data[0].quantity,
    1,
  );
  await call(
    "cart/add",
    "POST",
    { ...add, items: [{ productId: 2001, quantity: 2 }] },
    cookie,
    409,
  );
  const purchase = {
    id: crypto.randomUUID(),
    items: [{ productId: 2001, quantity: 1, price: 4999 }],
  };
  await call(
    "orders",
    "POST",
    { ...purchase, items: [{ ...purchase.items[0], price: 1 }] },
    cookie,
    409,
  );
  const orders = await Promise.all([
    call("orders", "POST", purchase, cookie, 201),
    call("orders", "POST", purchase, cookie, 201),
  ]);
  assert.deepEqual(orders[0].data, orders[1].data);
  assert.equal((await call("orders", "GET", undefined, cookie)).data.length, 1);
  assert.deepEqual((await call("orders")).data, []);
  assert.deepEqual((await call("cart", "GET", undefined, cookie)).data, []);
  await call("preferences", "PUT", { budget: 6100, usage: "前端开发" }, cookie);
  await call("preferences", "PUT", { brand: "联想" }, cookie);
  assert.deepEqual((await call("preferences", "GET", undefined, cookie)).data, {
    budget: 6100,
    usage: "前端开发",
    brand: "联想",
  });
  assert.deepEqual((await call("preferences")).data, {});
  await call("demo/reset", "POST", {}, cookie);
  await call("cart/add", "POST", add, cookie, 409);
  assert.deepEqual((await call("cart", "GET", undefined, cookie)).data, []);
  assert.deepEqual((await call("orders", "GET", undefined, cookie)).data, []);
  assert.deepEqual(
    (await call("preferences", "GET", undefined, cookie)).data,
    {},
  );
} finally {
  await server.close();
  await new Promise((resolve) => upstream.close(resolve));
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
import { searchKnowledge } from "./server/services/knowledge.ts";

let cachedVectors;
let embeddingCalls = 0;
const knowledgeStore = {
  prepare() {
    return {
      bind(...args) {
        return {
          async first() {
            return cachedVectors;
          },
          async run() {
            cachedVectors = args[1];
          },
        };
      },
    };
  },
};
const embeddingAI = {
  async run(model, { text }) {
    assert.equal(model, "@cf/baai/bge-m3");
    assert.equal(text.length, embeddingCalls === 0 ? 6 : 1);
    embeddingCalls++;
    return {
      data: text.map((_, index) =>
        index === 0 || index === 2 ? [0, 1] : [-1, 0],
      ),
    };
  },
};
for (let attempt = 0; attempt < 2; attempt++) {
  const result = await searchKnowledge(
    knowledgeStore,
    "开过机能寄回吗",
    embeddingAI,
    async () => {},
  );
  assert.equal(result.method, "semantic");
  assert.deepEqual(
    result.sources.map((source) => source.id),
    ["opened"],
  );
}
assert.equal(embeddingCalls, 2);

// Fixed keyword-retrieval cases measure source recall independently of an LLM.
const knowledgeCases = [
  { query: "七天内可以退货吗", expected: ["returns"] },
  { query: "拆封并激活后还能退货吗", expected: ["opened", "returns"] },
  { query: "商品保修多久", expected: ["warranty"] },
  { query: "模拟订单会发货吗", expected: ["delivery"] },
  { query: "前端开发应该看什么内存配置", expected: ["notebook"] },
  { query: "你们卖咖啡吗", expected: [] },
];
for (const testCase of knowledgeCases) {
  const { sources, method } = await searchKnowledge(
    knowledgeStore,
    testCase.query,
    undefined,
    async () => {},
  );
  const ids = sources.map((source) => source.id);
  assert.equal(method, "keyword");
  for (const id of testCase.expected)
    assert.ok(ids.includes(id), `${testCase.query}: missing ${id}`);
  if (!testCase.expected.length) assert.deepEqual(ids, []);
}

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
