<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Button as AButton, Modal as AModal, Spin as ASpin } from "antdv-next";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  DownOutlined,
  InfoCircleOutlined,
  MinusOutlined,
  PlusOutlined,
  ShoppingCartOutlined,
} from "@antdv-next/icons";
import type { CartItem, Order } from "../../shared/types";
import { request } from "../api/request";
import ProductArtwork from "../components/ProductArtwork.vue";
import { formatPrice } from "../formatPrice";
import { useShopStore } from "../stores/shop";

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  cart: CartItem[];
  total: number;
  busy: boolean;
  cartError: string;
}>();
const emit = defineEmits<{ "update-cart": [id: number, quantity: number] }>();
const shop = useShopStore();
const orders = ref<Order[]>([]);
const order = ref<{ id: string; items: CartItem[]; total: number }>();
const resetting = ref(false);
const working = ref(false);
const error = ref("");
const confirmed = ref("");
const count = computed(() =>
  props.cart.reduce((sum, item) => sum + item.quantity, 0),
);

onMounted(async () => {
  try {
    await shop.ensureCart();
    orders.value = await request<Order[]>("/api/orders");
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "无法读取模拟订单";
  }
});

function openOrder() {
  error.value = "";
  order.value = {
    id: crypto.randomUUID(),
    items: props.cart.map((p) => ({ ...p })),
    total: props.total,
  };
}

async function submitOrder() {
  if (!order.value || working.value) return;
  working.value = true;
  error.value = "";
  try {
    const placed = await request<Order>("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: order.value.id,
        items: order.value.items.map((p) => ({
          productId: p.id,
          quantity: p.quantity,
          price: p.price,
        })),
      }),
    });
    orders.value = [
      placed,
      ...orders.value.filter((item) => item.id !== placed.id),
    ];
    order.value = undefined;
    confirmed.value = "已创建模拟订单";
    await shop.refreshCart();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "无法创建模拟订单";
  } finally {
    working.value = false;
  }
}

async function reset() {
  if (working.value) return;
  working.value = true;
  error.value = "";
  try {
    await request("/api/demo/reset", { method: "POST" });
    orders.value = [];
    resetting.value = false;
    confirmed.value = "已清空演示数据";
    await shop.refreshCart();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "无法重置演示数据";
  } finally {
    working.value = false;
  }
}
</script>
<template>
  <div class="shopPage cartPage">
    <div class="cartHeading">
      <div class="cartTitle">
        <h1>购物车</h1>
        <span v-if="count">{{ count }} 件商品</span>
      </div>
      <RouterLink v-if="cart.length" class="continueLink" to="/products">
        <ArrowLeftOutlined /> 继续选购
      </RouterLink>
    </div>

    <p v-if="confirmed" class="cartNotice" role="status">{{ confirmed }}</p>
    <p v-if="error && !order && !resetting" class="cartNotice" role="alert">
      {{ error }}
    </p>

    <div v-if="cart.length" class="cartLayout">
      <div class="cartPanel">
        <div class="cartColumns" aria-hidden="true">
          <span>商品</span><span>数量</span><span>小计</span>
        </div>
        <ul class="cartList" aria-label="购物车商品">
          <li v-for="p in cart" :key="p.id" class="cartItem">
            <ProductArtwork :category-id="p.categoryId" />
            <div class="cartItemInfo">
              <RouterLink class="cartProductName" :to="`/products/${p.id}`">{{
                p.name
              }}</RouterLink>
              <span class="unitPrice">单价 {{ formatPrice(p.price) }}</span>
              <span v-if="p.quantity > p.stock" class="stockWarning"
                >库存仅剩 {{ p.stock }} 件</span
              >
            </div>
            <div class="cartItemActions">
              <div
                class="quantityControl"
                role="group"
                :aria-label="`${p.name}的数量`"
              >
                <button
                  type="button"
                  :aria-label="`减少 ${p.name} 的数量`"
                  :disabled="busy || working || p.quantity <= 1"
                  @click="emit('update-cart', p.id, p.quantity - 1)"
                >
                  <MinusOutlined />
                </button>
                <output>{{ p.quantity }}</output>
                <button
                  type="button"
                  :aria-label="`增加 ${p.name} 的数量`"
                  :disabled="busy || working || p.quantity >= p.stock"
                  @click="emit('update-cart', p.id, p.quantity + 1)"
                >
                  <PlusOutlined />
                </button>
              </div>
              <button
                type="button"
                class="removeButton"
                :aria-label="`移除 ${p.name}`"
                :disabled="busy || working"
                @click="emit('update-cart', p.id, 0)"
              >
                移除
              </button>
            </div>
            <strong class="lineTotal">
              <span>小计</span>
              {{ formatPrice((Math.round(p.price * 100) * p.quantity) / 100) }}
            </strong>
          </li>
        </ul>
      </div>

      <aside class="cartSummary" aria-labelledby="cart-summary-title">
        <h2 id="cart-summary-title">订单金额</h2>
        <dl>
          <div>
            <dt>商品数量</dt>
            <dd>{{ count }} 件</dd>
          </div>
          <div class="grandTotal">
            <dt>合计</dt>
            <dd>{{ formatPrice(total) }}</dd>
          </div>
        </dl>
        <a-button
          class="checkoutButton"
          size="large"
          type="primary"
          block
          :disabled="
            busy || working || cart.some((item) => item.quantity > item.stock)
          "
          @click="openOrder"
        >
          模拟下单 <ArrowRightOutlined aria-hidden="true" />
        </a-button>
        <p class="simulationNote">
          <InfoCircleOutlined aria-hidden="true" /> 模拟订单不会扣款或发货
        </p>
      </aside>
    </div>
    <div v-else-if="busy" class="cartEmpty" role="status">
      <a-spin />
      正在读取购物车…
    </div>
    <div v-else-if="!cartError" class="cartEmpty">
      <span class="emptyIcon"><ShoppingCartOutlined aria-hidden="true" /></span>
      <h2>购物车还是空的</h2>
      <RouterLink class="chooseLink" to="/products">
        挑选商品 <ArrowRightOutlined aria-hidden="true" />
      </RouterLink>
    </div>

    <div
      v-if="orders.length"
      class="cartOrders"
      aria-labelledby="order-history-title"
    >
      <h2 id="order-history-title">模拟订单</h2>
      <details v-for="item in orders" :key="item.id">
        <summary>
          <span>{{ item.createdAt }} UTC</span>
          <strong>{{ formatPrice(item.total) }}</strong>
          <DownOutlined class="expandIcon" aria-hidden="true" />
        </summary>
        <ul>
          <li v-for="p in item.items" :key="p.productId">
            {{ p.name }} × {{ p.quantity }}
          </li>
        </ul>
      </details>
    </div>

    <div class="cartFooter">
      <a-button
        type="text"
        :disabled="busy || working"
        @click="resetting = true"
        >重置演示数据</a-button
      >
    </div>

    <a-modal
      :open="!!order"
      title="确认模拟订单"
      ok-text="确认下单"
      cancel-text="取消"
      :confirm-loading="working"
      @ok="submitOrder"
      @cancel="!working && (order = undefined)"
    >
      <ul class="modalItems">
        <li v-for="p in order?.items" :key="p.id">
          <span>{{ p.name }}</span>
          <span>× {{ p.quantity }}</span>
        </li>
      </ul>
      <p v-if="order">
        <strong>合计 {{ formatPrice(order.total) }}</strong>
      </p>
      <p>模拟订单不会扣款或发货。</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </a-modal>
    <a-modal
      :open="resetting"
      title="重置演示数据？"
      ok-text="确认清空"
      cancel-text="取消"
      :confirm-loading="working"
      @ok="reset"
      @cancel="!working && (resetting = false)"
    >
      <p>清空当前访客的购物车、模拟订单和选购偏好。</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </a-modal>
  </div>
</template>

<style scoped>
.cartHeading,
.cartTitle {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.cartHeading {
  margin-bottom: 28px;
}

.cartTitle span,
.unitPrice {
  color: var(--app-text-muted);
  font-size: 14px;
}

.continueLink {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--shop-accent);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}

.continueLink:hover,
.cartProductName:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.cartLayout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(252px, 31%);
  align-items: start;
  gap: clamp(16px, 3vw, 32px);
}

.cartPanel,
.cartSummary,
.cartOrders,
.cartEmpty {
  border: 1px solid var(--shop-rule);
  border-radius: 16px;
  background: var(--app-surface);
}

.cartPanel {
  padding-inline: clamp(14px, 2vw, 24px);
}

.cartColumns,
.cartItem {
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) 100px minmax(90px, 16%);
  align-items: start;
  gap: 14px;
}

.cartColumns {
  padding-block: 14px;
  border-bottom: 1px solid var(--shop-rule);
  color: var(--app-text-muted);
  font-size: 13px;
}

.cartColumns span:first-child {
  grid-column: span 2;
}

.cartColumns span:nth-child(2) {
  text-align: center;
}

.cartColumns span:last-child,
.lineTotal {
  text-align: end;
}

.cartList {
  margin: 0;
  padding: 0;
  list-style: none;
}

.cartItem {
  padding-block: 18px;
}

.cartItem + .cartItem {
  border-top: 1px solid var(--shop-rule);
}

.cartItem :deep(.productArtwork) {
  width: 100%;
  border-radius: 8px;
}

.cartProductName {
  font-size: 16px;
  font-weight: 700;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.lineTotal span {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.unitPrice,
.stockWarning {
  display: block;
  margin-top: 5px;
}

.stockWarning {
  color: var(--shop-accent);
  font-size: 12px;
}

.cartItemActions {
  display: grid;
  justify-items: center;
  gap: 4px;
}

.quantityControl {
  display: grid;
  grid-template-columns: 30px minmax(25px, 1fr) 30px;
  align-items: center;
  width: 100%;
  border: 1px solid var(--shop-rule);
  border-radius: 8px;
  text-align: center;
}

.quantityControl button,
.removeButton {
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.quantityControl button {
  display: grid;
  height: 32px;
  place-items: center;
  font-size: 12px;
}

.quantityControl button:disabled,
.removeButton:disabled {
  opacity: 0.45;
  cursor: default;
}

.quantityControl button:hover:enabled {
  background: var(--shop-tint);
  color: var(--shop-accent);
}

.quantityControl output,
.lineTotal,
.grandTotal dd {
  font-variant-numeric: tabular-nums;
}

.removeButton {
  min-height: 28px;
  padding-inline: 8px;
  color: var(--app-text-muted);
  font-size: 12px;
}

.removeButton:hover:enabled {
  color: var(--shop-accent);
  text-decoration: underline;
}

.lineTotal {
  margin-top: 5px;
  font-size: 16px;
  overflow-wrap: anywhere;
}

.cartSummary,
.cartOrders {
  padding: clamp(16px, 2.5vw, 26px);
}

.cartSummary h2,
.cartOrders h2,
.cartEmpty h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 730;
  letter-spacing: -0.02em;
}

.cartSummary dl {
  margin: 16px 0;
}

.cartSummary dl > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.cartSummary dd {
  margin: 0;
  overflow-wrap: anywhere;
  text-align: right;
}

.cartSummary dt {
  flex: none;
}

.cartSummary dl > div:first-child {
  color: var(--app-text-muted);
  font-size: 14px;
}

.grandTotal {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--shop-rule);
  font-weight: 700;
}

.grandTotal dd {
  color: var(--shop-accent);
  font-size: clamp(23px, 3vw, 30px);
  letter-spacing: -0.04em;
}

.cartSummary .checkoutButton,
.cartEmpty .chooseLink {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 9px;
  font-weight: 650;
}

.simulationNote {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  margin: 12px 0 0;
  color: var(--app-text-muted);
  font-size: 12px;
}

.cartEmpty {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 14px;
  min-height: 280px;
  padding: 20px;
}

.emptyIcon {
  display: grid;
  width: 64px;
  aspect-ratio: 1;
  place-items: center;
  border-radius: 18px;
  background: var(--shop-tint);
  color: var(--shop-accent);
  font-size: 28px;
}

.cartEmpty .chooseLink {
  padding: 8px 15px;
  background: var(--shop-tint);
  color: var(--shop-accent);
  text-decoration: none;
}

.cartNotice {
  margin: 0 0 12px;
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--shop-tint);
  color: var(--shop-accent);
  font-size: 14px;
}

.cartNotice[role="status"] {
  background: var(--app-surface);
  color: var(--shop-stock);
}

.cartOrders {
  margin-top: 24px;
}

.cartOrders h2 {
  margin-bottom: 12px;
}

.cartOrders details {
  border-top: 1px solid var(--shop-rule);
}

.cartOrders summary {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding-block: 12px;
  font-size: 14px;
  cursor: pointer;
  list-style: none;
}

.cartOrders summary::-webkit-details-marker {
  display: none;
}

.cartOrders summary strong {
  margin-left: auto;
  text-align: right;
}

.cartOrders details[open] .expandIcon {
  transform: rotate(180deg);
}

.cartOrders ul {
  margin: 0 0 12px;
}

.cartFooter {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.cartFooter :deep(button:not(:disabled)) {
  color: var(--app-text-muted);
}

.modalItems {
  max-height: min(42dvh, 320px);
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}

.modalItems li {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  padding: 8px 0;
  border-bottom: 1px solid var(--app-border);
}

.modalItems li span:last-child {
  flex: none;
}

@media (min-width: 901px) and (min-height: 580px) {
  .cartSummary {
    position: sticky;
    top: 16px;
  }
}

@media (max-width: 900px) {
  .cartLayout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 550px) {
  .cartHeading {
    margin-bottom: 16px;
  }

  .cartTitle {
    gap: 6px 9px;
  }

  .continueLink,
  .cartTitle span,
  .unitPrice {
    font-size: 12px;
  }

  .cartColumns {
    display: none;
  }

  .cartItem {
    grid-template-columns: 64px minmax(0, 1fr) minmax(0, auto);
    gap: 8px 10px;
    padding-block: 14px;
  }

  .cartItem :deep(.productArtwork) {
    grid-row: span 2;
  }

  .cartItemInfo {
    grid-column: span 2;
  }

  .cartProductName,
  .lineTotal {
    font-size: 14px;
  }

  .cartItemActions {
    grid-column: 2;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 4px;
  }

  .quantityControl {
    width: auto;
  }

  .lineTotal {
    max-width: 32vw;
  }

  .lineTotal span {
    position: static;
    display: block;
    width: auto;
    height: auto;
    clip-path: none;
    color: var(--app-text-muted);
    font-size: 11px;
    font-weight: 400;
  }

  .cartOrders summary {
    gap: 6px;
    font-size: 12px;
  }
}

@media (max-width: 767px) and (min-height: 600px) {
  .cartSummary {
    position: sticky;
    z-index: 2;
    bottom: 8px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px 14px;
    padding: 10px 14px;
    box-shadow: 0 4px 18px #3922171a;
  }

  .cartSummary h2 {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .cartSummary dl {
    margin: 0;
  }

  .cartSummary dl > div:first-child {
    display: none;
  }

  .cartSummary dl > .grandTotal {
    display: block;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .grandTotal dt {
    color: var(--app-text-muted);
    font-size: 12px;
  }

  .grandTotal dd {
    font-size: 21px;
    text-align: start;
  }

  .simulationNote {
    grid-column: 1 / -1;
    justify-content: start;
    margin: 0;
  }
}
</style>
