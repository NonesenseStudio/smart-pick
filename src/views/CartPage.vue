<script setup lang="ts">
import { useRouter } from "vue-router";
import { Button as AButton, Card as ACard, Empty as AEmpty } from "antdv-next";
import type { CartItem } from "../../shared/types";
defineProps<{
  cart: CartItem[];
  total: number;
  busy: boolean;
  cartError: string;
}>();
const emit = defineEmits<{ "update-cart": [id: number, quantity: number] }>();
const router = useRouter();
</script>
<template>
  <a-card class="pageCard">
    <h1>购物车</h1>
    <div class="row item" v-for="p in cart" :key="p.id">
      <strong>{{ p.name }} · ¥{{ p.price }}</strong>
      <div class="row">
        <a-button
          :disabled="busy"
          @click="emit('update-cart', p.id, p.quantity - 1)"
          >{{ p.quantity === 1 ? "移除" : "减少" }}</a-button
        >
        {{ p.quantity }}
        <a-button
          :disabled="busy || p.quantity >= p.stock"
          @click="emit('update-cart', p.id, p.quantity + 1)"
          >增加</a-button
        >
      </div>
    </div>
    <h2 v-if="cart.length">合计 ¥{{ total.toFixed(2) }}</h2>
    <a-empty v-else-if="!busy && !cartError" description="购物车还是空的"
      ><a-button type="primary" @click="router.push('/products')"
        >挑选商品</a-button
      ></a-empty
    >
  </a-card>
</template>
