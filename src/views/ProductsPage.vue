<script setup lang="ts">
import {
  Button as AButton,
  Input as AInput,
  Select as ASelect,
  Card as ACard,
  Empty as AEmpty,
} from "antdv-next";
import type { Product, Category } from "../../shared/types";
defineProps<{
  keyword: string;
  category: string;
  sort: number;
  categories: Category[];
  filtered: Product[];
  busy: boolean;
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
</script>
<template>
  <a-card class="pageCard">
    <h1>商品列表</h1>
    <div class="choices">
      <a-input
        :value="keyword"
        @update:value="emit('update:keyword', $event)"
        aria-label="搜索商品名称"
        placeholder="搜索商品名称"
      />
      <a-select
        :value="category"
        @update:value="emit('update:category', $event)"
        aria-label="商品分类"
        style="min-width: 140px"
        :options="[
          { value: '', label: '全部分类' },
          ...categories.map((c) => ({
            value: String(c.id),
            label: c.name,
          })),
        ]"
      />
      <a-select
        :value="sort"
        @update:value="emit('update:sort', $event)"
        aria-label="价格排序"
        style="min-width: 150px"
        :options="[
          { value: 0, label: '默认排序' },
          { value: 1, label: '价格从低到高' },
          { value: -1, label: '价格从高到低' },
        ]"
      />
      <a-button :disabled="busy" @click="emit('refresh')">刷新商品</a-button>
    </div>
    <div class="row item" v-for="p in filtered" :key="p.id">
      <div>
        <strong>{{ p.name }} · ¥{{ p.price }}</strong>
        <small
          >{{ categories.find((c) => c.id === p.categoryId)?.name }} · 库存
          {{ p.stock }}</small
        >
      </div>
      <a-button
        :disabled="busy || quantity(p.id) >= p.stock"
        @click="emit('update-cart', p.id, quantity(p.id) + 1)"
        >加入购物车</a-button
      >
    </div>
    <a-empty
      v-if="!busy && !productError && !filtered.length"
      description="暂无符合条件的商品"
    />
  </a-card>
</template>
