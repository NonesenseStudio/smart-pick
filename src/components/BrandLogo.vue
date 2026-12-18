<script setup lang="ts">
import logo from "../assets/logo.svg";
</script>
<template>
  <div class="brand">
    <img :src="logo" alt="" /><span>
      <span class="brandWord">smart<span class="brandAccent">pick</span></span>
      <span class="brandTagline">YOUR SMARTER CHOICE</span></span
    >
  </div>
</template>
<style scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-right: auto;
  flex-shrink: 0;
  color: var(--app-text);
  font-size: 21px;
  font-weight: 750;
  letter-spacing: -0.8px;
  line-height: 1;
}
.brand img {
  width: 38px;
  height: 38px;
}
.brandWord {
  display: block;
  font-family: "Arial Rounded MT Bold", "Nunito", "Trebuchet MS", sans-serif;
  font-size: 24px;
  font-weight: 900;
  letter-spacing: -1.3px;
}
.brandTagline {
  display: block;
  margin-top: 3px;
  color: var(--app-text-muted);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 1.15px;
}
.brandAccent {
  color: #f23d4f;
}
@media (max-width: 550px) {
  .brand {
    font-size: 19px;
  }
  .brand img {
    width: 34px;
    height: 34px;
  }
}
</style>
