<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import { useThemeStore } from "./stores/theme";
import { useShopStore } from "./stores/shop";
import {
  Button as AButton,
  ConfigProvider,
  theme,
  Layout as ALayout,
  LayoutContent as ALayoutContent,
  Alert as AAlert,
} from "antdv-next";
import zhCN from "antdv-next/locale/zh_CN";
import enUS from "antdv-next/locale/en_US";
import { useI18n } from "vue-i18n";
import PageHeader from "./components/PageHeader.vue";
import MobileTabBar from "./components/MobileTabBar.vue";

const { locale } = useI18n();
const route = useRoute();
const router = useRouter();
const tab = computed(() =>
  ["products", "product-detail"].includes(String(route.name))
    ? "商品"
    : route.name === "cart"
      ? "购物车"
      : "选购助手",
);
const agreementPage = computed(
  () => route.name === "terms" || route.name === "privacy",
);
const standalonePage = computed(() =>
  ["api-test", "assistant-activity"].includes(String(route.name)),
);
const shoppingPage = computed(() => tab.value !== "选购助手");
const shopContent = ref<HTMLElement>();
watch(
  () => route.path,
  () => {
    if (shoppingPage.value && shopContent.value)
      shopContent.value.scrollTop = 0;
  },
  { flush: "post" },
);
function navigate(name: string) {
  void router.push(
    name === "商品" ? "/products" : name === "购物车" ? "/cart" : "/",
  );
}
const { colorTheme, resolvedTheme } = storeToRefs(useThemeStore());
const shop = useShopStore();
const {
  health,
  categories,
  cart,
  keyword,
  category,
  sort,
  states,
  count,
  total,
  filtered,
} = storeToRefs(shop);
const { refresh, update, quantity } = shop;
onMounted(() => void refresh());
</script>

<template>
  <config-provider
    :locale="locale === 'en' ? enUS : zhCN"
    :theme="{
      algorithm:
        resolvedTheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { colorPrimary: '#d63d29', borderRadius: 10 },
    }"
  >
    <a-layout v-if="standalonePage">
      <a-layout-content class="pageContent"> <router-view /></a-layout-content>
    </a-layout>
    <a-layout v-else-if="agreementPage">
      <a-layout-content class="pageContent"><router-view /></a-layout-content>
    </a-layout>
    <a-layout v-else :class="{ shopLayout: shoppingPage }">
      <PageHeader
        v-if="tab !== '选购助手'"
        :tab="tab"
        :count="count"
        @change="navigate"
      />
      <main
        ref="shopContent"
        :class="['pageContent', shoppingPage ? 'shopContent' : 'chatPage']"
        :tabindex="shoppingPage ? 0 : undefined"
      >
        <a-alert
          v-if="
            (tab === '商品'
              ? states.products.error ||
                states.categories.error ||
                states.cart.error
              : states.cart.error) && tab !== '选购助手'
          "
          class="shopAlert"
          type="error"
          :message="
            tab === '商品'
              ? states.products.error ||
                states.categories.error ||
                states.cart.error
              : states.cart.error
          "
          show-icon
        >
          <template #action>
            <a-button @click="refresh()">
              {{ $t("reload") }}
            </a-button>
          </template>
        </a-alert>
        <router-view v-slot="{ Component }">
          <keep-alive include="ChatPage">
            <component
              :is="Component"
              :ai="health?.ai"
              :color-theme="colorTheme"
              @update:color-theme="colorTheme = $event"
              :keyword="keyword"
              @update:keyword="keyword = $event"
              :category="category"
              @update:category="category = $event"
              :sort="sort"
              @update:sort="sort = $event"
              :categories="categories"
              :filtered="filtered"
              :products-loading="states.products.busy"
              :product-error="states.products.error"
              :cart-error="states.cart.error"
              :busy="
                tab === '商品'
                  ? states.products.busy || states.cart.busy
                  : states.cart.busy
              "
              :quantity="quantity"
              :cart="cart"
              :total="total"
              @refresh="refresh()"
              @update-cart="update"
            >
              <PageHeader :tab="tab" :count="count" @change="navigate" />
            </component>
          </keep-alive>
        </router-view>
      </main>
      <MobileTabBar :tab="tab" :count="count" @change="navigate" />
    </a-layout>
  </config-provider>
</template>
