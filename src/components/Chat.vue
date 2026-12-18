<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import {
  Button as AButton,
  Input as AInput,
  Select as ASelect,
  Modal as AModal,
  Alert as AAlert,
} from "antdv-next";
import { Bubble, Conversations } from "@antdv-next/x";
import type { ConversationItemType } from "@antdv-next/x";
import { chat } from "../api/chat";
import ChatInputField from "./chat/ChatInputField.vue";
import Panel from "./chat/IconPanelLeftOutline16.vue";
import Plus from "./chat/IconNewChatOutline20.vue";
import Copy from "./chat/IconCopyOutline16.vue";
import {
  defaultSettings,
  loadSettings,
  settingsKey,
  type ApiSettings,
} from "../api/settings";

const props = defineProps<{ ai?: boolean }>();
const settings = ref<ApiSettings | null>(loadSettings());
const editing = ref(false);
const form = ref<ApiSettings>({ ...defaultSettings });
const settingsError = ref("");
function editSettings() {
  form.value = { ...(settings.value || defaultSettings) };
  settingsError.value = "";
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
  const value = {
    ...form.value,
    baseUrl: form.value.baseUrl.trim().replace(/\/+$/, ""),
    model: form.value.model.trim(),
    apiKey: form.value.apiKey.trim(),
  };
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
type Turn = {
  question: string;
  reply: string;
  state: "pending" | "done" | "error" | "stopped";
};
type Session = { id: string; turns: Turn[] };
const storageKey = "smartpick.chats.v1";
const notice = ref("");
function load(): Session[] {
  try {
    const saved: Session[] = JSON.parse(
      localStorage.getItem(storageKey) || "[]",
    );
    return saved.filter(
      (s) =>
        typeof s?.id === "string" &&
        Array.isArray(s.turns) &&
        s.turns.every(
          (t) => typeof t?.question === "string" && typeof t.reply === "string",
        ),
    );
  } catch {
    notice.value = "无法读取本机对话";
    return [];
  }
}
const sessions = ref(load());
const active = ref("");
const current = computed(() =>
  sessions.value.find((s) => s.id === active.value),
);
const list = ref<HTMLDivElement>();
const mobile = matchMedia("(max-width: 767px)");
const open = ref(!mobile.matches);
function resize() {
  open.value = !mobile.matches;
}
mobile.addEventListener("change", resize);
onBeforeUnmount(() => mobile.removeEventListener("change", resize));
const controller = ref<AbortController>();
const examples = [
  "预算 4000 元，有哪些现货？",
  "6000 元以内有笔记本吗？",
  "有平板电脑吗？",
];

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(sessions.value));
  } catch {
    notice.value = "无法保存对话，请检查浏览器存储空间";
  }
}
function scroll() {
  void nextTick(() => {
    if (list.value) list.value.scrollTop = list.value.scrollHeight;
  });
}
function select(id: string) {
  if (active.value !== id) controller.value?.abort();
  active.value = id;
  if (mobile.matches) open.value = false;
  scroll();
}
const deleting = ref("");
function conversationMenu(item: ConversationItemType) {
  return {
    items: [{ key: "delete", label: "删除对话", danger: true }],
    onClick: () => {
      deleting.value = item.key;
    },
  };
}
function remove(id: string) {
  if (active.value === id) select("");
  sessions.value = sessions.value.filter((s) => s.id !== id);
  save();
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    notice.value = "已复制回复";
  } catch {
    notice.value = "复制失败，请手动选择文字";
  }
  setTimeout(() => {
    notice.value = "";
  }, 2000);
}
onBeforeUnmount(() => controller.value?.abort());

async function send(question: string, retry = false) {
  if (controller.value) return;
  if (!current.value) {
    const id = crypto.randomUUID();
    sessions.value.unshift({ id, turns: [] });
    select(id);
  }
  const turns = current.value!.turns;
  if (retry) turns.pop();
  const messages = turns
    .filter((t) => t.state === "done")
    .slice(-5)
    .flatMap((t) => [
      { role: "user" as const, content: t.question },
      { role: "assistant" as const, content: t.reply.slice(0, 8000) },
    ]);
  turns.push({ question, reply: "", state: "pending" });
  const turn = turns.at(-1)!;
  const request = new AbortController();
  controller.value = request;
  scroll();
  try {
    for await (const part of chat(
      [...messages, { role: "user", content: question }],
      request.signal,
      settings.value,
    )) {
      const el = list.value;
      const follow =
        !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      turn.reply += part;
      if (follow) scroll();
    }
    turn.state = "done";
  } catch {
    turn.state = request.signal.aborted ? "stopped" : "error";
  } finally {
    controller.value = undefined;
    save();
  }
}
</script>

<template>
  <div class="frame" @keydown.esc="open = false">
    <Transition name="fade"
      ><div v-if="open" class="shade" @click="open = false"></div
    ></Transition>
    <Transition name="sidebar"
      ><aside v-if="open" class="sider">
        <div class="top">
          <span class="appName">历史对话</span>
          <a-button aria-label="收起侧栏" @click="open = false"
            ><Panel
          /></a-button>
        </div>
        <a-button class="newChat" @click="select('')"
          ><Plus />开启新对话</a-button
        >
        <Conversations
          class="history"
          :items="
            sessions.map((s) => ({
              key: s.id,
              label: s.turns[0]?.question || '新对话',
            }))
          "
          :active-key="active"
          :menu="conversationMenu"
          @active-change="select"
        />
        <a-button class="settingsButton" @click="editSettings"
          >模型设置</a-button
        >
      </aside></Transition
    >
    <div class="main">
      <div class="bar">
        <a-button v-if="!open" aria-label="展开侧栏" @click="open = true"
          ><Panel
        /></a-button>
        <slot />
        <a-button v-if="!open" class="settingsShortcut" @click="editSettings"
          >模型设置</a-button
        >
      </div>
      <div v-if="notice" role="status" class="notice">{{ notice }}</div>
      <div class="content">
        <div class="container" :class="{ conversation: current }">
          <div v-if="current" ref="list" class="messages" role="log">
            <div v-for="(turn, i) in current.turns" :key="i" class="turn">
              <Bubble :content="turn.question" placement="end" />
              <Bubble
                v-if="turn.reply"
                :content="turn.reply"
                variant="borderless"
                :styles="{
                  content: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
                }"
              />
              <span v-if="turn.state === 'pending' && !turn.reply"
                >正在查询商品…</span
              >
              <span v-if="turn.state === 'error'" role="alert"
                >回复失败，请重试</span
              >
              <span v-if="turn.state === 'stopped'">已停止生成</span>
              <div class="actions">
                <a-button
                  v-if="turn.reply"
                  aria-label="复制回复"
                  @click="copy(turn.reply)"
                  ><Copy
                /></a-button>
                <a-button
                  v-if="!controller && i === current.turns.length - 1"
                  @click="send(turn.question, true)"
                >
                  {{ turn.state === "done" ? "重新生成" : "重试" }}
                </a-button>
              </div>
            </div>
          </div>
          <div :class="current ? 'footer' : 'welcome'">
            <div v-if="!current" class="greeting">想买什么？预算多少？</div>
            <ChatInputField
              :key="active"
              :home="!current"
              :pending="!!controller"
              :ai="!!settings || props.ai"
              @send="send"
              @stop="controller?.abort()"
            />
            <div v-if="!current" class="examples">
              <a-button v-for="q in examples" :key="q" @click="send(q)">{{
                q
              }}</a-button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <a-modal
      :open="!!deleting"
      title="删除这段对话？"
      ok-text="删除"
      cancel-text="取消"
      @ok="
        remove(deleting);
        deleting = '';
      "
      @cancel="deleting = ''"
    />
    <a-modal
      v-model:open="editing"
      title="模型设置"
      @ok="saveSettings"
      ok-text="保存"
      cancel-text="取消"
    >
      <div class="settingsFields">
        <label
          >接口协议<a-select
            v-model:value="form.protocol"
            :options="[
              { value: 'openai', label: 'OpenAI 兼容' },
              { value: 'anthropic', label: 'Anthropic 兼容' },
            ]"
            @change="changeProtocol"
        /></label>
        <label
          >接口地址<a-input
            v-model:value="form.baseUrl"
            placeholder="https://api.example.com/v1"
        /></label>
        <label
          >模型名称<a-input
            v-model:value="form.model"
            placeholder="输入服务商提供的模型名称"
        /></label>
        <label
          >API Key<a-input
            v-model:value="form.apiKey"
            type="password"
            placeholder="输入 API Key"
        /></label>
        <p>配置保存在当前浏览器，聊天请求由浏览器直接发送至接口服务商。</p>
        <a-alert v-if="settingsError" type="error" :message="settingsError" />
        <a-button v-if="settings" @click="clearSettings">清除配置</a-button>
      </div>
    </a-modal>
  </div>
</template>

<style scoped src="./chat/layout.css"></style>
<style scoped>
.settingsFields label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 16px 0;
}
.frame {
  --message-list-max-width: 840px;
  color: var(--dsw-alias-label-primary);
  font: 15px/1.6 var(--dsw-font-family);
}
.selected {
  background: var(--dsw-specific-sidebar-nav-item-hover);
}
.appName {
  font-size: 16px;
  color: inherit;
}
.history {
  overflow: auto;
  margin-top: 24px;
  font-size: 14px;
}
.history {
  flex: 1;
}
.settingsButton {
  width: 100%;
  margin: 12px 0;
  padding: 10px;
}
.settingsShortcut {
  flex-shrink: 0;
  white-space: nowrap;
  font-size: 13px;
}
.history > div,
.bar,
.actions,
.examples {
  display: flex;
  align-items: center;
  border-radius: 10px;
}
.title {
  display: block;
  flex: 1;
  text-align: left;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.bar {
  justify-content: space-between;
  padding: 8px 12px;
  min-height: 52px;
  gap: 12px;
}

.examples {
  margin-top: 18px;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
.examples button {
  font-size: 13px;
  color: #535c70;
  border: 1px solid #e6e8ef;
  border-radius: 20px;
  padding: 6px 12px;
}
.conversation {
  flex-direction: column;
}
.messages {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
}
.footer,
.turn {
  width: 100%;
  max-width: var(--message-list-max-width);
  margin: 0 auto;
  padding: 12px 32px 24px;
}
.bubble {
  margin: 0 0 28px auto;
  width: fit-content;
}
.answer {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 16px;
  line-height: 1.8;
}
.actions {
  margin-top: 8px;
  color: #646b79;
  font-size: 13px;
}
.notice {
  text-align: center;
}
.bar {
  min-height: 69px;
  border-bottom: 1px solid #eee8e5;
  border-radius: 0;
  padding: 0 24px;
  background: #fff;
}
.bar :deep(.chatNav) {
  width: 100%;
  margin: 0;
  height: 68px;
  flex-wrap: nowrap;
}
.frame {
  --dsw-static-blue-500: #e3442f;
  --dsw-static-blue-450: #c63220;
  --dsw-static-blue-50: #fff1ed;
  --dsw-static-neutral-bluish-50: #f8f6f4;
  --dsw-static-neutral-bluish-75: #f2e9e5;
}
.newChat {
  color: #c63220;
  background: #fff;
}
.history .selected {
  color: #c63220;
}
button {
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}
.turn {
  animation: appear 0.25s ease both;
}
.sidebar-enter-active,
.sidebar-leave-active {
  transition:
    width 0.22s ease,
    opacity 0.22s ease,
    transform 0.22s ease;
}
.sidebar-enter-from,
.sidebar-leave-to {
  width: 0;
  opacity: 0;
  transform: translateX(-16px);
  overflow: hidden;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.22s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
@media (max-width: 767px) {
  .sider,
  .shade {
    position: absolute;
    inset: 0;
    z-index: 2;
  }
  .shade {
    background: #0004;
    z-index: 1;
  }
  .examples {
    order: -1;
    margin: auto 0 12px;
    flex-direction: column;
  }
  .welcome {
    padding-bottom: 12px;
    overflow: auto;
  }
  .footer,
  .turn {
    padding: 10px 16px 16px;
  }
  .greeting {
    padding: 18px 0;
  }
}
</style>
