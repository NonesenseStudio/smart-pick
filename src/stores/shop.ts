import { computed, ref, reactive, watch } from "vue";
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
  const states = reactive({
    health: { busy: false, error: "" },
    categories: { busy: false, error: "" },
    products: { busy: false, error: "" },
    cart: { busy: false, error: "" },
  });
  const busy = computed(() => states.products.busy || states.cart.busy);
  const error = computed(
    () => states.products.error || states.categories.error || states.cart.error,
  );
  let productRequest = 0;
  const count = computed(() => cart.value.reduce((n, p) => n + p.quantity, 0));
  const total = computed(() =>
    cart.value.reduce((n, p) => n + p.quantity * p.price, 0),
  );
  const filtered = computed(() =>
    [...products.value].sort((a, b) => sort.value * (a.price - b.price)),
  );
  async function load<K extends keyof typeof states>(
    key: K,
    action: () => Promise<void>,
  ) {
    states[key].busy = true;
    states[key].error = "";
    try {
      await action();
    } catch (e) {
      states[key].error = e instanceof Error ? e.message : "请求失败，请重试";
    } finally {
      states[key].busy = false;
    }
  }
  async function loadProducts() {
    const sequence = ++productRequest;
    states.products.busy = true;
    states.products.error = "";
    try {
      const result = await getProducts({
        keyword: keyword.value.trim(),
        categoryId: category.value ? Number(category.value) : undefined,
      });
      if (sequence === productRequest) products.value = result;
    } catch (e) {
      if (sequence === productRequest)
        states.products.error =
          e instanceof Error ? e.message : "请求失败，请重试";
    } finally {
      if (sequence === productRequest) states.products.busy = false;
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch([keyword, category], () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void loadProducts();
    }, 250);
  });
  async function refresh() {
    await Promise.all([
      load("health", async () => {
        health.value = await getHealth();
      }),
      load("categories", async () => {
        categories.value = await getCategories();
      }),
      loadProducts(),
      load("cart", async () => {
        cart.value = await request<CartItem[]>("/api/cart");
      }),
    ]);
  }
  function update(productId: number, quantity: number) {
    void load("cart", async () => {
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
    states,
    refresh,
    update,
    quantity,
  };
});
