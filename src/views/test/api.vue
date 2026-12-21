<script setup lang="ts">
import { ref } from "vue";

const method = ref("POST");
const url = ref("/api/agent/test");
const headers = ref('{\n  "Content-Type": "application/json"\n}');
const body = ref('{\n  "message": "帮我推荐一款手机"\n}');
const loading = ref(false);
const error = ref("");
const response = ref<{
  status: number;
  statusText: string;
  duration: number;
  headers: string;
  body: string;
} | null>(null);

async function sendRequest() {
  error.value = "";
  response.value = null;
  let requestHeaders: Headers;
  try {
    const parsed: unknown = JSON.parse(headers.value || "{}");
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      Object.values(parsed).some((value) => typeof value !== "string")
    ) {
      throw new Error();
    }
    requestHeaders = new Headers(parsed as Record<string, string>);
  } catch {
    error.value = "请求头必须是键和值均为字符串的 JSON 对象。";
    return;
  }
  if (!url.value.trim()) {
    error.value = "请输入请求地址。";
    return;
  }
  loading.value = true;
  const started = performance.now();
  try {
    const result = await fetch(url.value.trim(), {
      method: method.value,
      headers: requestHeaders,
      ...(method.value !== "GET" && method.value !== "HEAD"
        ? { body: body.value || undefined }
        : {}),
    });
    const text = await result.text();
    let formatted = text;
    try {
      formatted = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      /* 保留非 JSON 响应 */
    }
    response.value = {
      status: result.status,
      statusText: result.statusText,
      duration: Math.round(performance.now() - started),
      headers: Array.from(result.headers.entries())
        .map(([key, value]) => `${key}: ${value}`)
        .join("\n"),
      body: formatted,
    };
  } catch (reason) {
    error.value =
      reason instanceof Error
        ? `请求失败：${reason.message}`
        : "请求失败，请检查地址和网络连接。";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="api-debug">
    <div class="heading">
      <div>
        <h1>API 调试</h1>
        <p>发送请求并查看接口响应</p>
      </div>
      <router-link to="/">返回首页</router-link>
    </div>
    <form class="request-panel" @submit.prevent="sendRequest">
      <div class="request-line">
        <label class="method"
          ><span>请求方法</span
          ><select v-model="method">
            <option
              v-for="item in ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']"
              :key="item"
            >
              {{ item }}
            </option>
          </select></label
        >
        <label class="address"
          ><span>请求地址</span
          ><input v-model="url" spellcheck="false" placeholder="/api/health"
        /></label>
        <button type="submit" :disabled="loading">
          {{ loading ? "发送中…" : "发送请求" }}
        </button>
      </div>
      <div class="editors">
        <label
          ><span>请求头 <small>JSON 格式</small></span
          ><textarea v-model="headers" spellcheck="false" />
        </label>
        <label
          ><span
            >请求体
            <small v-if="method === 'GET' || method === 'HEAD'"
              >此方法不发送请求体</small
            ></span
          ><textarea
            v-model="body"
            :disabled="method === 'GET' || method === 'HEAD'"
            spellcheck="false"
          />
        </label>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <div class="response-panel" aria-live="polite">
      <div class="response-heading">
        <h2>响应</h2>
        <div v-if="response" class="response-meta">
          <span :class="response.status < 400 ? 'success' : 'failure'"
            >{{ response.status }} {{ response.statusText }}</span
          ><span>{{ response.duration }} ms</span>
        </div>
      </div>
      <template v-if="response"
        ><h3>响应体</h3>
        <pre>{{ response.body || "响应体为空" }}</pre>
        <details>
          <summary>响应头</summary>
          <pre>{{ response.headers || "无可读取的响应头" }}</pre>
        </details></template
      >
      <p v-else class="empty">发送请求后，响应结果将显示在这里。</p>
    </div>
  </main>
</template>

<style scoped>
.api-debug {
  max-width: 1040px;
  margin: 48px auto;
  padding: 0 4px 48px;
  color: var(--app-text);
}
.heading,
.response-heading,
.response-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.heading {
  margin-bottom: 28px;
}
h1 {
  margin: 0;
  font-size: 30px;
  letter-spacing: 0;
}
.heading p {
  margin: 4px 0 0;
  color: var(--app-text-muted);
}
a {
  color: var(--theme-color);
  white-space: nowrap;
}
.request-panel,
.response-panel {
  padding: 24px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: 16px;
}
.response-panel {
  margin-top: 18px;
  min-height: 220px;
}
.request-line {
  display: flex;
  gap: 12px;
  align-items: end;
}
label {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  font-weight: 600;
}
label span {
  font-size: 13px;
}
small {
  display: inline;
  margin-left: 5px;
  color: var(--app-text-muted);
  font-weight: 400;
}
.address {
  flex: 1;
}
input,
select,
textarea {
  width: 100%;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-background);
  color: var(--app-text);
  font: inherit;
  outline-color: var(--theme-color);
}
input,
select {
  height: 42px;
  padding: 0 12px;
}
select {
  min-width: 110px;
}
button {
  height: 42px;
  padding: 0 20px;
  border: 0;
  border-radius: 8px;
  background: var(--theme-color);
  color: white;
  font: inherit;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
button:disabled {
  opacity: 0.6;
  cursor: wait;
}
.editors {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 24px;
}
textarea,
pre {
  font:
    13px/1.6 ui-monospace,
    SFMono-Regular,
    Consolas,
    monospace;
}
textarea {
  min-height: 180px;
  padding: 12px;
  resize: vertical;
}
textarea:disabled {
  opacity: 0.5;
}
h2 {
  margin: 0;
  font-size: 18px;
}
h3 {
  margin: 24px 0 8px;
  font-size: 13px;
}
.response-meta {
  justify-content: flex-end;
  color: var(--app-text-muted);
  font-size: 13px;
}
.success {
  color: #268354;
}
.failure,
.error {
  color: #cf4439;
}
.error {
  margin: 16px 0 0;
}
.empty {
  margin: 60px 0;
  text-align: center;
  color: var(--app-text-muted);
}
pre {
  margin: 0;
  padding: 14px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border-radius: 8px;
  background: var(--app-background);
}
details {
  margin-top: 18px;
}
summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}
details pre {
  margin-top: 10px;
}
@media (max-width: 600px) {
  .api-debug {
    margin-top: 24px;
  }
  .request-panel,
  .response-panel {
    padding: 18px;
  }
  .request-line {
    flex-wrap: wrap;
  }
  .method {
    width: 100px;
  }
  .address {
    flex: 1 1 calc(100% - 112px);
  }
  .request-line button {
    width: 100%;
  }
  .editors {
    grid-template-columns: 1fr;
  }
}
</style>
