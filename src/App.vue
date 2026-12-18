<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { Button as AButton, Input as AInput, Select as ASelect, Card as ACard, ConfigProvider, Layout as ALayout, LayoutHeader as ALayoutHeader, LayoutContent as ALayoutContent, Alert as AAlert, Empty as AEmpty } from "antdv-next";
import zhCN from "antdv-next/locale/zh_CN";
import Chat from "./components/Chat.vue";
import { getHealth } from "./api/health";
import { getProducts } from "./api/product";
import { getCategories } from "./api/category";
import { request } from "./api/request";
import type { CartItem, Category, Product, HealthData } from "../shared/types";

const tab = ref("选购助手");
const health = ref<HealthData>();
const products = ref<Product[]>([]);
const categories = ref<Category[]>([]);
const cart = ref<CartItem[]>([]);
const keyword = ref("");
const category = ref("");
const sort = ref(0);
const error = ref("");
const busy = ref(false);
const count = computed(() => cart.value.reduce((n, p) => n + p.quantity, 0));
const total = computed(() => cart.value.reduce((n, p) => n + p.quantity * p.price, 0));
const filtered = computed(() => products.value.filter(p =>
  (!category.value || p.categoryId === Number(category.value)) &&
  p.name.toLowerCase().includes(keyword.value.trim().toLowerCase())
).sort((a,b) => sort.value * (a.price - b.price)));

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = "";
  try { await action(); }
  catch (e) { error.value = e instanceof Error ? e.message : "请求失败，请重试"; }
  finally { busy.value = false; }
}
async function refresh() {
  health.value = await getHealth();
  categories.value = await getCategories();
  products.value = await getProducts();
  cart.value = await request<CartItem[]>("/api/cart");
}
function update(productId: number, quantity: number) {
  run(async () => {
    await request("/api/cart", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, quantity }),
    });
    cart.value = await request<CartItem[]>("/api/cart");
  });
}
function quantity(id: number) {
  return cart.value.find(p => p.id === id)?.quantity ?? 0;
}
onMounted(() => run(refresh));
</script>

<template>
  <config-provider :locale="zhCN" :theme="{ token: { colorPrimary: '#d63d29', borderRadius: 10 } }"><a-layout>
  <a-layout-header v-if="tab !== '选购助手'" class="pageHeader"><nav>
    <b>SmartPick</b>
    <a-button v-for="name in ['选购助手','商品','购物车']" :key="name"
      :aria-pressed="tab === name" @click="tab = name">
      {{ name }}{{ name === '购物车' ? ' (' + count + ')' : '' }}
    </a-button>
  </nav></a-layout-header>
  <a-layout-content :class="['pageContent', { chatPage: tab === '选购助手' }]">
    <a-alert v-if="error && tab !== '选购助手'" type="error" :message="error" show-icon><template #action><a-button @click="run(refresh)">重新加载</a-button></template></a-alert>
    <Chat v-show="tab === '选购助手'" :ai="health?.ai">
      <nav class="chatNav">
        <b>SmartPick</b>
        <a-button v-for="name in ['选购助手','商品','购物车']" :key="name"
          :aria-pressed="tab === name" @click="tab = name">
          {{ name }}{{ name === '购物车' ? ' (' + count + ')' : '' }}
        </a-button>
      </nav>
    </Chat>
    <a-card v-if="tab === '商品'" class="pageCard">
      <h1>商品列表</h1>
      <div class="choices">
        <a-input v-model:value="keyword" aria-label="搜索商品名称" placeholder="搜索商品名称" />
        <a-select v-model:value="category" aria-label="商品分类" style="min-width:140px" :options="[{ value: '', label: '全部分类' }, ...categories.map(c => ({ value: String(c.id), label: c.name }))]" />
        <a-select v-model:value="sort" aria-label="价格排序" style="min-width:150px" :options="[{ value: 0, label: '默认排序' }, { value: 1, label: '价格从低到高' }, { value: -1, label: '价格从高到低' }]" />
        <a-button :disabled="busy" @click="run(refresh)">刷新商品</a-button>
      </div>
      <div class="row item" v-for="p in filtered" :key="p.id">
        <div><strong>{{ p.name }} · ¥{{ p.price }}</strong>
          <small>{{ categories.find(c => c.id === p.categoryId)?.name }} · 库存 {{ p.stock }}</small>
        </div>
        <a-button :disabled="busy || quantity(p.id) >= p.stock" @click="update(p.id, quantity(p.id)+1)">加入购物车</a-button>
      </div>
      <a-empty v-if="!busy && !filtered.length" description="暂无符合条件的商品" />
    </a-card>
    <a-card v-if="tab === '购物车'" class="pageCard">
      <h1>购物车</h1>
      <div class="row item" v-for="p in cart" :key="p.id">
        <strong>{{ p.name }} · ¥{{ p.price }}</strong>
        <div class="row">
          <a-button :disabled="busy" @click="update(p.id,p.quantity-1)">{{ p.quantity === 1 ? '移除' : '减少' }}</a-button>
          {{ p.quantity }}
          <a-button :disabled="busy || p.quantity >= p.stock" @click="update(p.id,p.quantity+1)">增加</a-button>
        </div>
      </div>
      <h2 v-if="cart.length">合计 ¥{{ total.toFixed(2) }}</h2>
      <a-empty v-else-if="!busy" description="购物车还是空的"><a-button type="primary" @click="tab='商品'">挑选商品</a-button></a-empty>
    </a-card>
  </a-layout-content></a-layout></config-provider>
</template>
