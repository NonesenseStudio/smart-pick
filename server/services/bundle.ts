import type { ProductDetail } from "../../shared/types";
const cents = (price: number) => Math.round(price * 100);

export function planBundle(
  products: ProductDetail[],
  categories: number[],
  budget: number,
  usage = "",
) {
  const cap = cents(budget);
  let states: { products: ProductDetail[]; total: number; score: number }[] = [
    { products: [], total: 0, score: 0 },
  ];
  for (const category of categories) {
    const choices = products
      .filter((p) => p.categoryId === category && p.stock > 0)
      .sort((a, b) => a.price - b.price || a.id - b.id);
    const next = new Map<number, (typeof states)[number]>();
    for (const state of states) {
      for (const product of choices) {
        const total = state.total + cents(product.price);
        if (total > cap) continue;
        const matchesUsage = usage && product.specs["用途"]?.includes(usage);
        const score = state.score + (matchesUsage ? 10 : 0);
        if ((next.get(total)?.score ?? -1) < score) {
          next.set(total, {
            products: [...state.products, product],
            total,
            score,
          });
        }
      }
    }
    // Discard plans that cost more without improving the usage score.
    let bestScore = -1;
    states = [];
    for (const candidate of [...next.values()].sort(
      (a, b) => a.total - b.total,
    )) {
      if (candidate.score <= bestScore) continue;
      states.push(candidate);
      bestScore = candidate.score;
    }
  }
  const best = states.at(-1);
  return best
    ? { products: best.products, total: best.total / 100, budget }
    : null;
}
