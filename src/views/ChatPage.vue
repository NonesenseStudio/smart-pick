<script setup lang="ts">
import Chat from "../components/Chat.vue";
defineOptions({ name: "ChatPage", inheritAttrs: false });
type ColorTheme = "light" | "dark" | "system";
defineProps<{ ai?: boolean; colorTheme: ColorTheme }>();
const emit = defineEmits<{ "update:color-theme": [value: ColorTheme] }>();
</script>
<template>
  <Chat
    :ai="ai"
    :color-theme="colorTheme"
    @update:color-theme="emit('update:color-theme', $event)"
  >
    <slot />
  </Chat>
</template>
