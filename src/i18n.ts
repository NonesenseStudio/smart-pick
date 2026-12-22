import { createI18n } from "vue-i18n";
import { ref, watch } from "vue";

export type Language = "system" | "zh-CN" | "en";
const key = "smartpick.language";
let saved: string | null = null;
try {
  saved = localStorage.getItem(key);
} catch {
  /* Session only. */
}
export const language = ref<Language>(
  saved === "zh-CN" || saved === "en" ? saved : "system",
);
const resolve = () =>
  language.value === "system"
    ? navigator.language.toLowerCase().startsWith("zh")
      ? "zh-CN"
      : "en"
    : language.value;
export const i18n = createI18n({
  legacy: false,
  locale: resolve(),
  fallbackLocale: "zh-CN",
  messages: {
    "zh-CN": {
      reload: "重新加载",
      products: "商品",
      cart: "购物车",
      assistant: "选购助手",
      inputPlaceholder: "输入想买的商品、预算或售后问题",
      shoppingNeeds: "选购需求",
      localFilter: "本地演示 · 使用商城示例数据",
      back: "返回",
      settings: "设置",
      basic: "基础设置",
      model: "模型设置",
      agreements: "服务协议",
      language: "语言",
      system: "跟随系统",
      theme: "主题",
      light: "浅色",
      dark: "深色",
      view: "查看",
      terms: "用户协议",
      privacy: "隐私政策",
      termsText:
        "使用本服务时，请遵守适用法律法规，并对您输入的内容负责。商品信息和 AI 回复仅供参考，请在购买前自行核实。",
      privacyText:
        "对话记录和模型配置保存在当前浏览器。使用自定义模型时，聊天内容会直接发送至您配置的接口服务商；请查阅该服务商的隐私政策。",
    },
    en: {
      reload: "Reload",
      products: "Products",
      cart: "Cart",
      assistant: "Shopping assistant",
      inputPlaceholder: "Ask about products, your budget, or returns",
      shoppingNeeds: "Shopping needs",
      localFilter: "Local demo · uses sample catalog data",
      back: "Back",
      settings: "Settings",
      basic: "General",
      model: "Model",
      agreements: "Service agreements",
      language: "Language",
      system: "System",
      theme: "Theme",
      light: "Light",
      dark: "Dark",
      view: "View",
      terms: "Terms of service",
      privacy: "Privacy policy",
      termsText:
        "When using this service, comply with applicable laws and take responsibility for your input. Product information and AI responses are for reference; verify them before purchasing.",
      privacyText:
        "Chat history and model settings are stored in this browser. When using a custom model, chat content is sent directly to your configured provider; consult its privacy policy.",
    },
  },
});
function update() {
  i18n.global.locale.value = resolve();
  document.documentElement.lang = i18n.global.locale.value;
}
watch(
  language,
  (value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Session only. */
    }
    update();
  },
  { immediate: true },
);
window.addEventListener("languagechange", update);
