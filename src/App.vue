<script setup lang="ts">
import { ref, onMounted } from "vue";
import { getHealth } from "./api/health";
import { getCategories } from "./api/category";
import type { HealthData, Category } from "../shared/types";

const health = ref<HealthData | null>(null);
const loading = ref(false);
const error = ref("");

// 商品分类
const categories = ref<Category[]>([]);
const categoryLoading = ref(false);
const categoryError = ref("");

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

onMounted(() => {
  checkHealth();
  loadCategories();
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

    <h2>商品分类</h2>

    <p v-if="categoryLoading">正在加载商品分类…</p>

    <p v-else-if="categoryError">
      {{ categoryError }}
    </p>

    <ul v-else-if="categories.length">
      <li v-for="item in categories" :key="item.id">
        {{ item.name }}
      </li>
    </ul>

    <p v-else>暂无商品分类</p>

    <button :disabled="categoryLoading" @click="loadCategories">
      刷新分类
    </button>
  </main>
</template>
