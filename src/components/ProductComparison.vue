<script setup lang="ts">
import { computed } from "vue";
import type { ProductDetail } from "../../shared/types";
import { formatPrice } from "../formatPrice";

const props = defineProps<{ products: ProductDetail[] }>();
const emit = defineEmits<{ navigate: [] }>();
const specs = computed(() => [
  ...new Set(props.products.flatMap((p) => Object.keys(p.specs))),
]);
</script>

<template>
  <div class="comparison" role="region" tabindex="0" aria-label="商品参数对比">
    <table>
      <thead>
        <tr>
          <th scope="col">项目</th>
          <th v-for="p in products" :key="p.id" scope="col">
            <RouterLink :to="`/products/${p.id}`" @click="emit('navigate')">{{
              p.name
            }}</RouterLink>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">价格</th>
          <td v-for="p in products" :key="p.id">{{ formatPrice(p.price) }}</td>
        </tr>
        <tr v-if="products.some((p) => p.brand)">
          <th scope="row">品牌</th>
          <td v-for="p in products" :key="p.id">{{ p.brand || "未提供" }}</td>
        </tr>
        <tr>
          <th scope="row">库存</th>
          <td v-for="p in products" :key="p.id">{{ p.stock }} 件</td>
        </tr>
        <tr v-for="label in specs" :key="label">
          <th scope="row">{{ label }}</th>
          <td v-for="p in products" :key="p.id">
            {{
              Object.hasOwn(p.specs, label) && p.specs[label]
                ? p.specs[label]
                : "未提供"
            }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.comparison {
  max-width: 100%;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  scrollbar-color: var(--app-text-muted) transparent;
}
table {
  width: 100%;
  border-spacing: 0;
  text-align: left;
}
th,
td {
  min-width: 152px;
  max-width: 240px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--app-border);
  vertical-align: top;
  overflow-wrap: anywhere;
}
tr > :first-child {
  position: sticky;
  z-index: 1;
  inset-inline-start: 0;
  width: 108px;
  min-width: 84px;
  max-width: 120px;
  border-inline-end: 1px solid var(--app-border);
  background: var(--app-sidebar);
}
thead th {
  position: sticky;
  z-index: 2;
  top: 0;
  background: var(--app-bubble);
}
thead tr > :first-child {
  z-index: 3;
  background: var(--app-bubble);
}
tbody tr:last-child :is(td, th) {
  border-bottom: 0;
}
a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}
@media (max-width: 550px) {
  th,
  td {
    min-width: 132px;
    padding: 9px 10px;
  }
  tr > :first-child {
    width: 76px;
    min-width: 76px;
    max-width: 92px;
  }
}
</style>
