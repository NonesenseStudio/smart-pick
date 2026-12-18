<script setup lang="ts">
import { ref } from "vue";
import { Sender } from "@antdv-next/x";
defineProps<{ pending: boolean; home: boolean; ai?: boolean }>();
const emit = defineEmits<{ send: [text: string]; stop: [] }>();
const draft = ref("");
function submit(value: string) {
  const text = value.trim();
  if (!text || text.length > 500) return;
  emit("send", text);
  draft.value = "";
}
</script>
<template>
  <div>
    <Sender
      :value="draft"
      :loading="pending"
      :auto-size="{ minRows: 2, maxRows: 8 }"
      placeholder="输入商品分类和预算"
      aria-label="选购需求"
      @change="draft = $event.slice(0, 500)"
      @submit="submit"
      @cancel="emit('stop')"
    />
    <small v-if="ai === false">本地筛选 · 仅按本次输入匹配</small>
  </div>
</template>
