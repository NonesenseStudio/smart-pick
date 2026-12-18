import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { getHealth } from "../api/health";
import { getProducts } from "../api/product";
import { getCategories } from "../api/category";
import { request } from "../api/request";
import type {
  CartItem,
  Category,
  Product,
  HealthData,
} from "../../shared/types";
export const useShopStore = defineStore("shop", () => {
  const health = ref<HealthData>();
  const products = ref<Product[]>([]);
  const categories = ref<Category[]>([]);
  const cart = ref<CartItem[]>([]);
  const keyword = ref("");
  const category = ref("");
  const sort = ref(0);
  const error = ref("");
  const busy = ref(false);
  const count = computed(() => cart.value.reduce((n, p) => n + p.quantity, 0));
  const total = computed(() =>
    cart.value.reduce((n, p) => n + p.quantity * p.price, 0),
  );
  const filtered = computed(() =>
    products.value
      .filter(
        (p) =>
          (!category.value || p.categoryId === Number(category.value)) &&
          p.name.toLowerCase().includes(keyword.value.trim().toLowerCase()),
      )
      .sort((a, b) => sort.value * (a.price - b.price)),
  );

  async function run(action: () => Promise<void>) {
    busy.value = true;
    error.value = "";
    try {
      await action();
    } catch (e) {
      error.value = e instanceof Error ? e.message : "请求失败，请重试";
    } finally {
      busy.value = false;
    }
  }
  async function refresh() {
    health.value = await getHealth();
    categories.value = await getCategories();
    products.value = await getProducts();
    cart.value = await request<CartItem[]>("/api/cart");
  }
  function update(productId: number, quantity: number) {
    run(async () => {
      await request("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quantity }),
      });
      cart.value = await request<CartItem[]>("/api/cart");
    });
  }
  function quantity(id: number) {
    return cart.value.find((p) => p.id === id)?.quantity ?? 0;
  }

  return {
    health,
    products,
    categories,
    cart,
    keyword,
    category,
    sort,
    error,
    busy,
    count,
    total,
    filtered,
    run,
    refresh,
    update,
    quantity,
  };
});
