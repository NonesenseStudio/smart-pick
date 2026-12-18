<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { Card as ACard } from "antdv-next";
import { agreements } from "../content/agreements";

const route = useRoute();
const { locale } = useI18n();
const documentType = computed(() =>
  route.name === "terms" ? "terms" : "privacy",
);
const sections = computed(
  () => agreements[locale.value === "en" ? "en" : "zh-CN"][documentType.value],
);
</script>

<template>
  <a-card class="pageCard agreementDocument">
    <article>
      <h1>{{ $t(documentType) }}</h1>
      <section v-for="section in sections" :key="section.heading">
        <h2>{{ section.heading }}</h2>
        <p v-for="paragraph in section.paragraphs" :key="paragraph">
          {{ paragraph }}
        </p>
      </section>
    </article>
  </a-card>
</template>

<style scoped>
.agreementDocument {
  max-width: 880px;
  margin: 0 auto;
}
.agreementDocument h2 {
  margin-top: 1.75em;
  font-size: 1.15em;
}
.agreementDocument p {
  line-height: 1.8;
}
</style>
