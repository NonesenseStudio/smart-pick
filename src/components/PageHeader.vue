<script setup lang="ts">
import {
  Badge as ABadge,
  Button as AButton,
  LayoutHeader as ALayoutHeader,
} from "antdv-next";
import BrandLogo from "./BrandLogo.vue";
defineProps<{ tab: string; count: number }>();
const emit = defineEmits<{ change: [name: string] }>();
</script>
<template>
  <a-layout-header class="pageHeader"
    ><nav>
      <BrandLogo />
      <a-button
        v-for="name in ['选购助手', '商品', '购物车']"
        :key="name"
        type="text"
        :aria-pressed="tab === name"
        @click="emit('change', name)"
      >
        <a-badge v-if="name === '购物车'" :count="count" :offset="[8, 0]">{{
          $t("cart")
        }}</a-badge>
        <template v-else>{{
          $t(name === "商品" ? "products" : "assistant")
        }}</template>
      </a-button>
    </nav></a-layout-header
  >
</template>
