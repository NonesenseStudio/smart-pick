<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { getHealth } from "./api/health";
import { getCategories } from "./api/category";
import { getProducts } from "./api/product";
import type { HealthData, Category, Product } from "../shared/types";

const health = ref<HealthData | null>(null);
const loading = ref(false);
const error = ref("");
const keyword = ref("");

// 商品分类
const categories = ref<Category[]>([]);
const categoryLoading = ref(false);
const categoryError = ref("");
const selectedCategoryId = ref<number | null>(null);

// 商品列表
const products = ref<Product[]>([]);
const productLoading = ref(false);
const productError = ref("");
const price = ref(100);
const quantity = ref(3);

const total = computed(() => {
  return price.value * quantity.value;
});

const filteredProducts = computed(() => {
  if (selectedCategoryId.value === null && !keyword.value) {
    return products.value;
  }

  if (selectedCategoryId.value === null && keyword.value) {
    console.log(1);
    return products.value.filter((item) =>
      item.name.toLowerCase().includes(keyword.value.toLowerCase()),
    );
  }
  if (selectedCategoryId.value && !keyword.value) {
    return products.value.filter(
      (item) => item.categoryId === selectedCategoryId.value,
    );
  }
  return products.value.filter(
    (item) =>
      item.categoryId === selectedCategoryId.value &&
      item.name.toLowerCase().includes(keyword.value.toLowerCase()),
  );
});

async function checkHealth() {
  loading.value = true;
  error.value = "";

  try {
    health.value = await getHealth();
  } catch (err) {
    health.value = null;
    error.value = err instanceof Error ? err.message : "请求失败";
  } finally {
    loading.value = false;
  }
}

async function loadCategories() {
  categoryLoading.value = true;
  categoryError.value = "";

  try {
    categories.value = await getCategories();
  } catch (err) {
    categories.value = [];
    categoryError.value = err instanceof Error ? err.message : "请求失败";
  } finally {
    categoryLoading.value = false;
  }
}

async function loadProducts() {
  productLoading.value = true;
  productError.value = "";

  try {
    products.value = await getProducts();
  } catch (err) {
    products.value = [];
    productError.value = err instanceof Error ? err.message : "请求失败";
  } finally {
    productLoading.value = false;
  }
}

onMounted(() => {
  checkHealth();
  loadCategories();
  loadProducts();
});
</script>

<template>
  <main>
    <h1>SmartPick</h1>
    <p v-if="loading">正在检查服务器状态...</p>
    <p v-else-if="error">{{ error }}</p>
    <div v-else-if="health">
      <p>服务名称：{{ health.name }}</p>
      <p>服务版本：{{ health.version }}</p>
      <p>服务状态：运行正常</p>
    </div>

    <button :disabled="loading" @click="checkHealth">重新检查</button>

    <h2>商品列表</h2>
    <label for="category">商品分类：</label>

    <select
      id="category"
      v-model="selectedCategoryId"
      :disabled="categoryLoading || !!categoryError"
    >
      <option :value="null">全部商品</option>

      <option v-for="item in categories" :key="item.id" :value="item.id">
        {{ item.name }}
      </option>
    </select>
    <input v-model="keyword" placeholder="搜索商品名称" />
    <p v-if="productLoading">正在加载商品列表...</p>
    <p v-else-if="productError">
      {{ productError }}
    </p>

    <table v-else-if="filteredProducts.length">
      <thead>
        <tr>
          <th>商品ID</th>
          <th>商品名称</th>
          <th>分类ID</th>
          <th>价格</th>
          <th>库存</th>
        </tr>
      </thead>

      <tbody>
        <tr v-for="item in filteredProducts" :key="item.id">
          <td>{{ item.id }}</td>
          <td>{{ item.name }}</td>
          <td>
            {{
              categories.find((c) => c.id === item.categoryId)?.name ??
              "未知分类"
            }}
          </td>
          <td>￥{{ item.price }}</td>
          <td>{{ item.stock }}</td>
        </tr>
      </tbody>
    </table>

    <p v-else>暂无符合条件的商品</p>

    <button :disabled="productLoading" @click="loadProducts">刷新商品</button>
  </main>
</template>
