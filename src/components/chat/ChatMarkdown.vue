<script setup lang="ts">
import { computed, h } from "vue";

const props = defineProps<{ text: string }>();

function inline(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/).map((part) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4)
      return h("strong", part.slice(2, -2));
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return h("code", part.slice(1, -1));
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return h("em", part.slice(1, -1));
    return part;
  });
}

const blocks = computed(() => {
  const rendered = [];
  const lines = props.text.replaceAll("\r\n", "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index++];
    if (!line.trim()) continue;
    if (line.startsWith("```")) {
      const code = [];
      while (index < lines.length && !lines[index].startsWith("```"))
        code.push(lines[index++]);
      index++;
      rendered.push(h("pre", [h("code", code.join("\n"))]));
      continue;
    }
    const listItem = /^(?:[-*]|\d+\.)\s+/;
    if (listItem.test(line)) {
      const items = [h("li", inline(line.replace(listItem, "")))];
      while (index < lines.length && listItem.test(lines[index]))
        items.push(h("li", inline(lines[index++].replace(listItem, ""))));
      rendered.push(h(/^\d/.test(line) ? "ol" : "ul", items));
      continue;
    }
    rendered.push(h("p", inline(line.replace(/^#{1,6}\s+/, ""))));
  }
  return rendered;
});
</script>

<template>
  <div class="markdown">
    <component :is="block" v-for="(block, index) in blocks" :key="index" />
  </div>
</template>

<style scoped>
.markdown {
  overflow-wrap: anywhere;
}
.markdown :deep(p) {
  margin: 0 0 0.6em;
}
.markdown :deep(p:last-child) {
  margin-bottom: 0;
}
.markdown :deep(pre) {
  overflow: auto;
  padding: 8px;
  background: var(--app-bubble);
}
</style>
