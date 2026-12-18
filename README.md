# SmartPick · 选购助手

使用 Node 24 和 pnpm。运行 `pnpm install`、`pnpm dev` 后打开终端显示的地址。首次访问商品接口时会在本地 D1 建表并写入三件示例商品。未配置模型时，助手只按本次输入的预算和分类筛选现货。开发服务器可能提示缺少模型配置项，本地筛选仍可使用。

## 在页面配置模型

在聊天页面点击“模型设置”，选择 OpenAI 或 Anthropic 兼容协议，填写服务商的接口地址、模型名称和 API Key 后保存。地址包含服务商要求的版本路径，末尾不包含 `/chat/completions` 或 `/messages`。无需鉴权的本地服务可以留空 API Key。

配置和 API Key 保存在当前浏览器的 localStorage 中，同一浏览器的其他使用者以及同源脚本可能读取这些信息。聊天时浏览器会直接向服务商发送密钥、商品清单和最近五轮完整对话，服务商需要允许浏览器跨域请求。可以在模型设置中清除配置。

未保存页面配置时仍可使用原有服务端配置或本地筛选。以下环境变量用于服务端配置。

## 服务端 OpenAI 兼容配置

```dotenv
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
OPENAI_API_KEY=替换为自己的密钥
```

地址应包含服务商要求的版本路径，末尾省略 `/chat/completions`。无需鉴权的本地服务可留空密钥。部署时在 Worker 中设置同名 Secret。不要把密钥写入前端或提交到仓库。服务端会将现货清单和最近五轮完整对话连同当前问题发送到所选服务，可能产生费用。公开部署前请加上鉴权和调用限额，商品写入接口也需要管理员权限。

## 服务端 Anthropic 兼容配置

在 `.dev.vars` 中填写以下配置，模型名称按服务商提供的 ID 填写，然后重启开发服务器。

```dotenv
CHAT_API_PROTOCOL=anthropic
ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
ANTHROPIC_MODEL=服务商提供的模型ID
ANTHROPIC_API_KEY=替换为自己的密钥
```

地址需包含服务商要求的版本路径，末尾省略 `/messages`。服务端使用 `x-api-key` 和 `anthropic-version` 请求头。设置 `CHAT_API_PROTOCOL=openai` 可切回 OpenAI 兼容接口。不设置协议时，有 OpenAI 配置则优先使用 OpenAI，否则使用 Anthropic 配置。两种协议支持文本对话和流式回复。

- [聊天页面](src/components/Chat.vue) 移植自 [chat-demo-vue](https://github.com/NonesenseStudio/chat-demo-vue/tree/b998fce) 的布局、输入框、侧栏样式、图标和 SSE 解析器，保留 [MIT 许可](src/components/chat/LICENSE)。历史对话保存在当前浏览器，可从侧栏删除。按 Enter 发送，Shift+Enter 换行。
- [前端请求](src/api/chat.ts) 使用页面配置时直接调用服务商，否则通过 `POST /api/chat/completions` 发送文本消息，每次提问最多 500 个字符。支持 SSE 增量输出和普通 JSON 回复。停止或失败的轮次不进入下一次请求。
- [服务端](server/chat.ts) 添加导购规则和现货信息，用 Bearer 认证调用 OpenAI Chat Completions。已配置兼容服务时优先使用该服务。原 `POST /api/chat` 单轮接口仍保留供旧客户端使用。
- 运行 `pnpm build` 做类型检查和生产构建。未配置模型且关闭 SMARTPICK_AI 时运行 `node smoke.mjs`，可验证商品、购物车、本地筛选和模拟的流式协议。

## 可选的 Workers AI 单轮模式

关闭 OpenAI 配置后，可保留原有 Cloudflare 模式。

仅在允许将开发代理所需配置、问题及示例商品发送到 Cloudflare 并使用账户推理额度时启用。停止原来的开发进程，在已登录 cf 的 PowerShell 中执行以下命令。

```powershell
$env:SMARTPICK_AI="1"
pnpm dev
```

恢复本地筛选时执行 `$env:SMARTPICK_AI="0"` 并重启。
