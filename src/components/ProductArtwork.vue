<script setup lang="ts">
import { computed } from "vue";
import catalogArtwork from "../assets/catalog-categories.jpg";

const props = defineProps<{ categoryId: number }>();

const tile = computed(() =>
  props.categoryId >= 1 && props.categoryId <= 7 ? props.categoryId - 1 : 7,
);
const position = computed(
  () => `${((tile.value % 4) * 100) / 3}% ${tile.value < 4 ? 0 : 100}%`,
);
</script>

<template>
  <span
    aria-hidden="true"
    class="productArtwork"
    title="分类示意图"
    :style="{
      backgroundImage: `url(${catalogArtwork})`,
      backgroundPosition: position,
    }"
  />
</template>

<style scoped>
.productArtwork {
  display: block;
  aspect-ratio: 1;
  background-color: var(--app-sidebar);
  background-size: 400% 200%;
  background-repeat: no-repeat;
}
</style>
