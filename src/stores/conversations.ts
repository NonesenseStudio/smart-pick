import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { AssistantAttachment, AssistantEvent } from "../../shared/types";

export type Trace = Extract<AssistantEvent, { type: "trace" }>;
export type Usage = Extract<AssistantEvent, { type: "usage" }>;
export type Turn = {
  question: string;
  reply: string;
  state: "pending" | "done" | "error" | "stopped";
  mode?: "ai" | "demo";
  requestId?: string;
  attachments?: AssistantAttachment[];
  traces?: Trace[];
  usage?: Usage;
  error?: string;
};
type Session = { id: string; turns: Turn[] };
const storageKey = "smartpick.chats.v1";

export const useConversations = defineStore("conversations", () => {
  const storageError = ref("");
  const sessions = ref<Session[]>([]);
  const active = ref("");
  const current = computed(() =>
    sessions.value.find((s) => s.id === active.value),
  );
  try {
    const saved: Session[] = JSON.parse(
      localStorage.getItem(storageKey) || "[]",
    );
    sessions.value = saved.filter(
      (s) =>
        typeof s?.id === "string" &&
        Array.isArray(s.turns) &&
        s.turns.every(
          (t) => typeof t?.question === "string" && typeof t.reply === "string",
        ),
    );
    for (const session of sessions.value) {
      for (const turn of session.turns) {
        if (turn.state === "pending") turn.state = "stopped";
      }
    }
  } catch {
    storageError.value = "无法读取本机对话";
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(sessions.value));
      storageError.value = "";
    } catch {
      storageError.value = "无法保存对话，请检查浏览器存储空间";
    }
  }

  function start() {
    const id = crypto.randomUUID();
    sessions.value.unshift({ id, turns: [] });
    active.value = id;
  }
  function remove(id: string) {
    if (active.value === id) active.value = "";
    sessions.value = sessions.value.filter((s) => s.id !== id);
    save();
  }
  return { sessions, active, current, storageError, start, remove, save };
});
