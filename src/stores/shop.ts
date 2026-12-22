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
  PurchaseItem,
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
  const total = computed(
    () =>
      cart.value.reduce(
        (n, p) => n + p.quantity * Math.round(p.price * 100),
        0,
      ) / 100,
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
    productRequest++;
    states.products.busy = true;
    states.products.error = "";
    clearTimeout(timer);
    timer = setTimeout(() => {
      void loadProducts();
    }, 250);
  });
  let cartLoad: Promise<void> | undefined;
  let cartLoaded = false;
  function refreshCart() {
    if (states.cart.busy && !cartLoad) return Promise.resolve();
    cartLoad ??= load("cart", async () => {
      cart.value = await request<CartItem[]>("/api/cart");
      cartLoaded = true;
    }).finally(() => {
      cartLoad = undefined;
    });
    return cartLoad;
  }
  async function ensureCart() {
    if (!cartLoaded) await refreshCart();
  }
  async function refresh() {
    await Promise.all([
      load("health", async () => {
        health.value = await getHealth();
      }),
      load("categories", async () => {
        categories.value = await getCategories();
      }),
      loadProducts(),
      refreshCart(),
    ]);
  }
  function update(productId: number, quantity: number) {
    if (states.cart.busy) return;
    void load("cart", async () => {
      await request("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quantity }),
      });
      cart.value = await request<CartItem[]>("/api/cart");
    });
  }
  async function addItems(id: string, items: PurchaseItem[]) {
    await ensureCart();
    if (states.cart.busy) throw new Error("购物车正在更新，请稍后重试");
    states.cart.busy = true;
    states.cart.error = "";
    try {
      cart.value = await request<CartItem[]>("/api/cart/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, items }),
      });
    } finally {
      states.cart.busy = false;
    }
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
    refreshCart,
    ensureCart,
    addItems,
    update,
    quantity,
  };
});
