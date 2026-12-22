<script setup lang="ts">
import { onMounted, ref } from "vue";
import { Modal as AModal } from "antdv-next";
import type { Preferences } from "../../../shared/types";
import { request } from "../../api/request";

const emit = defineEmits<{ close: [] }>();
const budget = ref<number | "">("");
const brand = ref("");
const usage = ref("");
const busy = ref(true);
const error = ref("");
const ready = ref(false);

onMounted(async () => {
  try {
    const values = await request<Preferences>("/api/preferences");
    budget.value = values.budget ?? "";
    brand.value = values.brand ?? "";
    usage.value = values.usage ?? "";
    ready.value = true;
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法读取选购偏好";
  } finally {
    busy.value = false;
  }
});

async function save() {
  if (busy.value || !ready.value) return;
  if (
    budget.value !== "" &&
    (!Number.isFinite(budget.value) ||
      budget.value <= 0 ||
      budget.value > 1000000)
  ) {
    error.value = "请输入大于 0 且不超过 100 万元的预算";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    await request<Preferences>("/api/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        budget: budget.value || null,
        brand: brand.value.trim() || null,
        usage: usage.value.trim() || null,
      }),
    });
    emit("close");
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "无法保存选购偏好";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <a-modal
    :open="true"
    title="选购偏好"
    ok-text="保存偏好"
    cancel-text="取消"
    :confirm-loading="busy"
    :ok-button-props="{ disabled: !ready }"
    @ok="save"
    @cancel="emit('close')"
  >
    <form class="preferences" @submit.prevent="save">
      <label
        >常用预算（元）<input
          v-model.number="budget"
          type="number"
          min="1"
          max="1000000"
      /></label>
      <label
        >偏好品牌<input v-model="brand" type="text" maxlength="40"
      /></label>
      <label
        >主要用途<input v-model="usage" type="text" maxlength="80"
      /></label>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </a-modal>
</template>

<style scoped>
.preferences {
  display: grid;
  gap: 12px;
  margin-block: 16px;
}
label {
  display: grid;
  gap: 4px;
}
input {
  padding: 8px 10px;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-background);
  color: inherit;
}
</style>
