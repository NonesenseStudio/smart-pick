<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, ref } from "vue";
import { Button as AButton, Modal as AModal, message } from "antdv-next";
import { Bubble, Conversations, Actions } from "@antdv-next/x";
import type { ConversationItemType, ItemType } from "@antdv-next/x";
import { ReloadOutlined } from "@antdv-next/icons";
import { chat } from "../api/chat";
import ChatSettings from "./chat/ChatSettings.vue";
import BrandLogo from "./BrandLogo.vue";
import ChatInputField from "./chat/ChatInputField.vue";
import Panel from "./chat/IconPanelLeftOutline16.vue";
import Plus from "./chat/IconNewChatOutline20.vue";
import { loadSettings, type ApiSettings } from "../api/settings";

type ColorTheme = "light" | "dark" | "system";
const props = defineProps<{ ai?: boolean; colorTheme: ColorTheme }>();
const emit = defineEmits<{ "update:color-theme": [value: ColorTheme] }>();
const settings = ref<ApiSettings | null>(loadSettings());
const settingsDialog = ref<InstanceType<typeof ChatSettings>>();
type Turn = {
  question: string;
  reply: string;
  state: "pending" | "done" | "error" | "stopped";
};
type Session = { id: string; turns: Turn[] };
const storageKey = "smartpick.chats.v1";
const [messageApi, ContextHolder] = message.useMessage();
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
    void nextTick(() => {
      messageApi.error("无法读取本机对话");
    });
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
    messageApi.error("无法保存对话，请检查浏览器存储空间");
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
onBeforeUnmount(() => controller.value?.abort());

function turnActions(turn: Turn, i: number): ItemType[] {
  const items: ItemType[] = [];
  if (turn.reply)
    items.push({
      key: "copy",
      actionRender: () => h(Actions.Copy, { text: turn.reply }),
    });
  if (!controller.value && i === current.value!.turns.length - 1)
    items.push({
      key: "retry",
      label: turn.state === "done" ? "重新生成" : "重试",
      icon: h(ReloadOutlined),
      onItemClick: () => send(turn.question, true),
    });
  return items;
}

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
    <ContextHolder />
    <Transition name="fade"
      ><div v-if="open" class="shade" @click="open = false"></div
    ></Transition>
    <Transition name="sidebar"
      ><aside v-if="open" class="sider">
        <div class="top">
          <BrandLogo />
          <a-button type="text" aria-label="收起侧栏" @click="open = false"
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
        <a-button
          type="text"
          class="settingsButton"
          @click="settingsDialog?.editSettings()"
          >{{ $t("settings") }}</a-button
        >
      </aside></Transition
    >
    <div class="main">
      <div class="bar" :class="{ sidebarOpen: open }">
        <a-button
          v-if="!open"
          type="text"
          aria-label="展开侧栏"
          @click="open = true"
          ><Panel
        /></a-button>
        <slot />
      </div>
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
              <Actions
                v-if="
                  turn.reply || (!controller && i === current.turns.length - 1)
                "
                class="actions"
                :items="turnActions(turn, i)"
              />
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
              <a-button v-for="q in examples" :key="q" @click="send(q)">
                {{ q }}
              </a-button>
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
    <ChatSettings
      ref="settingsDialog"
      v-model:settings="settings"
      :color-theme="props.colorTheme"
      @update:color-theme="emit('update:color-theme', $event)"
    />
  </div>
</template>

<style scoped src="./chat/layout.css"></style>
<style scoped>
.frame {
  --message-list-max-width: 840px;
  color: var(--dsw-alias-label-primary);
  font: 15px/1.6 var(--dsw-font-family);
}
.frame {
  --dsw-static-neutral-bluish-00: var(--app-surface);
  --dsw-static-neutral-bluish-1000: var(--app-text);
  --dsw-static-neutral-bluish-600: var(--app-text-muted);
  --dsw-alias-border-l1: var(--app-border);
  --dsw-specific-bubble: var(--app-bubble);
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
  color: var(--app-text-muted);
  border: 1px solid var(--app-border);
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
.bar {
  min-height: 69px;
  border-bottom: 1px solid var(--app-border);
  border-radius: 0;
  padding: 0 24px;
  background: var(--app-surface);
}
.bar :deep(.pageHeader) {
  flex: 1;
  min-width: 0;
  border: 0;
}
.bar.sidebarOpen :deep(.brand) {
  display: none;
}
.bar.sidebarOpen :deep(nav button:first-of-type) {
  margin-left: auto;
}
.bar :deep(nav) {
  width: 100%;
}
.bar :deep(.chatNav) {
  width: 100%;
  margin: 0;
  height: 68px;
  flex-wrap: nowrap;
}
.frame {
  --dsw-static-blue-500: var(--theme-color);
  --dsw-static-blue-450: var(--theme-color);
  --dsw-static-blue-50: var(--app-bubble);
  --dsw-static-neutral-bluish-50: var(--app-sidebar);
  --dsw-static-neutral-bluish-75: var(--app-hover);
}
.newChat {
  color: var(--theme-color);
  background: var(--app-surface);
}
.history .selected {
  color: var(--theme-color);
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
  .bar {
    gap: 4px;
    padding: 0 8px;
  }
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
