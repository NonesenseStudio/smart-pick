import { computed, ref, watch } from "vue";
import { defineStore } from "pinia";
import { usePreferredDark } from "@vueuse/core";
export const useThemeStore = defineStore("theme", () => {
  type ColorTheme = "light" | "dark" | "system";
  let savedTheme: string | null = null;
  try {
    savedTheme = localStorage.getItem("smartpick.theme.mode");
  } catch {
    /* Use light mode. */
  }
  const colorTheme = ref<ColorTheme>(
    savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system",
  );
  const prefersDark = usePreferredDark();
  const resolvedTheme = computed(() =>
    colorTheme.value === "system"
      ? prefersDark.value
        ? "dark"
        : "light"
      : colorTheme.value,
  );
  watch(
    colorTheme,
    (value) => {
      try {
        localStorage.setItem("smartpick.theme.mode", value);
      } catch {
        /* Apply for this session. */
      }
    },
    { immediate: true },
  );
  watch(
    resolvedTheme,
    (value) => {
      document.documentElement.dataset.theme = value;
    },
    { immediate: true },
  );

  return { colorTheme, resolvedTheme };
});
