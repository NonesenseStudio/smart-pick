<script setup lang="ts">
import { computed, ref } from "vue";
import { Button as AButton } from "antdv-next";
import type { AssistantAttachment, Preferences } from "../../../shared/types";
import { request } from "../../api/request";
import { useShopStore } from "../../stores/shop";
import ProductCompareModal from "../ProductCompareModal.vue";
import ProductArtwork from "../ProductArtwork.vue";
import { formatPrice } from "../../formatPrice";

const props = defineProps<{ result: AssistantAttachment }>();
const shop = useShopStore();
const state = ref<"idle" | "saving" | "saved">("idle");
const error = ref("");
const compareOpen = ref(false);
const compareProducts = computed(() => {
  const result = props.result;
  return result.type === "products" || result.type === "comparison"
    ? result.products.slice(0, 4)
    : [];
});

async function save() {
  const result = props.result;
  error.value = "";
  state.value = "saving";
  try {
    if (result.type === "cart_proposal") {
      await shop.addItems(
        result.id,
        result.products.map((p) => ({ productId: p.id, quantity: p.quantity })),
      );
    } else if (result.type === "preferences") {
      await request<Preferences>("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.preferences),
      });
    }
    state.value = "saved";
  } catch (cause) {
    state.value = "idle";
    error.value = cause instanceof Error ? cause.message : "操作失败，请重试";
  }
}
</script>

<template>
  <div class="result">
    <template v-if="result.type === 'sources'">
      <details v-for="source in result.sources" :key="source.id">
        <summary>{{ source.title }}</summary>
        <p>{{ source.text }}</p>
      </details>
    </template>
    <template v-else-if="result.type === 'preferences'">
      <a-button
        size="small"
        :loading="state === 'saving'"
        :disabled="state === 'saved'"
        @click="save"
      >
        {{ state === "saved" ? "已保存选购偏好" : "保存为选购偏好" }}
      </a-button>
    </template>
    <template v-else>
      <p v-if="result.type === 'bundle'" class="sum">
        组合合计 ¥{{ result.total.toFixed(2) }} · 预算 ¥{{ result.budget }}
      </p>
      <ul class="products">
        <li v-for="p in result.products" :key="p.id">
          <RouterLink class="productLink" :to="`/products/${p.id}`">
            <ProductArtwork :category-id="p.categoryId" />
            <div class="productBody">
              <strong class="productName">{{ p.name }}</strong>
              <div class="productPrice">
                <strong>{{ formatPrice(p.price) }}</strong>
                <span>{{
                  "quantity" in p
                    ? `${p.quantity} 件`
                    : p.stock > 0
                      ? `库存 ${p.stock} 件`
                      : "暂时缺货"
                }}</span>
              </div>
            </div>
          </RouterLink>
        </li>
      </ul>
      <a-button
        v-if="result.type === 'cart_proposal'"
        type="primary"
        :loading="state === 'saving'"
        :disabled="state === 'saved' || shop.states.cart.busy"
        @click="save"
        >{{ state === "saved" ? "已加入购物车" : "确认加入购物车" }}</a-button
      >
    </template>
    <template v-if="compareProducts.length >= 2">
      <a-button size="small" aria-haspopup="dialog" @click="compareOpen = true"
        >对比商品</a-button
      >
      <ProductCompareModal
        :open="compareOpen"
        :ids="
          result.type === 'products'
            ? compareProducts.map((p) => p.id)
            : undefined
        "
        :products="result.type === 'comparison' ? compareProducts : undefined"
        @close="compareOpen = false"
      />
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.result {
  margin: 10px 0;
}
.products {
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr));
  gap: 12px;
}
.products li {
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: 8px;
}
.productLink {
  display: block;
  height: 100%;
  color: inherit;
  text-decoration: none;
}
.productLink:hover .productName {
  text-decoration: underline;
}
.productBody {
  padding: 12px;
}
.productName {
  display: block;
  margin-bottom: 10px;
}
.productPrice {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
}
.productPrice strong {
  color: #c44732;
}
.productPrice span {
  color: var(--app-text-muted);
  font-size: 12px;
}
.sum {
  font-weight: 600;
  margin: 0 0 8px;
}
details {
  padding: 9px 0;
  border-bottom: 1px solid var(--app-border);
}
summary {
  cursor: pointer;
}
.error {
  color: #b83d2a;
}
</style>
