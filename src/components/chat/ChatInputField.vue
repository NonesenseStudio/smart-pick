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
  <div class="chatInput">
    <Sender
      :value="draft"
      :loading="pending"
      :auto-size="{ minRows: 2, maxRows: 8 }"
      :placeholder="$t('inputPlaceholder')"
      :aria-label="$t('shoppingNeeds')"
      @change="draft = $event.slice(0, 500)"
      @submit="submit"
      @cancel="emit('stop')"
    >
      <template #footer>
        <slot name="footer" />
      </template>
    </Sender>
    <small v-if="ai === false">{{ $t("localFilter") }}</small>
  </div>
</template>

<style scoped>
.chatInput {
  width: 100%;
  min-width: 0;
}
</style>
