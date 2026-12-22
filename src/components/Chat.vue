<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, ref } from "vue";
import { storeToRefs } from "pinia";
import {
  Button as AButton,
  Modal as AModal,
  Dropdown as ADropdown,
} from "antdv-next";
import { Bubble, Conversations, Actions } from "@antdv-next/x";
import type { ConversationItemType, ItemType } from "@antdv-next/x";
import { DownOutlined, ReloadOutlined } from "@antdv-next/icons";
import { chat } from "../api/chat";
import { getProducts } from "../api/product";
import { assistant } from "../api/assistant";
import { useConversations, type Turn } from "../stores/conversations";
import { useShopStore } from "../stores/shop";
import type { AssistantEvent } from "../../shared/types";
import ChatSettings from "./chat/ChatSettings.vue";
import AssistantResults from "./chat/AssistantResults.vue";
import ChatMarkdown from "./chat/ChatMarkdown.vue";
import ShoppingPreferences from "./chat/ShoppingPreferences.vue";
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
const conversations = useConversations();
const { sessions, active, current, storageError } = storeToRefs(conversations);
const shop = useShopStore();
const preferencesOpen = ref(false);
const demo = ref(false);
const directModel = ref(false);
const chatMode = computed({
  get: () =>
    demo.value
      ? "demo"
      : settings.value && directModel.value
        ? "direct"
        : "default",
  set: (value: string) => {
    demo.value = value === "demo";
    directModel.value = value === "direct";
  },
});
const chatModeOptions = computed(() => [
  { key: "default", label: "默认模式" },
  { key: "demo", label: "本地演示" },
  ...(settings.value ? [{ key: "direct", label: "模型直连" }] : []),
]);
const cartCount = computed(() => shop.count);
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
  "6000 元以内有哪些适合前端开发的笔记本？",
  "8000 元搭配笔记本、显示器和无线鼠标",
  "拆封后可以退货吗？",
];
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
  conversations.remove(id);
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
    conversations.start();
    if (mobile.matches) open.value = false;
  }
  const turns = current.value!.turns;
  if (retry) turns.pop();
  const completed = turns.filter((t) => t.state === "done").slice(-5);
  const messages = completed.flatMap((t) => [
    { role: "user" as const, content: t.question },
    { role: "assistant" as const, content: t.reply.slice(0, 4000) },
  ]);
  const context = [...completed]
    .reverse()
    .flatMap((t) =>
      [...(t.attachments ?? [])]
        .reverse()
        .filter((a) => "products" in a && a.products.length),
    )
    .find((a) => "products" in a);
  const previousIds = context?.products.map((p) => p.id).slice(0, 20) ?? [];
  turns.push({ question, reply: "", state: "pending" });
  const turn = turns.at(-1)!;
  const request = new AbortController();
  controller.value = request;
  scroll();
  try {
    await shop.ensureCart();
    request.signal.throwIfAborted();
    const history = [...messages, { role: "user" as const, content: question }];
    const stream =
      settings.value && directModel.value && !demo.value
        ? textEvents(chat(history, request.signal, settings.value))
        : assistant(history, previousIds, request.signal, demo.value);
    for await (const part of stream) {
      const el = list.value;
      const follow =
        !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (part.type === "request") turn.requestId = part.id;
      else if (part.type === "text") turn.reply += part.text;
      else if (part.type === "clear_text") turn.reply = "";
      else if (part.type === "trace") {
        turn.traces ??= [];
        const index = turn.traces.findIndex((entry) => entry.id === part.id);
        if (index === -1) turn.traces.push(part);
        else turn.traces[index] = part;
      } else if (part.type === "mode") {
        if (turn.mode !== part.mode) {
          turn.attachments = [];
          turn.reply = "";
        }
        turn.mode = part.mode;
      } else if (part.type === "usage") turn.usage = part;
      else if (part.type !== "done" && part.type !== "error") {
        (turn.attachments ??= []).push(part);
      }
      if (follow) scroll();
    }
    if (!turn.reply.trim()) throw new Error("回复为空，请重试");
    if (settings.value && directModel.value && !demo.value) {
      try {
        const products = await getProducts();
        request.signal.throwIfAborted();
        const matches = products.filter((product) =>
          turn.reply.includes(product.name),
        );
        if (matches.length)
          (turn.attachments ??= []).push({
            type: "products",
            products: matches.map((product) => ({ ...product, specs: {} })),
          });
      } catch (error) {
        if (request.signal.aborted) throw error;
      }
    }
    turn.state = "done";
  } catch (reason) {
    turn.state = request.signal.aborted ? "stopped" : "error";
    if (turn.state === "error")
      turn.error =
        reason instanceof Error ? reason.message : "回复失败，请重试";
  } finally {
    controller.value = undefined;
    conversations.save();
  }
}

async function* textEvents(
  stream: AsyncIterable<string>,
): AsyncGenerator<AssistantEvent> {
  for await (const text of stream) yield { type: "text", text };
}
</script>

<template>
  <div class="frame" @keydown.esc="open = false">
    <Transition name="fade">
      <div v-if="open" class="shade" @click="open = false"></div>
    </Transition>
    <Transition name="sidebar">
      <aside v-if="open" class="sider">
        <div class="top">
          <BrandLogo />
          <a-button type="text" aria-label="收起侧栏" @click="open = false">
            <Panel />
          </a-button>
        </div>
        <a-button class="newChat" @click="select('')">
          <Plus />
          开启新对话
        </a-button>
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
        <RouterLink class="sidebarLink" to="/assistant/activity">
          查询记录
        </RouterLink>
        <button
          class="sidebarLink"
          type="button"
          @click="preferencesOpen = true"
        >
          选购偏好
        </button>
        <a-button
          type="text"
          class="settingsButton"
          @click="settingsDialog?.editSettings()"
        >
          {{ $t("settings") }}
        </a-button>
      </aside>
    </Transition>
    <div class="main">
      <div class="bar" :class="{ sidebarOpen: open }">
        <a-button
          v-if="!open"
          type="text"
          aria-label="展开侧栏"
          @click="open = true"
        >
          <Panel />
        </a-button>
        <slot />
      </div>
      <div class="content">
        <div class="container" :class="{ conversation: current }">
          <div v-if="current" ref="list" class="messages" role="log">
            <div v-for="(turn, i) in current.turns" :key="i" class="turn">
              <Bubble :content="turn.question" placement="end" />
              <p v-if="turn.mode === 'demo'" class="mode">本地演示</p>
              <ChatMarkdown v-if="turn.reply" :text="turn.reply" />
              <template
                v-for="(result, index) in turn.attachments"
                :key="index"
              >
                <AssistantResults
                  v-if="
                    turn.state === 'done' ||
                    !['cart_proposal', 'preferences'].includes(result.type)
                  "
                  :result="result"
                />
              </template>
              <span v-if="turn.state === 'pending' && !turn.reply">
                {{
                  turn.traces?.find((trace) => trace.state === "running")
                    ?.name || "正在处理选购需求"
                }}…</span
              >
              <span v-if="turn.state === 'error'" role="alert">
                {{ turn.error || "回复失败，请重试" }}
              </span>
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
            <p v-if="storageError" role="alert">{{ storageError }}</p>
            <ChatInputField
              :key="active"
              :home="!current"
              :pending="!!controller"
              :ai="!!settings || props.ai"
              @send="send"
              @stop="controller?.abort()"
            >
              <template #footer>
                <div class="chatControls">
                  <a-dropdown
                    v-if="settings || props.ai"
                    :disabled="!!controller"
                    :trigger="['click']"
                    :menu="{
                      items: chatModeOptions,
                      selectable: true,
                      selectedKeys: [chatMode],
                      onClick: ({ key }) => (chatMode = String(key)),
                    }"
                  >
                    <a-button :disabled="!!controller" aria-label="对话模式">
                      {{
                        chatModeOptions.find(
                          (option) => option.key === chatMode,
                        )?.label
                      }}
                      <DownOutlined />
                    </a-button>
                  </a-dropdown>
                  <RouterLink to="/cart">
                    购物车{{ cartCount ? `（${cartCount} 件）` : "" }}
                  </RouterLink>
                </div>
              </template>
            </ChatInputField>
            <p class="disclaimer">
              AI 生成结果仅供参考，请勿输入个人隐私信息。
            </p>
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
    <ShoppingPreferences
      v-if="preferencesOpen"
      @close="preferencesOpen = false"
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
  padding-inline: 0;
  font-size: 14px;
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
.disclaimer {
  margin: 8px 0 0;
  color: var(--app-text-muted);
  font-size: 12px;
  text-align: center;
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
.mode,
.chatControls {
  font-size: 12px;
  color: var(--app-text-muted);
}
.chatControls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  justify-content: flex-start;
  width: 100%;
}
.chatControls a {
  margin-left: auto;
  color: inherit;
  text-decoration: underline;
}
.sidebarLink {
  display: block;
  font: inherit;
  text-align: left;
  color: inherit;
  border: 0;
  background: none;
  padding: 8px 10px;
  cursor: pointer;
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
