import type { Ai, D1Database } from "@cloudflare/workers-types";
import type { KnowledgeSource } from "../../shared/types";
import { z } from "zod";

// Each article section is indexed as a separate chunk.
const chunks: (KnowledgeSource & { terms: string[] })[] = [
  {
    id: "returns",
    title: "演示售后政策 · 退货",
    text: "演示订单自签收次日起七日内可申请退货。商品、配件和赠品须齐全。因质量问题申请退货时，可提交故障说明。",
    terms: ["退货", "七天", "七日", "无理由", "退款", "return"],
  },
  {
    id: "opened",
    title: "演示售后政策 · 拆封与激活",
    text: "拆封检查不影响退货申请。已激活、有人为损伤或缺少配件的商品需要进一步核验。寄回设备前请备份数据并退出个人账户。",
    terms: ["拆封", "激活", "配件", "包装", "账户", "opened"],
  },
  {
    id: "warranty",
    title: "演示售后政策 · 保修",
    text: "演示商品自签收日起提供一年故障检测服务。人为损坏不在演示保修范围内。申请时提供订单号和故障描述。",
    terms: ["售后", "保修", "质保", "维修", "坏了", "故障", "warranty"],
  },
  {
    id: "delivery",
    title: "演示订单说明 · 发货与运费",
    text: "模拟订单不会发货或收取费用。订单页面显示的金额仅用于演示购物车和下单流程。",
    terms: ["发货", "物流", "运费", "到货", "付款", "配送", "shipping"],
  },
  {
    id: "notebook",
    title: "商品说明 · 笔记本电脑",
    text: "商品页的内存、硬盘、屏幕和重量适用于示例配置。前端开发同时运行多个项目时可优先比较 32 GB 内存，通勤时可比较机身重量。",
    terms: ["开发", "选配置", "内存", "硬盘", "重量", "笔记本说明", "specs"],
  },
];

const model = "@cf/baai/bge-m3";
const indexVersion = "demo-policy-v1";
const vectorsSchema = z.array(z.array(z.number()).min(1).max(2048));

export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let aNorm = 0;
  let bNorm = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aNorm += a[i] ** 2;
    bNorm += b[i] ** 2;
  }
  return aNorm && bNorm ? dot / Math.sqrt(aNorm * bNorm) : 0;
}

export async function searchKnowledge(
  db: D1Database,
  query: string,
  ai: Ai | undefined,
  reserve: () => Promise<void>,
) {
  const phrase = query.toLowerCase();
  const matches = chunks.map((chunk) => ({
    chunk,
    keywords: chunk.terms.filter((term) => phrase.includes(term)).length,
    similarity: 0,
  }));
  let method: "semantic" | "keyword" = "keyword";
  if (ai) {
    try {
      const saved = await db
        .prepare("SELECT vectors FROM knowledge_embeddings WHERE version = ?")
        .bind(indexVersion)
        .first<string>("vectors");
      let vectors = saved ? vectorsSchema.parse(JSON.parse(saved)) : undefined;
      await reserve();
      const embedded = await ai.run(model, {
        text: vectors
          ? [query]
          : [query, ...chunks.map((c) => c.title + "。" + c.text)],
      });
      const [queryVector, ...fresh] = vectorsSchema.parse(
        "data" in embedded ? embedded.data : undefined,
      );
      if (fresh.length === chunks.length) {
        vectors = fresh;
        await db
          .prepare(
            "INSERT OR IGNORE INTO knowledge_embeddings (version, vectors) VALUES (?, ?)",
          )
          .bind(indexVersion, JSON.stringify(vectors))
          .run();
      }
      if (!vectors || vectors.length !== chunks.length)
        throw new Error("无效的知识库向量");
      for (const [i, match] of matches.entries()) {
        match.similarity = cosine(queryVector, vectors[i]);
      }
      method = "semantic";
    } catch {
      // The same versioned chunks are available without an embedding provider.
    }
  }
  const sources = matches
    .filter((m) => m.keywords > 0 || m.similarity >= 0.67)
    .sort((a, b) => b.keywords - a.keywords || b.similarity - a.similarity)
    .slice(0, 3)
    .map(({ chunk: { id, title, text } }) => ({ id, title, text }));
  return { method, sources };
}
