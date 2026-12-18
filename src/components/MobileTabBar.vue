<script setup lang="ts">
import { Badge as ABadge } from "antdv-next";
import {
  MessageOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
} from "@antdv-next/icons";

defineProps<{ tab: string; count: number }>();
const emit = defineEmits<{ change: [name: string] }>();
const items = [
  { name: "选购助手", icon: MessageOutlined },
  { name: "商品", icon: ShopOutlined },
  { name: "购物车", icon: ShoppingCartOutlined },
];
</script>

<template>
  <div class="mobileTabBar" role="navigation" aria-label="页面导航">
    <button
      v-for="item in items"
      :key="item.name"
      type="button"
      class="tabItem"
      :class="{ active: tab === item.name }"
      :aria-current="tab === item.name ? 'page' : undefined"
      :aria-label="
        item.name === '购物车' && count ? `购物车，${count} 件商品` : item.name
      "
      @click="emit('change', item.name)"
    >
      <a-badge v-if="item.name === '购物车'" :count="count" size="small"
        ><component :is="item.icon" class="tabIcon"
      /></a-badge>
      <component :is="item.icon" v-else class="tabIcon" />
      <span>{{
        $t(
          item.name === "购物车"
            ? "cart"
            : item.name === "商品"
              ? "products"
              : "assistant",
        )
      }}</span>
    </button>
  </div>
</template>

<style scoped>
.mobileTabBar {
  display: none;
}
@media (max-width: 767px) {
  .mobileTabBar {
    position: fixed;
    z-index: 10;
    inset: auto 0 0;
    display: flex;
    height: calc(60px + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--app-surface);
    border-top: 1px solid var(--app-border);
  }
  .tabItem {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--app-text-muted);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 4px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  .tabItem.active {
    color: var(--theme-color);
  }
  .tabItem:focus-visible {
    outline: 2px solid var(--theme-color);
    outline-offset: -3px;
  }
  .tabIcon {
    font-size: 20px;
    line-height: 1;
    color: inherit;
  }
}
</style>
