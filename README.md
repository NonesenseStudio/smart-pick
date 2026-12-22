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

使用 `.dev.vars` 时，启动开发服务器前也需要通过 `SMARTPICK_SECRETS` 声明其中要使用的配置项，格式见下方部署示例。

页面的“模型设置”支持浏览器直连服务商的文本对话；保存配置后，仍默认使用服务端选购助手，勾选“使用浏览器直连模型”才切换到直连。直连不执行 Agent 工具，不提供商品查询和加购确认。使用该模式时，浏览器会发送 API Key、商品清单和最近五轮完整对话，需要服务端允许跨域请求。API Key 保存在当前浏览器的 localStorage，可从模型设置删除。

服务端助手在展示模型回答前要求至少一次工具成功执行；模型未调用工具或调用失败时降级到本地演示。模型文本在本轮结束后一次性展示，工具进度仍通过 SSE 发送。工具调用本身不能保证文本中的每项事实正确，应以商品卡片和来源为准。

加购清单只能成功处理一次。重复提交会提示清单已处理并要求查看当前购物车；需要再次加购时，请重新生成清单。该规则同样适用于清空购物车、下单或重置演示数据之后的旧清单。

## 验证与部署

```powershell
pnpm build
pnpm test
```

冒烟测试使用隔离的本地 D1 和本机模拟模型，不依赖实际模型密钥。测试覆盖模型多轮查询及额度降级、商品筛选、对比、固定问题的知识库来源召回、组合预算、访客隔离、并发重试和模拟下单。固定检索案例只评估关键词检索，不代表真实模型回答质量或向量检索效果。迁移测试读取增量 SQL 并检查已有商品和购物车保留。

如需评估真实模型，先按上文配置服务端模型并启动本地服务器，再运行：

```powershell
node eval-agent.mjs http://127.0.0.1:5173
```

该命令只接受本机地址，会发起四次对话，每次对话可能调用模型多次，因此可能产生费用并消耗全站额度。它检查最终是否使用 AI 模式，以及预算、来源、组合和否定加购等结构化结果；模型正文的事实和引用关系仍需人工核对。工具选择和模型输出存在随机性，单次结果不能代表模型的整体能力。

发布到 Cloudflare Workers 时，使用已登录的 cf CLI 和目标账户的 D1。生产请求不会自动建表或填充种子数据，必须先对目标数据库应用全部迁移，再发布或接入流量。已有环境先核对 D1 ID 并备份，再执行远程迁移；首次部署也需要先准备 D1 并应用迁移。本地开发保留首次请求自动初始化，以方便教学。

```powershell
pnpm exec cf auth whoami
# 对已有目标库应用迁移，替换为目标 D1 ID
pnpm exec cf d1 migrations apply <D1数据库ID>
pnpm deploy
```

需要 Workers AI 时，在同一 PowerShell 会话先设置 `$env:SMARTPICK_AI = "1"`。默认不声明外部模型和管理员的可选 Secret，因此没有模型配置时可以直接部署演示模式。

需要外部模型时，在部署前用 `SMARTPICK_SECRETS` 指定本次需要的配置项，再通过未提交到仓库的文件提供对应值。例如，将上文 OpenAI 配置写入本机 `.dev.vars` 后执行：

```powershell
$env:SMARTPICK_SECRETS = "CHAT_API_PROTOCOL,OPENAI_BASE_URL,OPENAI_MODEL,OPENAI_API_KEY"
pnpm exec cf deploy --secrets-file .dev.vars
```

`SMARTPICK_SECRETS` 是逗号分隔的配置项名称，不包含密钥值。每次部署都要声明需要保留的全部可选配置项；只有声明的配置项会从文件上传。Anthropic 配置使用对应的 `ANTHROPIC_BASE_URL`、`ANTHROPIC_MODEL` 和 `ANTHROPIC_API_KEY`。如需设置全站额度或开放商品写入接口，也要将 `ASSISTANT_DAILY_CALLS` 或 `ADMIN_API_TOKEN` 加入列表并提供其值。商品写入接口默认关闭，只有提供匹配的管理员 Bearer 令牌才允许创建商品。

发布后访问 CLI 返回的网址，检查 `/api/health` 并走一遍上方演示。相关命令见 [Cloudflare Vite 插件文档](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/) 和 [Cloudflare CLI 部署文档](https://developers.cloudflare.com/cf/projects/)。

每个 API 响应包含服务端生成的 `X-Request-Id`，选购助手也会把编号保存在浏览器的“查询记录”中，可用于对应服务端请求日志。日志不记录对话正文、Cookie 或密钥；助手响应为流式传输时，HTTP 日志中的耗时不代表完整生成耗时，完整耗时可在查询记录中查看。

## 学习笔记

- [21 天知识点与代码导读](docs/learning/day1-21.md)
- [Day 1–4 补习及已有数据库迁移记录](docs/learning/day1-4.md)
- 聊天基础布局、部分图标和 SSE 解析器来自 [chat-demo-vue](https://github.com/NonesenseStudio/chat-demo-vue/tree/b998fce)，项目保留 [MIT 许可](src/components/chat/LICENSE)。
