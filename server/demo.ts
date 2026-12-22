import type { D1Database } from "@cloudflare/workers-types";
import type { ChatMessage, Preferences, ProductDetail } from "../shared/types";
import { categories } from "./db";
import { productDetails } from "./services/commerce";
import type { RunTool } from "./tools/registry";

const budgetFrom = (text: string) => {
  const explicit = text.match(
    /(?:预算|上限|不超过|控制在|提高到)\s*[¥￥]?\s*(\d+(?:\.\d+)?)/,
  );
  const amount =
    explicit ?? text.match(/(\d+(?:\.\d+)?)\s*(?:元|块|以内|以下)/);
  return amount ? Number(amount[1]) : undefined;
};

export function wantsCartAddition(text: string) {
  return (
    /加入|加购|加到购物车|帮我加/.test(text) &&
    !/(?:不要|别|不必|无需|不想|不能|取消|暂不|先不|不需要).{0,20}(?:加入|加购|加到|帮我加)/.test(
      text,
    )
  );
}

export function preferenceFrom(text: string) {
  const inferredBudget = budgetFrom(text);
  const budget =
    inferredBudget && inferredBudget <= 1000000 ? inferredBudget : undefined;
  const brand = text.match(
    /(?:偏好|喜欢|优先|只考虑)\s*(Apple|苹果|小米|联想|华硕|Redmi|一加|戴尔|罗技)/i,
  )?.[1];
  const usage = text.match(
    /前端开发|轻度游戏|移动办公|通勤|阅读|手写笔记/,
  )?.[0];
  return { budget, brand, usage };
}

export async function demoReply(
  db: D1Database,
  history: ChatMessage[],
  previousIds: number[],
  preferences: Preferences,
  run: RunTool,
): Promise<string> {
  const question = history.at(-1)!.content;
  const past = history
    .filter((m) => m.role === "user")
    .slice(0, -1)
    .reverse();
  const selected = categories.filter(
    ({ name }) =>
      question.includes(name.slice(0, 2)) ||
      (name === "无线鼠标" && question.includes("鼠标")),
  );
  const budget =
    budgetFrom(question) ??
    past
      .map((m) => budgetFrom(m.content))
      .find((price) => price !== undefined) ??
    preferences.budget ??
    undefined;
  const usage =
    preferenceFrom(question).usage ?? preferences.usage ?? undefined;

  if (
    /退货|拆封|保修|售后|质保|物流|发货|无理由|配送|退款|维修|运费|付款/.test(
      question,
    )
  ) {
    const { sources } = (await run("search_knowledge", {
      query: question.slice(0, 200),
    })) as { sources?: { text: string }[] };
    return sources?.length
      ? sources.map((s) => s.text).join("\n\n")
      : "商城资料里没有找到能确认这项政策的说明。";
  }

  const catalog = await productDetails(db);
  const namedIds = catalog
    .filter((p) => question.toLowerCase().includes(p.name.toLowerCase()))
    .map((p) => p.id);
  const numbered = [
    ...question.matchAll(/第\s*([一二三四1234])\s*(?:款|个|件|项)/g),
  ];
  const numberedIds = [
    ...new Set(
      numbered
        .map(
          ([, ordinal]) =>
            previousIds[
              "一二三四".includes(ordinal)
                ? "一二三四".indexOf(ordinal)
                : Number(ordinal) - 1
            ],
        )
        .filter((id) => id !== undefined),
    ),
  ];
  const referenced = namedIds.length
    ? namedIds
    : numberedIds.length
      ? numberedIds
      : previousIds;

  if (wantsCartAddition(question)) {
    const ids =
      /全部|整套|组合/.test(question) || namedIds.length || numberedIds.length
        ? referenced.slice(0, 6)
        : referenced.length === 1
          ? referenced
          : [];
    if (!ids.length) return "请告诉我想加入购物车的商品名称，或先查找商品。";
    const quantity = Number(question.match(/(\d+)\s*(?:件|台|个)/)?.[1] ?? 1);
    const result = (await run("propose_cart", { ids, quantity })) as {
      error?: string;
    };
    return result.error ?? "请核对下方商品和数量，再确认加入购物车。";
  }
  if (/购物车/.test(question)) {
    const result = (await run("get_cart", {})) as {
      items?: ProductDetail[];
      total?: number;
    };
    return result.items?.length
      ? `购物车里的商品有 ${result.items.map((p) => p.name).join("、")}，合计 ¥${result.total}。`
      : "购物车还是空的。";
  }
  if (/对比|比较|区别|差别/.test(question)) {
    const ids = referenced.slice(0, 4);
    if (ids.length < 2) {
      const choices = await run("search_products", {
        categoryId: selected[0]?.id,
        maxPrice: budget,
      });
      if (Array.isArray(choices) && choices.length >= 2)
        ids.push(
          ...choices
            .filter((p: ProductDetail) => !ids.includes(p.id))
            .slice(0, 2 - ids.length)
            .map((p: ProductDetail) => p.id),
        );
    }
    if (ids.length < 2) return "请提供至少两件要对比的商品。";
    const result = (await run("compare_products", { ids })) as {
      error?: string;
    };
    return result.error ?? "下表列出了商品的价格、库存和已录入的参数。";
  }
  if (selected.length >= 2 && /搭配|组合|一套|总价|分别|各一/.test(question)) {
    if (!budget) return "请告诉我整套商品的预算上限。";
    const plan = (await run("plan_bundle", {
      categoryIds: selected.map((c) => c.id),
      budget,
      usage,
    })) as { total?: number; error?: string } | null;
    return (
      plan?.error ??
      (plan?.total !== undefined
        ? `这套组合还剩 ¥${(budget - plan.total).toFixed(2)} 的预算。`
        : `目前没有总价低于或等于 ¥${budget} 的现货组合。`)
    );
  }
  if (
    referenced.length &&
    (namedIds.length || numberedIds.length) &&
    /库存|有货|详情|参数/.test(question)
  ) {
    const result = (await run("get_product_stock", {
      productId: referenced[0],
    })) as ProductDetail & { error?: string };
    return (
      result.error ??
      `${result.name} 当前库存 ${result.stock} 件，售价 ¥${result.price}。`
    );
  }
  const category =
    selected[0] ??
    categories.find(({ name }) =>
      past.some((m) => m.content.includes(name.slice(0, 2))),
    );
  const fallback = question.match(
    /(?:如果没有|没有就|否则).*?(\d+)\s*(?:元|块|以内)?/,
  );
  const firstBudget = fallback
    ? budgetFrom(question.split(/如果没有|没有就|否则/)[0])
    : budget;
  const strictBrand = /只考虑|只要|仅考虑|仅限|只选/.test(question)
    ? preferenceFrom(question).brand
    : undefined;
  const brandFilter = strictBrand === "苹果" ? "Apple" : strictBrand;
  let matches = await run("search_products", {
    categoryId: category?.id,
    maxPrice: firstBudget,
    brand: brandFilter,
  });
  if (Array.isArray(matches) && !matches.length && fallback) {
    matches = await run("search_products", {
      categoryId: category?.id,
      maxPrice: Number(fallback[1]),
      brand: brandFilter,
    });
  }
  if (!Array.isArray(matches)) return "商品查询失败，请调整条件后重试。";
  if (!matches.length) return "当前没有符合条件的现货。";
  const brand = preferenceFrom(question).brand ?? preferences.brand;
  const preferred = brand
    ? matches.filter(
        (p: ProductDetail) =>
          p.brand === brand || (brand === "苹果" && p.brand === "Apple"),
      )
    : [];
  const recommendations = (preferred.length ? preferred : matches).slice(
    0,
    4,
  ) as ProductDetail[];
  return `找到 ${matches.length} 件现货，可以先看看 ${recommendations.map((p) => `**${p.name}**（¥${p.price}）`).join("、")}。`;
}
