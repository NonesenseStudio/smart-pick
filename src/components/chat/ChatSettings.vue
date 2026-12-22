<script setup lang="ts">
import { ref, watch } from "vue";
import {
  Button as AButton,
  Input as AInput,
  Select as ASelect,
  Modal as AModal,
  Alert as AAlert,
  Space as ASpace,
} from "antdv-next";
import {
  FileTextOutlined,
  DesktopOutlined,
  MoonOutlined,
  RobotOutlined,
  SettingOutlined,
  SunOutlined,
} from "@antdv-next/icons";
import { language } from "../../i18n";
import {
  defaultSettings,
  settingsKey,
  type ApiSettings,
} from "../../api/settings";
type ColorTheme = "light" | "dark" | "system";
const props = defineProps<{ colorTheme: ColorTheme }>();
const emit = defineEmits<{ "update:color-theme": [value: ColorTheme] }>();
const settingsTab = ref<"basic" | "model" | "agreements">("basic");
const settings = defineModel<ApiSettings | null>("settings", {
  required: true,
});
const editing = ref(false);
const form = ref<ApiSettings>({ ...defaultSettings });
const settingsError = ref("");
const testing = ref(false);
const testedSettings = ref("");
const models = ref<string[]>([]);
const modelsLoading = ref(false);
const modelsError = ref("");
let modelsRequest = 0;
watch(
  () => [form.value.protocol, form.value.baseUrl, form.value.apiKey],
  () => {
    modelsRequest++;
    models.value = [];
    modelsLoading.value = false;
    modelsError.value = "";
  },
  { flush: "sync" },
);
async function loadModels() {
  const value = normalizedSettings();
  const requestId = ++modelsRequest;
  modelsError.value = "";
  modelsLoading.value = true;
  try {
    const url = new URL(value.baseUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error("请填写有效的接口地址");
    const headers: Record<string, string> = {};
    if (value.protocol === "anthropic") {
      headers["anthropic-version"] = "2023-06-01";
      headers["anthropic-dangerous-direct-browser-access"] = "true";
      if (value.apiKey) headers["x-api-key"] = value.apiKey;
    } else if (value.apiKey) headers.Authorization = `Bearer ${value.apiKey}`;
    const response = await fetch(`${value.baseUrl}/models`, { headers });
    if (!response.ok) throw new Error(`接口返回 HTTP ${response.status}`);
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== "object" ||
      !("data" in data) ||
      !Array.isArray(data.data)
    )
      throw new Error("接口未返回有效的模型列表");
    const ids: string[] = [
      ...new Set<string>(
        data.data
          .map((item: unknown) =>
            item &&
            typeof item === "object" &&
            "id" in item &&
            typeof item.id === "string"
              ? item.id
              : "",
          )
          .filter((id: string) => id),
      ),
    ];
    if (requestId !== modelsRequest) return;
    models.value = ids;
    if (!ids.length) modelsError.value = "未获取到可用模型";
  } catch (error) {
    if (requestId === modelsRequest)
      modelsError.value = `获取模型失败：${error instanceof Error ? error.message : "未知错误"}`;
  } finally {
    if (requestId === modelsRequest) modelsLoading.value = false;
  }
}
function normalizedSettings() {
  return {
    ...form.value,
    baseUrl: form.value.baseUrl.trim().replace(/\/+$/, ""),
    model: form.value.model.trim(),
    apiKey: form.value.apiKey.trim(),
  };
}
async function testConnection() {
  const value = normalizedSettings();
  const snapshot = JSON.stringify(value);
  testedSettings.value = "";
  settingsError.value = "";
  testing.value = true;
  try {
    const url = new URL(value.baseUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !value.model
    )
      throw new Error("请填写有效的接口地址和模型名称");
    const anthropic = value.protocol === "anthropic";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (anthropic) {
      headers["anthropic-version"] = "2023-06-01";
      headers["anthropic-dangerous-direct-browser-access"] = "true";
      if (value.apiKey) headers["x-api-key"] = value.apiKey;
    } else if (value.apiKey) headers.Authorization = "Bearer " + value.apiKey;
    const response = await fetch(
      value.baseUrl + (anthropic ? "/messages" : "/chat/completions"),
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: value.model,
          max_tokens: 256,
          stream: false,
          messages: [{ role: "user", content: "Hi" }],
        }),
      },
    );
    const responseText = await response.text();
    let data: any;
    try {
      data = JSON.parse(responseText);
    } catch {
      if (!response.ok)
        throw new Error(responseText || `接口返回 HTTP ${response.status}`);
      throw new Error("接口未返回有效的 JSON 数据");
    }
    const apiError =
      data?.error?.message ||
      data?.message ||
      (typeof data?.error === "string" ? data.error : "");
    if (!response.ok || data?.error)
      throw new Error(apiError || `接口返回 HTTP ${response.status}`);
    const message = data.choices?.[0]?.message;
    const content = anthropic
      ? data.content?.some(
          (part: { type: string; text?: string }) =>
            part.type === "text" && part.text?.trim(),
        )
      : [message?.content, message?.reasoning_content].some(
          (text) => typeof text === "string" && text.trim(),
        );
    if (!content) {
      if (data.choices?.[0]?.finish_reason === "length")
        throw new Error("模型输出达到长度限制，请重试或更换模型");
      throw new Error("接口未返回有效回复");
    }
    if (snapshot === JSON.stringify(normalizedSettings()))
      testedSettings.value = snapshot;
  } catch (error) {
    settingsError.value = `连接测试失败：${error instanceof Error ? error.message : "未知错误"}`;
  } finally {
    testing.value = false;
  }
}
function editSettings() {
  form.value = { ...(settings.value || defaultSettings) };
  settingsError.value = "";
  testedSettings.value = "";
  settingsTab.value = "basic";
  editing.value = true;
}
function changeProtocol() {
  const known = ["https://api.openai.com/v1", "https://api.anthropic.com/v1"];
  if (!form.value.baseUrl || known.includes(form.value.baseUrl)) {
    form.value.baseUrl =
      form.value.protocol === "anthropic" ? known[1]! : known[0]!;
  }
}
function saveSettings() {
  const value = normalizedSettings();
  if (testing.value || testedSettings.value !== JSON.stringify(value)) {
    settingsError.value = "请先测试当前配置，连接成功后才能保存";
    return;
  }
  try {
    const url = new URL(value.baseUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !value.model
    )
      throw new Error();
    localStorage.setItem(settingsKey, JSON.stringify(value));
    settings.value = value;
    editing.value = false;
  } catch {
    settingsError.value =
      "请填写有效的接口地址和模型名称，并检查浏览器存储是否可用";
  }
}
function clearSettings() {
  try {
    localStorage.removeItem(settingsKey);
    settings.value = null;
    editing.value = false;
  } catch {
    settingsError.value = "无法清除配置，请检查浏览器存储";
  }
}

defineExpose({ editSettings });
</script>
<template>
  <a-modal
    v-model:open="editing"
    :title="$t('settings')"
    :footer="null"
    :width="760"
    class="settingsModal"
  >
    <div class="settingsLayout">
      <div class="settingsTabs" role="tablist" aria-label="设置分类">
        <a-button
          type="text"
          role="tab"
          :aria-selected="settingsTab === 'basic'"
          @click="settingsTab = 'basic'"
        >
          <SettingOutlined />
          {{ $t("basic") }}
        </a-button>
        <a-button
          type="text"
          role="tab"
          :aria-selected="settingsTab === 'model'"
          @click="settingsTab = 'model'"
        >
          <RobotOutlined />
          {{ $t("model") }}
        </a-button>
        <a-button
          type="text"
          role="tab"
          :aria-selected="settingsTab === 'agreements'"
          @click="settingsTab = 'agreements'"
        >
          <FileTextOutlined />{{ $t("agreements") }}
        </a-button>
      </div>
      <div class="settingsContent">
        <div v-if="settingsTab === 'basic'" class="themeSettings">
          <label for="language-select">{{ $t("language") }}</label>
          <a-select
            id="language-select"
            v-model:value="language"
            style="width: 100%; margin: 10px 0 24px"
            :options="[
              { value: 'system', label: $t('system') },
              { value: 'zh-CN', label: '简体中文' },
              { value: 'en', label: 'English' },
            ]"
          />
          <span id="theme-label">{{ $t("theme") }}</span>
          <div
            class="themeChoices"
            role="radiogroup"
            aria-labelledby="theme-label"
          >
            <label
              v-for="option in [
                { value: 'light', label: $t('light'), icon: SunOutlined },
                { value: 'dark', label: $t('dark'), icon: MoonOutlined },
                { value: 'system', label: $t('system'), icon: DesktopOutlined },
              ] as const"
              :key="option.value"
              class="themeChoice"
              :class="{ active: props.colorTheme === option.value }"
            >
              <input
                type="radio"
                name="color-theme"
                :value="option.value"
                :checked="props.colorTheme === option.value"
                @change="emit('update:color-theme', option.value)"
              />
              <component :is="option.icon" aria-hidden="true" />
              <span>{{ option.label }}</span>
            </label>
          </div>
        </div>
        <ul v-else-if="settingsTab === 'agreements'" class="agreementList">
          <li
            v-for="item in [
              { key: 'terms', href: '#/terms' },
              { key: 'privacy', href: '#/privacy' },
            ]"
            :key="item.key"
          >
            <span>{{ $t(item.key) }}</span>
            <a-button
              :href="item.href"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="$t('view') + ' ' + $t(item.key)"
            >
              {{ $t("view") }}
            </a-button>
          </li>
        </ul>
        <div v-else class="settingsFields">
          <label>
            接口协议
            <a-select
              v-model:value="form.protocol"
              :options="[
                { value: 'openai', label: 'OpenAI 兼容' },
                { value: 'anthropic', label: 'Anthropic 兼容' },
              ]"
              @change="changeProtocol"
            />
          </label>
          <label>
            接口地址
            <a-input
              v-model:value="form.baseUrl"
              placeholder="https://api.example.com/v1"
            />
          </label>
          <label>
            API Key
            <a-input
              v-model:value="form.apiKey"
              type="password"
              placeholder="输入 API Key"
            />
          </label>
          <label>
            模型名称
            <a-space style="width: 100%">
              <a-select
                v-model:value="form.model"
                show-search
                :loading="modelsLoading"
                :options="
                  [
                    ...new Set([
                      ...models,
                      ...(form.model ? [form.model] : []),
                    ]),
                  ].map((id) => ({ value: id, label: id }))
                "
                placeholder="请选择模型"
                style="width: 80%"
              />
              <a-button
                :loading="modelsLoading"
                @click="loadModels"
                style="width: 20%"
              >
                获取模型列表
              </a-button>
            </a-space>
          </label>
          <a-alert v-if="modelsError" type="error" :message="modelsError" />
          <p>
            配置保存在当前浏览器，聊天请求由浏览器直接发送至接口服务商。连接测试会发送一条简短消息，可能消耗
            token 并产生费用。
          </p>
          <a-alert
            v-if="
              testedSettings &&
              testedSettings === JSON.stringify(normalizedSettings())
            "
            type="success"
            message="连接测试成功"
          />
          <a-alert v-if="settingsError" type="error" :message="settingsError" />
          <div class="settingsActions">
            <a-button v-if="settings" @click="clearSettings">清除配置</a-button>
            <a-button :loading="testing" @click="testConnection">
              测试连接
            </a-button>
            <a-button type="primary" @click="saveSettings">保存</a-button>
          </div>
        </div>
      </div>
    </div>
  </a-modal>
</template>
<style scoped>
.themeSettings {
  min-width: 0;
}
.settingsLayout {
  display: grid;
  grid-template-columns: 164px minmax(0, 1fr);
  gap: 32px;
  height: min(500px, calc(100vh - 160px));
  min-height: 0;
  padding-top: 8px;
}
.settingsContent {
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overflow-wrap: anywhere;
}
.settingsTabs {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.settingsTabs :deep(button) {
  justify-content: flex-start;
  width: 100%;
}
.settingsTabs [aria-selected="true"] {
  background: var(--app-hover);
  color: var(--app-text);
}
.themeChoices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 10px;
}
.themeChoice {
  position: relative;
  display: flex;
  min-height: 82px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 4px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  cursor: pointer;
}
.themeChoice.active {
  background: var(--app-hover);
  border-color: var(--app-text-muted);
}
.themeChoice:focus-within {
  outline: 2px solid var(--theme-color);
  outline-offset: 2px;
}
.themeChoice input {
  position: absolute;
  opacity: 0;
}
.agreementList {
  list-style: none;
  margin: 0;
  padding: 0;
}
.agreementList li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--app-border);
}
.settingsActions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
.settingsFields label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 16px 0;
}

@media (max-width: 767px) {
  .settingsLayout {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 20px;
  }
  .settingsTabs {
    flex-direction: row;
  }
  .settingsTabs :deep(button) {
    width: auto;
  }
  .themeChoices {
    gap: 8px;
  }
}
</style>
