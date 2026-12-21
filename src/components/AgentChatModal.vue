<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { Button as AButton, Modal as AModal } from "antdv-next";
import { request } from "../api/request";

type ChatMessage = { role: "user" | "assistant"; content: string };

const open = ref(true);
const input = ref("");
const messages = ref<ChatMessage[]>([]);
const sending = ref(false);
const error = ref("");
const messageList = ref<HTMLElement | null>(null);

watch(
  [messages, sending],
  async () => {
    await nextTick();
    if (messageList.value) {
      messageList.value.scrollTop = messageList.value.scrollHeight;
    }
  },
  { deep: true },
);

async function send() {
  const content = input.value.trim();
  if (!content || sending.value) return;

  const history = messages.value.slice(-20);
  input.value = "";
  error.value = "";
  sending.value = true;
  messages.value.push({ role: "user", content });

  try {
    const reply = await request<string>("/api/agent/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: content, history }),
    });
    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("未收到有效回复，请重试");
    }
    messages.value.push({ role: "assistant", content: reply });
  } catch (cause) {
    messages.value.pop();
    input.value = content;
    error.value = cause instanceof Error ? cause.message : "发送失败，请重试";
  } finally {
    sending.value = false;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void send();
  }
}
</script>

<template>
  <a-modal v-model:open="open" title="智能导购" :footer="null" :width="560">
    <div class="agent-chat">
      <div ref="messageList" class="messages" role="log" aria-live="polite">
        <p v-if="!messages.length" class="empty">告诉我你想买什么。</p>
        <div
          v-for="(item, index) in messages"
          :key="index"
          :class="['message', item.role]"
        >
          <span class="speaker">{{
            item.role === "user" ? "你" : "导购"
          }}</span>
          <div class="bubble">{{ item.content }}</div>
        </div>
        <p v-if="sending" class="pending">正在查询，请稍候…</p>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="composer">
        <textarea
          v-model="input"
          aria-label="输入消息"
          placeholder="输入你想了解的商品"
          :maxlength="500"
          :disabled="sending"
          rows="2"
          @keydown="handleKeydown"
        />
        <a-button
          type="primary"
          :loading="sending"
          :disabled="!input.trim()"
          @click="send"
        >
          发送
        </a-button>
      </div>
    </div>
  </a-modal>
</template>

<style scoped>
.agent-chat {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.messages {
  height: min(48vh, 380px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 8px 4px;
}
.empty,
.pending {
  color: #777;
  margin: 0;
}
.empty {
  margin: auto;
}
.message {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}
.message.user {
  align-items: flex-end;
}
.speaker {
  font-size: 12px;
  color: #777;
}
.bubble {
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(128, 128, 128, 0.12);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.user .bubble {
  background: #d63d29;
  color: #fff;
}
.error {
  color: #d4380d;
  margin: 0;
}
.composer {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}
.composer textarea {
  flex: 1;
  min-width: 0;
  resize: vertical;
  padding: 9px 12px;
  border: 1px solid #aaa;
  border-radius: 8px;
  color: inherit;
  background: transparent;
  font: inherit;
}
</style>
