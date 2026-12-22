<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Button as AButton, Spin as ASpin } from "antdv-next";
import {
  ArrowLeftOutlined,
  MinusOutlined,
  PlusOutlined,
  ShoppingCartOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@antdv-next/icons";
import type { ProductDetail } from "../../shared/types";
import { request } from "../api/request";
import ProductArtwork from "../components/ProductArtwork.vue";
import { formatPrice } from "../formatPrice";
import { useShopStore } from "../stores/shop";

defineOptions({ inheritAttrs: false });
const route = useRoute();
const shop = useShopStore();
const product = ref<ProductDetail>();
const error = ref("");
const retry = ref(0);
const quantity = ref<number | "">(1);
const adding = ref(false);
const cartError = ref("");
const added = ref(0);
const zoomed = ref(false);
const lens = ref<{ x: number; y: number; width: number }>();
let pending: { productId: number; quantity: number; id: string } | undefined;

const categoryName = computed(
  () =>
    shop.categories.find((item) => item.id === product.value?.categoryId)?.name,
);
const inCart = computed(() =>
  product.value ? shop.quantity(product.value.id) : 0,
);
const available = computed(() =>
  Math.max(0, (product.value?.stock ?? 0) - inCart.value),
);
const maxQuantity = computed(() => Math.min(available.value, 999));
const validQuantity = computed(
  () =>
    typeof quantity.value === "number" &&
    Number.isInteger(quantity.value) &&
    quantity.value >= 1 &&
    quantity.value <= maxQuantity.value,
);
const busy = computed(() => adding.value || shop.states.cart.busy);
const subtotal = computed(() =>
  product.value && validQuantity.value
    ? (Math.round(product.value.price * 100) * Number(quantity.value)) / 100
    : undefined,
);

watch(
  [() => route.params.id, retry],
  async ([id], _, cleanup) => {
    if (!id) return;
    const controller = new AbortController();
    cleanup(() => controller.abort());
    product.value = undefined;
    error.value = "";
    quantity.value = 1;
    added.value = 0;
    cartError.value = "";
    pending = undefined;
    zoomed.value = false;
    lens.value = undefined;
    try {
      const result = await request<ProductDetail>(
        `/api/products/${encodeURIComponent(String(id))}`,
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) product.value = result;
    } catch (cause) {
      if (!controller.signal.aborted)
        error.value =
          cause instanceof Error ? cause.message : "无法读取商品详情";
    }
  },
  { immediate: true },
);

watch(maxQuantity, clampQuantity);

function clampQuantity() {
  quantity.value = Math.max(
    1,
    Math.min(Math.trunc(Number(quantity.value)), maxQuantity.value),
  );
}

function moveLens(event: PointerEvent) {
  if (event.pointerType !== "mouse" || zoomed.value) return;
  const stage = (event.currentTarget as HTMLElement).getBoundingClientRect();
  lens.value = {
    x: event.clientX - stage.left,
    y: event.clientY - stage.top,
    width: stage.width,
  };
}

function toggleZoom() {
  zoomed.value = !zoomed.value;
  lens.value = undefined;
}

async function addToCart() {
  if (!product.value || !validQuantity.value || busy.value) return;
  const productId = product.value.id;
  const amount = Number(quantity.value);
  if (pending?.productId !== productId || pending.quantity !== amount) {
    pending = { productId, quantity: amount, id: crypto.randomUUID() };
  }
  const operation = pending;
  added.value = 0;
  cartError.value = "";
  adding.value = true;
  try {
    await shop.addItems(operation.id, [{ productId, quantity: amount }]);
    if (pending === operation) {
      pending = undefined;
      added.value = amount;
    }
  } catch (cause) {
    if (pending === operation)
      cartError.value =
        cause instanceof Error ? cause.message : "无法加入购物车，请重试";
  } finally {
    adding.value = false;
  }
}
</script>

<template>
  <div class="shopPage productDetail">
    <RouterLink class="backLink" to="/products">
      <ArrowLeftOutlined aria-hidden="true" /> 返回商品列表
    </RouterLink>

    <template v-if="product">
      <article class="detailLayout" aria-labelledby="product-title">
        <figure class="detailGallery">
          <button
            type="button"
            class="detailImage"
            :class="{ zoomed }"
            aria-label="放大商品图片"
            :aria-pressed="zoomed"
            @click="toggleZoom"
            @pointermove="moveLens"
            @pointerleave="lens = undefined"
            @pointercancel="lens = undefined"
          >
            <ProductArtwork
              class="detailArtwork"
              :category-id="product.categoryId"
            />
            <span
              v-if="lens"
              class="imageLens"
              aria-hidden="true"
              :style="{
                '--lens-x': `${lens.x}px`,
                '--lens-y': `${lens.y}px`,
                '--enlarged-width': `${lens.width * 2}px`,
              }"
            >
              <ProductArtwork
                class="lensArtwork"
                :category-id="product.categoryId"
              />
            </span>
            <span class="zoomIcon" aria-hidden="true">
              <ZoomOutOutlined v-if="zoomed" />
              <ZoomInOutlined v-else />
            </span>
          </button>
          <figcaption>图片为分类示意</figcaption>
        </figure>

        <div class="purchasePanel">
          <p v-if="categoryName || product.brand" class="productMeta">
            {{ [categoryName, product.brand].filter(Boolean).join(" · ") }}
          </p>
          <h1 id="product-title">{{ product.name }}</h1>

          <div class="priceBox">
            <span>单价</span>
            <strong>{{ formatPrice(product.price) }}</strong>
          </div>

          <form class="purchaseForm" @submit.prevent="addToCart">
            <div class="quantityRow">
              <label for="product-quantity">购买数量</label>
              <div class="detailQuantity">
                <button
                  type="button"
                  aria-label="减少购买数量"
                  :disabled="busy || quantity === '' || quantity <= 1"
                  @click="quantity = Number(quantity) - 1"
                >
                  <MinusOutlined aria-hidden="true" />
                </button>
                <input
                  id="product-quantity"
                  v-model.number="quantity"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  :max="Math.max(1, maxQuantity)"
                  step="1"
                  :disabled="busy || !available"
                  @blur="clampQuantity"
                />
                <button
                  type="button"
                  aria-label="增加购买数量"
                  :disabled="busy || !validQuantity || quantity >= maxQuantity"
                  @click="quantity = Number(quantity) + 1"
                >
                  <PlusOutlined aria-hidden="true" />
                </button>
              </div>
              <span :class="{ inStock: product.stock > 0 }">
                {{
                  product.stock > 0 ? `库存 ${product.stock} 件` : "暂时缺货"
                }}
              </span>
            </div>

            <div class="purchaseTotals">
              <span v-if="inCart">购物车已有 {{ inCart }} 件</span>
              <span v-if="subtotal !== undefined && Number(quantity) > 1"
                >小计 <strong>{{ formatPrice(subtotal) }}</strong></span
              >
            </div>
            <a-button
              class="purchaseButton"
              html-type="submit"
              size="large"
              type="primary"
              :loading="adding"
              :disabled="busy || !validQuantity"
            >
              <template #icon
                ><ShoppingCartOutlined aria-hidden="true"
              /></template>
              {{
                product.stock === 0
                  ? "暂时缺货"
                  : available === 0
                    ? "已达库存上限"
                    : "加入购物车"
              }}
            </a-button>
            <RouterLink v-if="inCart" class="viewCart" to="/cart"
              >查看购物车</RouterLink
            >
          </form>
          <p v-if="added" class="purchaseNotice" role="status">
            已加入 {{ added }} 件商品
          </p>
          <p v-if="cartError" class="purchaseNotice" role="alert">
            {{ cartError }}
          </p>
        </div>
      </article>

      <div class="specsPanel" role="region" aria-labelledby="specs-title">
        <h2 id="specs-title">商品参数</h2>
        <dl v-if="Object.keys(product.specs).length">
          <div v-for="(value, name) in product.specs" :key="name">
            <dt>{{ name }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
        <p v-else>暂无商品参数</p>
      </div>
    </template>

    <div v-else class="detailState">
      <template v-if="error">
        <p role="alert">{{ error }}</p>
        <a-button @click="retry++">重试</a-button>
      </template>
      <div v-else role="status"><a-spin /> 正在加载商品…</div>
    </div>
  </div>
</template>

<style scoped>
.productDetail {
  max-width: 1100px;
}

.backLink {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  color: var(--shop-accent);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}

.backLink:hover,
.viewCart:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.detailLayout {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  align-items: start;
  gap: clamp(16px, 3vw, 32px);
}

.detailGallery,
.purchasePanel,
.specsPanel,
.detailState {
  border: 1px solid var(--shop-rule);
  border-radius: 16px;
  background: var(--app-surface);
}

.detailGallery {
  min-width: 0;
  margin: 0;
  padding: 10px;
}

.detailImage {
  --lens-radius: clamp(46px, 10vw, 80px);
  position: relative;
  display: block;
  width: 100%;
  overflow: hidden;
  padding: 0;
  border: 0;
  border-radius: 11px;
  cursor: zoom-in;
}

.detailImage.zoomed {
  cursor: zoom-out;
}

.detailImage.zoomed .detailArtwork {
  transform: scale(1.65);
}

.imageLens {
  position: absolute;
  top: var(--lens-y);
  left: var(--lens-x);
  width: calc(2 * var(--lens-radius));
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: 50%;
  outline: 2px solid #fff;
  box-shadow: 0 4px 22px #14141470;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.lensArtwork {
  position: absolute;
  width: var(--enlarged-width);
  max-width: none;
  top: calc(var(--lens-radius) - 2 * var(--lens-y));
  left: calc(var(--lens-radius) - 2 * var(--lens-x));
}

.zoomIcon {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: grid;
  width: 38px;
  aspect-ratio: 1;
  place-items: center;
  border: 1px solid var(--shop-rule);
  border-radius: 50%;
  background: var(--app-surface);
  color: var(--app-text);
  font-size: 17px;
  pointer-events: none;
}

figcaption {
  margin: 7px 4px 0;
  color: var(--app-text-muted);
  font-size: 12px;
  text-align: end;
}

.purchasePanel,
.specsPanel {
  padding: clamp(16px, 3vw, 32px);
  overflow-wrap: anywhere;
}

.productMeta {
  margin: 0 0 8px;
  color: var(--app-text-muted);
  font-size: 14px;
}

.priceBox {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin-top: 20px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--shop-tint);
  color: var(--shop-accent);
  font-size: 14px;
}

.priceBox strong {
  font-size: clamp(25px, 4vw, 35px);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.035em;
}

.purchaseForm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  margin-top: 22px;
}

.quantityRow,
.purchaseTotals {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  min-width: 0;
  font-size: 14px;
}

.quantityRow span,
.purchaseTotals {
  color: var(--app-text-muted);
}

.quantityRow .inStock {
  color: var(--shop-stock);
}

.purchaseTotals:empty {
  display: none;
}

.purchaseTotals {
  justify-content: space-between;
}

.purchaseTotals strong {
  color: var(--app-text);
}

.detailQuantity {
  display: grid;
  grid-template-columns: 38px minmax(40px, auto) 38px;
  border: 1px solid var(--shop-rule);
  border-radius: 8px;
}

.detailQuantity button,
.detailQuantity input {
  min-width: 0;
  height: 38px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: center;
}

.detailQuantity button {
  display: grid;
  place-items: center;
  cursor: pointer;
}

.detailQuantity button:enabled:hover {
  background: var(--shop-tint);
  color: var(--shop-accent);
}

.detailQuantity button:disabled {
  opacity: 0.4;
  cursor: default;
}

.detailQuantity input {
  width: 48px;
  appearance: textfield;
  font-variant-numeric: tabular-nums;
}

.detailQuantity input::-webkit-inner-spin-button,
.detailQuantity input::-webkit-outer-spin-button {
  appearance: none;
}

.purchaseButton {
  min-width: min(220px, 100%);
  min-height: 44px;
  font-weight: 650;
}

.viewCart {
  color: var(--shop-accent);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}

.purchaseNotice {
  margin: 12px 0 0;
  font-size: 14px;
}

.purchaseNotice[role="status"] {
  color: var(--shop-stock);
}

.purchaseNotice[role="alert"],
.detailState [role="alert"] {
  color: var(--shop-accent);
}

.specsPanel {
  margin-top: clamp(16px, 3vw, 28px);
}

.specsPanel h2 {
  margin: 0 0 12px;
  font-size: 20px;
}

.specsPanel dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
  gap: 0 24px;
  margin: 0;
}

.specsPanel dl div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 8px;
  padding: 11px 0;
  border-top: 1px solid var(--shop-rule);
}

.specsPanel dt,
.specsPanel p {
  color: var(--app-text-muted);
}

.specsPanel dd,
.specsPanel p,
.detailState p {
  margin: 0;
}

.detailState {
  display: grid;
  min-height: 200px;
  place-content: center;
  justify-items: center;
  gap: 10px;
  padding: 20px;
  text-align: center;
}

@media (max-width: 720px) {
  .detailLayout {
    grid-template-columns: minmax(0, 1fr);
  }

  .detailGallery {
    width: min(100%, 460px);
    margin-inline: auto;
  }

  .purchaseButton {
    flex: 1 0 100%;
  }
}
</style>
