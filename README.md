# SmartPick 智能数码导购

SmartPick 把对话、商品对比、售后知识库、预算组合和模拟下单放在一个 Vue 3 + Hono 应用中。Cloudflare Workers 托管页面和 API，D1 保存示例商品与每位访客的购物车、偏好和模拟订单。

## 本地运行

使用 Node 24 和 pnpm。

```powershell
pnpm install
pnpm dev
```

打开终端显示的地址。没有模型配置时自动进入本地演示。已配置模型时，可以勾选输入框下方的“使用本地演示”，以固定规则和同一份商城数据复现以下流程。

| 在选购助手中输入                        | 可以观察到的结果                   |
| --------------------------------------- | ---------------------------------- |
| 6000 元以内有哪些适合前端开发的笔记本？ | 现货名单与商品详情入口             |
| 对比第一款和第二款                      | 最近一轮商品的价格、库存和参数对比 |
| 把第一款加入购物车                      | 加购清单，点击确认后购物车数量刷新 |
| 拆封后可以退货吗？                      | 带政策条款来源的回答               |
| 8000 元搭配笔记本、显示器和无线鼠标     | 三个分类各选一件，程序核算合计金额 |

从购物车选择“模拟下单”，核对商品和合计再确认。“重置演示数据”清空当前访客的购物车、模拟订单与选购偏好。模型额度按 UTC 日期计算。聊天侧栏可管理历史对话、选购偏好和查询记录。

## 模型配置

正式选购助手通过 `POST /api/assistant` 调用部署端模型。可选 Workers AI、OpenAI 或 Anthropic 兼容接口。OpenAI 和 Anthropic 适配器支持流式文本与工具参数组装。Workers AI 适配器逐轮返回查询事件并发送最终文本。

在 PowerShell 启用 Cloudflare 模型及中英文向量检索。开发模式使用登录账户的 Workers AI 额度。

```powershell
$env:SMARTPICK_AI = "1"
pnpm dev
```

或将以下任一服务商的配置写入本机 `.dev.vars`，随后重启开发服务器。

```dotenv
CHAT_API_PROTOCOL=openai
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
OPENAI_API_KEY=填写本机密钥
```

```dotenv
CHAT_API_PROTOCOL=anthropic
ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
ANTHROPIC_MODEL=填写服务商模型ID
ANTHROPIC_API_KEY=填写本机密钥
```

兼容接口地址应含服务商要求的版本路径。OpenAI 使用 `/chat/completions`，Anthropic 使用 `/messages`，程序会拼接该路径。服务端密钥使用 Worker Secret。模型缺失或达到额度时，正式助手进入本地演示。可以通过 `ASSISTANT_DAILY_CALLS` 调整全站每天允许的模型与向量调用次数，默认为 80，设为 0 时关闭服务端模型调用。单访客每天最多启动 10 次 AI 对话。实际价格与免费额度由所用服务商决定。

页面的“模型设置”继续支持浏览器直连服务商的文本对话。使用该模式时，浏览器会发送 API Key、商品清单和最近五轮完整对话，需要服务端允许跨域请求。API Key 保存在当前浏览器的 localStorage，可从模型设置删除。

## 验证与部署

```powershell
pnpm build
pnpm test
```

冒烟测试使用隔离的本地 D1 和本机模拟模型，不依赖实际模型密钥。测试覆盖模型多轮查询及额度降级、商品筛选、对比、知识库来源、组合预算、访客隔离、并发重试和模拟下单。迁移测试读取增量 SQL 并检查已有商品和购物车保留。

发布到 Cloudflare Workers 时，使用已登录的 cf CLI 和目标账户的 D1。已有环境先核对 D1 ID，再执行远程迁移。首次发布时可以指定已有 D1 的 ID，或由 `cf deploy` 为配置中的 D1 分配资源后，再对该资源登记迁移。

```powershell
pnpm exec cf auth whoami
# 对已有目标库应用迁移，替换为目标 D1 ID
pnpm exec cf d1 migrations apply <D1数据库ID>
pnpm deploy
```

需要 Workers AI 时，在同一 PowerShell 会话先设置 `$env:SMARTPICK_AI = "1"`。需要外部模型时，将模型配置添加为 Worker Secrets，或用 `cf deploy --secrets-file` 传入本机保存的部署配置。默认封闭商品写入接口，只有设置 `ADMIN_API_TOKEN` 并提供匹配的 Bearer 请求头才允许创建商品。发布后访问 CLI 返回的网址，检查 `/api/health` 并走一遍上方演示。相关命令见 [Cloudflare Vite 插件文档](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/) 和 [Cloudflare CLI 部署文档](https://developers.cloudflare.com/cf/projects/)。

## 学习笔记

- [21 天知识点与代码导读](docs/learning/day1-21.md)
- [Day 1–4 补习及已有数据库迁移记录](docs/learning/day1-4.md)
- 聊天基础布局、部分图标和 SSE 解析器来自 [chat-demo-vue](https://github.com/NonesenseStudio/chat-demo-vue/tree/b998fce)，项目保留 [MIT 许可](src/components/chat/LICENSE)。
