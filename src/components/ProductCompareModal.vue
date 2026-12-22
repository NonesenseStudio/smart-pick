<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button as AButton, Modal as AModal, Spin as ASpin } from "antdv-next";
import type { ProductDetail } from "../../shared/types";
import { request } from "../api/request";
import ProductComparison from "./ProductComparison.vue";

const props = defineProps<{
  open: boolean;
  ids?: number[];
  products?: ProductDetail[];
}>();
const emit = defineEmits<{ close: [] }>();
const fetched = ref<ProductDetail[]>([]);
const products = computed(() => props.products ?? fetched.value);
const error = ref("");
const loading = ref(false);
const retry = ref(0);
const ids = computed(() =>
  props.open && !props.products ? props.ids?.join(",") : undefined,
);

watch(
  [ids, retry],
  async ([requestedIds], _, cleanup) => {
    if (!requestedIds) return;
    const controller = new AbortController();
    cleanup(() => controller.abort());
    fetched.value = [];
    error.value = "";
    loading.value = true;
    try {
      const result = await request<ProductDetail[]>(
        `/api/compare?ids=${encodeURIComponent(requestedIds)}`,
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) fetched.value = result;
    } catch (cause) {
      if (!controller.signal.aborted)
        error.value =
          cause instanceof Error ? cause.message : "无法读取对比商品";
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  },
  { immediate: true },
);
</script>

<template>
  <a-modal
    :open="open"
    title="商品对比"
    width="min(960px, calc(100% - 24px))"
    :classes="{ container: 'compareDialog', body: 'compareDialogBody' }"
    centered
    destroy-on-hidden
    @cancel="emit('close')"
  >
    <ProductComparison
      v-if="products.length"
      :products="products"
      @navigate="emit('close')"
    />
    <div v-else-if="error" class="compareState">
      <p role="alert">{{ error }}</p>
      <a-button @click="retry++">重试</a-button>
    </div>
    <div v-else-if="loading" class="compareState" role="status">
      <a-spin />
      正在加载商品参数…
    </div>
    <p v-else class="compareState">请选择至少两件商品进行对比</p>
    <template #footer>
      <a-button @click="emit('close')">关闭</a-button>
    </template>
  </a-modal>
</template>

<style scoped>
:global(.compareDialog) {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 32px);
  overflow: hidden;
}

:global(.compareDialogBody) {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.compareState {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 12px;
  min-height: min(160px, 35dvh);
  margin: 0;
  overflow: auto;
  text-align: center;
}

.compareState p {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
