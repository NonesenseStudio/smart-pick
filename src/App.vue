<script setup lang="ts">
import { computed, onMounted } from "vue";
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
import AgentChatModal from "./components/AgentChatModal.vue";

const { locale } = useI18n();
const route = useRoute();
const router = useRouter();
const tab = computed(() =>
  route.name === "products"
    ? "商品"
    : route.name === "cart"
      ? "购物车"
      : "选购助手",
);
const agreementPage = computed(
  () => route.name === "terms" || route.name === "privacy",
);
const apiTestPage = computed(() => route.name === "api-test");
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
    <AgentChatModal />
    <a-layout v-if="apiTestPage">
      <a-layout-content class="pageContent"> <router-view /></a-layout-content>
    </a-layout>
    <a-layout v-else-if="agreementPage">
      <a-layout-content class="pageContent"><router-view /></a-layout-content>
    </a-layout>
    <a-layout v-else>
      <PageHeader
        v-if="tab !== '选购助手'"
        :tab="tab"
        :count="count"
        @change="navigate"
      />
      <a-layout-content
        :class="['pageContent', { chatPage: tab === '选购助手' }]"
      >
        <a-alert
          v-if="
            (tab === '商品'
              ? states.products.error ||
                states.categories.error ||
                states.cart.error
              : states.cart.error) && tab !== '选购助手'
          "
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
            </a-button></template
          >
        </a-alert>
        <router-view v-slot="{ Component }">
          <keep-alive include="Chat">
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
      </a-layout-content>
      <MobileTabBar :tab="tab" :count="count" @change="navigate" />
    </a-layout>
  </config-provider>
</template>
