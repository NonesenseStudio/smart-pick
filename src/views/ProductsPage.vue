<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  Button as AButton,
  Empty as AEmpty,
  Input as AInput,
  Select as ASelect,
  Spin as ASpin,
} from "antdv-next";
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  ControlOutlined,
  CustomerServiceOutlined,
  DesktopOutlined,
  FieldTimeOutlined,
  LaptopOutlined,
  MobileOutlined,
  ReloadOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
  TabletOutlined,
} from "@antdv-next/icons";
import type { Category, Product } from "../../shared/types";
import ProductArtwork from "../components/ProductArtwork.vue";
import ProductCompareModal from "../components/ProductCompareModal.vue";
import { formatPrice } from "../formatPrice";

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  keyword: string;
  category: string;
  sort: number;
  categories: Category[];
  filtered: Product[];
  busy: boolean;
  productsLoading: boolean;
  productError: string;
  quantity: (id: number) => number;
}>();
const emit = defineEmits<{
  "update:keyword": [value: string];
  "update:category": [value: string];
  "update:sort": [value: number];
  refresh: [];
  "update-cart": [id: number, quantity: number];
}>();

const compare = ref<number[]>([]);
const compareOpen = ref(false);
const route = useRoute();
watch(
  () => route.query.compare,
  (value) => {
    if (typeof value !== "string") return;
    const ids = value.split(",").map(Number);
    if (
      ids.length >= 2 &&
      ids.length <= 4 &&
      new Set(ids).size === ids.length &&
      ids.every((id) => Number.isSafeInteger(id) && id > 0)
    ) {
      compare.value = ids;
      compareOpen.value = true;
    }
  },
  { immediate: true },
);
const categoryIcons = [
  MobileOutlined,
  LaptopOutlined,
  TabletOutlined,
  CustomerServiceOutlined,
  FieldTimeOutlined,
  DesktopOutlined,
  ControlOutlined,
];
const categoryOptions = computed(() => [
  { value: "", label: "全部商品", icon: AppstoreOutlined },
  ...props.categories.map(({ id, name }) => ({
    value: String(id),
    label: name,
    icon: categoryIcons[id - 1] ?? AppstoreOutlined,
  })),
]);
const categoryNames = computed(
  () => new Map(props.categories.map(({ id, name }) => [id, name])),
);
const sortOptions = [
  { value: 0, label: "默认排序" },
  { value: 1, label: "价格从低到高" },
  { value: -1, label: "价格从高到低" },
];

function clearFilters() {
  emit("update:keyword", "");
  emit("update:category", "");
}
</script>

<template>
  <div class="shopPage catalog">
    <div class="catalogHeading">
      <h1>选购商品</h1>
      <div class="catalogSearch">
        <a-input
          :value="keyword"
          aria-label="搜索商品名称"
          placeholder="搜索商品名称"
          size="large"
          allow-clear
          @update:value="emit('update:keyword', $event)"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button
          class="refreshButton"
          size="large"
          aria-label="刷新商品"
          title="刷新商品"
          :disabled="busy"
          @click="emit('refresh')"
        >
          <template #icon><ReloadOutlined /></template>
        </a-button>
      </div>
    </div>

    <div class="catalogLayout">
      <aside class="categoryPanel" aria-label="商品分类">
        <h2>商品分类</h2>
        <div class="categories">
          <button
            v-for="option in categoryOptions"
            :key="option.value"
            type="button"
            :aria-pressed="category === option.value"
            @click="emit('update:category', option.value)"
          >
            <component :is="option.icon" aria-hidden="true" />
            {{ option.label }}
          </button>
        </div>
      </aside>

      <div
        class="catalogResults"
        aria-label="商品列表"
        :aria-busy="productsLoading"
      >
        <div class="resultsToolbar">
          <div class="resultCaption" aria-live="polite">
            <strong v-if="!productsLoading && !productError"
              >{{ filtered.length }} 件商品</strong
            >
            <span v-if="!productsLoading && !productError && filtered.length"
              >配图为分类示意</span
            >
          </div>
          <a-select
            class="sortSelect"
            :value="sort"
            :options="sortOptions"
            aria-label="商品排序"
            @update:value="emit('update:sort', $event)"
          />
        </div>

        <div v-if="productsLoading" class="catalogState" role="status">
          <a-spin />
          正在加载商品…
        </div>
        <ul v-else-if="filtered.length" class="productGrid">
          <li v-for="p in filtered" :key="p.id" class="productCard">
            <RouterLink class="productLink" :to="`/products/${p.id}`">
              <ProductArtwork :category-id="p.categoryId" />
              <div class="productName">
                <span
                  v-if="categoryNames.has(p.categoryId)"
                  class="productCategory"
                  >{{ categoryNames.get(p.categoryId) }}</span
                >
                <h2>{{ p.name }}</h2>
              </div>
            </RouterLink>
            <div class="productBody">
              <div class="productPrice">
                <strong>{{ formatPrice(p.price) }}</strong>
                <span :class="{ available: p.stock > 0 }">
                  {{ p.stock > 0 ? `库存 ${p.stock} 件` : "暂时缺货" }}
                </span>
              </div>
              <a-button
                class="addButton"
                :disabled="busy || quantity(p.id) >= p.stock"
                :aria-label="`${p.name}，${p.stock > 0 && quantity(p.id) >= p.stock ? '已达库存上限' : '加入购物车'}`"
                @click="emit('update-cart', p.id, quantity(p.id) + 1)"
              >
                <template #icon><ShoppingCartOutlined /></template>
                {{
                  p.stock > 0 && quantity(p.id) >= p.stock
                    ? "已达库存上限"
                    : "加入购物车"
                }}
              </a-button>
              <div class="productOptions">
                <label class="compareOption">
                  <input
                    v-model="compare"
                    type="checkbox"
                    :value="p.id"
                    :disabled="compare.length >= 4 && !compare.includes(p.id)"
                    :aria-label="`对比 ${p.name}`"
                  />
                  对比
                </label>
                <span v-if="quantity(p.id)" class="cartQuantity">
                  已加购 {{ quantity(p.id) }} 件
                </span>
              </div>
            </div>
          </li>
        </ul>
        <div v-else-if="!productError" class="catalogState">
          <a-empty description="暂无符合条件的商品">
            <a-button v-if="keyword || category" @click="clearFilters">
              清除筛选
            </a-button>
          </a-empty>
        </div>
      </div>
    </div>

    <div v-if="compare.length" class="compareBar">
      <span v-if="compare.length === 1" role="status"
        >再选一件商品即可对比</span
      >
      <span v-else role="status">已选 {{ compare.length }} 件商品</span>
      <a-button type="text" @click="compare = []">清空选择</a-button>
      <a-button
        v-if="compare.length >= 2"
        type="primary"
        aria-haspopup="dialog"
        @click="compareOpen = true"
      >
        查看对比 <ArrowRightOutlined aria-hidden="true" />
      </a-button>
    </div>
    <ProductCompareModal
      :open="compareOpen"
      :ids="compare"
      @close="compareOpen = false"
    />
  </div>
</template>

<style scoped>
.catalogHeading,
.resultsToolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.catalogHeading {
  margin-bottom: 28px;
}

.catalogSearch {
  display: flex;
  gap: 8px;
  width: min(100%, 380px);
}

.catalogSearch :deep(.ant-input-prefix) {
  margin-inline-end: 10px;
  color: var(--app-text-muted);
}

.refreshButton {
  flex: none;
}

.catalogLayout {
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr);
  gap: clamp(18px, 3vw, 36px);
  align-items: start;
}

.categoryPanel {
  padding: 18px 12px 12px;
  border: 1px solid var(--shop-rule);
  border-radius: 16px;
  background: var(--app-surface);
}

.categoryPanel h2 {
  margin: 0 10px 10px;
  font-size: 14px;
  font-weight: 700;
}

.categories {
  display: grid;
  gap: 3px;
}

.categories button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--app-text-muted);
  font: inherit;
  font-size: 14px;
  text-align: start;
  cursor: pointer;
}

.categories button:hover {
  background: var(--app-sidebar);
  color: var(--app-text);
}

.categories button[aria-pressed="true"] {
  background: var(--shop-tint);
  color: var(--shop-accent);
  font-weight: 700;
}

.resultsToolbar {
  min-height: 40px;
  margin-bottom: 14px;
}

.resultCaption {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 12px;
}

.resultCaption span {
  color: var(--app-text-muted);
  font-size: 12px;
}

.sortSelect {
  flex: 0 0 142px;
}

.productGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(200px, 100%), 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.productCard {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 9px;
  border: 1px solid var(--shop-rule);
  border-radius: 16px;
  background: var(--app-surface);
  transition:
    border-color 150ms,
    box-shadow 150ms;
}

.productCard:has(.productLink:hover, .productLink:focus-visible) {
  border-color: var(--shop-accent);
  box-shadow: 0 8px 20px #39221712;
}

.productLink {
  display: block;
  border-radius: 10px;
  text-decoration: none;
}

.productLink :deep(.productArtwork) {
  border-radius: inherit;
}

.productName,
.productBody {
  padding-inline: 7px;
}

.productName {
  padding-top: 13px;
}

.productCategory {
  color: var(--app-text-muted);
  font-size: 12px;
}

.productName h2 {
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.productLink:hover h2 {
  color: var(--shop-accent);
}

.productBody {
  margin-top: auto;
  padding-block: 10px 4px;
}

.productPrice,
.productOptions {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
}

.productPrice {
  margin-bottom: 11px;
  font-variant-numeric: tabular-nums;
}

.productPrice strong {
  font-size: clamp(17px, 2vw, 22px);
  font-weight: 750;
  letter-spacing: -0.035em;
}

.productPrice span,
.productOptions {
  color: var(--app-text-muted);
  font-size: 12px;
}

.productPrice .available {
  color: var(--shop-stock);
}

.addButton {
  width: 100%;
  height: 36px;
}

.addButton:not(:disabled) {
  border-color: transparent;
  background: var(--shop-tint);
  color: var(--shop-accent);
}

.addButton:not(:disabled):hover {
  border-color: var(--shop-accent);
  background: var(--shop-tint);
  color: var(--shop-accent);
}

.productOptions {
  min-height: 26px;
  margin-top: 8px;
}

.compareOption {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  cursor: pointer;
}

.compareOption input {
  margin: 0;
  accent-color: var(--shop-accent);
}

.cartQuantity {
  color: var(--shop-accent);
}

.catalogState {
  display: flex;
  min-height: 260px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--shop-rule);
  border-radius: 16px;
  background: var(--app-surface);
  color: var(--app-text-muted);
}

.compareBar {
  position: sticky;
  z-index: 1;
  bottom: 12px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  width: fit-content;
  max-width: 100%;
  margin: 20px auto 0;
  padding: 8px 8px 8px 14px;
  border: 1px solid var(--shop-rule);
  border-radius: 12px;
  background: var(--app-surface);
  box-shadow: 0 6px 24px #39221726;
}

.compareBar > span {
  font-size: 13px;
  font-weight: 650;
}

@media (min-width: 901px) and (min-height: 580px) {
  .categoryPanel {
    position: sticky;
    top: 16px;
  }
}

@media (max-width: 900px) {
  .catalogLayout {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .categoryPanel {
    padding: 0;
    border: 0;
    background: transparent;
  }

  .categoryPanel h2 {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .categories {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .categories button {
    gap: 5px;
    padding: 7px 9px;
    border: 1px solid var(--shop-rule);
    border-radius: 20px;
    background: var(--app-surface);
    font-size: 12px;
  }
}

@media (max-width: 550px) {
  .catalogHeading {
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
    margin-bottom: 14px;
  }

  .catalogSearch {
    width: 100%;
  }

  .resultsToolbar {
    margin-bottom: 8px;
  }

  .productGrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 9px;
  }

  .productCard {
    padding: 6px;
    border-radius: 12px;
  }

  .productName,
  .productBody {
    padding-inline: 4px;
  }

  .productName h2 {
    font-size: 14px;
  }

  .addButton {
    font-size: 12px;
  }
}
</style>
