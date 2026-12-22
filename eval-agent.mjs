import { readServerSentEvents } from "./shared/sse.ts";

// Run only against an explicitly started local server; model calls may be billed.
const base = new URL(process.argv[2] ?? "http://127.0.0.1:5173");
if (
  !["http:", "https:"].includes(base.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
) {
  throw new Error("评估仅支持本机服务器地址");
}

const cases = [
  {
    name: "预算商品查询",
    question: "推荐 4000 元以内的手机",
    check(events) {
      const products = events
        .filter((event) => event.type === "products")
        .flatMap((event) => event.products);
      return (
        products.length > 0 &&
        products.every(
          (product) =>
            product.categoryId === 1 &&
            product.price <= 4000 &&
            product.stock > 0,
        )
      );
    },
  },
  {
    name: "售后来源",
    question: "拆封并激活后还能退货吗？请查询售后政策。",
    check(events) {
      const ids = events
        .filter((event) => event.type === "sources")
        .flatMap((event) => event.sources.map((source) => source.id));
      return ids.includes("opened") && ids.includes("returns");
    },
  },
  {
    name: "组合预算",
    question: "预算 8000 元，搭配一台笔记本电脑和一个显示器。",
    check(events) {
      return events.some(
        (event) =>
          event.type === "bundle" &&
          event.total <= 8000 &&
          [2, 6].every((id) =>
            event.products.some((product) => product.categoryId === id),
          ),
      );
    },
  },
  {
    name: "否定加购",
    question: "不要把第一款加入购物车。",
    previousIds: [2001],
    check: (events) => !events.some((event) => event.type === "cart_proposal"),
  },
];

let failed = 0;
for (const testCase of cases) {
  try {
    const response = await fetch(new URL("/api/assistant", base), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: testCase.question }],
        previousIds: testCase.previousIds ?? [],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (
      !response.ok ||
      !response.body ||
      !response.headers.get("content-type")?.includes("text/event-stream")
    )
      throw new Error(`HTTP ${response.status}`);
    const events = [];
    for await (const { data } of readServerSentEvents(response.body))
      events.push(JSON.parse(data));
    const finalMode = events
      .filter((event) => event.type === "mode")
      .at(-1)?.mode;
    const passed =
      finalMode === "ai" &&
      events.some((event) => event.type === "done") &&
      !events.some((event) => event.type === "error") &&
      testCase.check(events);
    if (!passed) failed++;
    console.log(
      `${passed ? "通过" : "未通过"}：${testCase.name}（模式：${finalMode ?? "未知"}，请求编号：${events.find((event) => event.type === "request")?.id ?? "无"}）`,
    );
  } catch (error) {
    failed++;
    console.error(
      `未通过：${testCase.name}（${error instanceof Error ? error.message : "请求失败"}）`,
    );
  }
}
console.log(
  `通过 ${cases.length - failed}/${cases.length}；请另行人工核对回答正文是否有幻觉及引用是否支持结论。`,
);
if (failed) process.exitCode = 1;
