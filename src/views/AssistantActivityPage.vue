<script setup lang="ts">
import { computed } from "vue";
import { Card as ACard } from "antdv-next";
import { useConversations } from "../stores/conversations";

const store = useConversations();
const activity = computed(() =>
  store.sessions
    .flatMap((session) =>
      session.turns
        .map((turn, index) => ({ ...turn, key: `${session.id}-${index}` }))
        .reverse(),
    )
    .filter((turn) => turn.traces?.length || turn.usage)
    .slice(0, 30),
);
</script>

<template>
  <a-card class="pageCard activity">
    <RouterLink to="/">返回选购助手</RouterLink>
    <h1>查询记录</h1>
    <p v-if="!activity.length">发送选购问题后，可在这里查看查询过程。</p>
    <details v-for="turn in activity" :key="turn.key">
      <summary>{{ turn.question }}</summary>
      <p v-if="turn.requestId">请求编号：{{ turn.requestId }}</p>
      <p v-if="turn.usage">
        {{ turn.mode === "demo" ? "本地演示 · " : "" }}
        模型与向量请求 {{ turn.usage.calls }} 次 · 用时
        {{ turn.usage.duration }} ms
        <span v-if="turn.usage.reportedTurns">
          · 已报告 Token {{ turn.usage.inputTokens }} /
          {{ turn.usage.outputTokens }}（输入 / 输出）</span
        >
        <span v-else-if="turn.usage.calls"> · 服务商未报告 Token</span>
      </p>
      <ul>
        <li v-for="trace in turn.traces" :key="trace.id">
          <strong>{{ trace.name }}</strong> ·
          {{
            trace.state === "done"
              ? "完成"
              : trace.state === "error"
                ? "失败"
                : "未完成"
          }}
          <span v-if="trace.duration !== undefined">
            · {{ trace.duration }} ms</span
          >
          <code v-if="trace.summary">{{ trace.summary }}</code>
        </li>
      </ul>
      <template v-for="(result, index) in turn.attachments" :key="index">
        <dl v-if="result.type === 'sources'">
          <div v-for="source in result.sources" :key="source.id">
            <dt>{{ source.title }}</dt>
            <dd>{{ source.text }}</dd>
          </div>
        </dl>
      </template>
    </details>
  </a-card>
</template>

<style scoped>
details {
  padding: 12px 0;
  border-bottom: 1px solid var(--app-border);
}
summary {
  cursor: pointer;
  overflow-wrap: anywhere;
}
li {
  padding: 5px 0;
}
code {
  display: block;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--app-text-muted);
}
dt {
  font-weight: 600;
}
dd {
  margin: 0 0 10px;
}
</style>
