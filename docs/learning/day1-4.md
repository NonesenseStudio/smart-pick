# 前四天补习：从接口到可复用业务

## Day 1：请求状态

`src/stores/shop.ts` 为健康检查、分类、商品和购物车分别记录加载和错误。`Promise.all` 并发请求，单个失败不会阻止其他请求。商品搜索延迟 250 毫秒并忽略过期响应；搜索失败时不显示空商品提示。

## Day 2：HTTP 与中间件

`GET /api/products/1001` 读取路径参数；非法 ID 返回 400，不存在返回 404。列表接口支持 `keyword`、`categoryId`、`minPrice` 和 `maxPrice`，前端使用 `URLSearchParams` 构造查询。试试 `/api/products?minPrice=3000&maxPrice=6000` 和反向价格范围。

入口的全局中间件在 `await next()` 前记时，在其后记录方法、路径、状态码及耗时，不记录查询字符串、Cookie 或请求体。购物车访客中间件仅作用于该子路由。

## Day 3：迁移和数据保留

`migrations/0001_initial.sql` 是兼容旧表的基线，`0002_product_brand.sql` 用 ALTER TABLE 增加可空的品牌字段。运行 `node migration-check.mjs`，在内存数据库模拟旧表，检查已有商品保留。迁移框架记录每个文件，只执行一次；不要手动重复执行增量 ALTER。

项目仍保留首次请求初始化作为过渡兼容方式；目前应用不读取或写入 brand，迁移文件不会自动执行。执行迁移前先备份目标数据库，并确认 ID 与环境；本地与远程数据库各有独立数据及迁移记录。将下面的 ID 替换为目标 D1 数据库 ID：

```powershell
pnpm exec cf d1 migrations apply <数据库ID> --local
# 确认备份、目标及迁移内容后，才对远程执行：
pnpm exec cf d1 migrations apply <数据库ID>
```

现有项目的本地运行时数据位于 `.cloudflare/state`；执行前确认 CLI 的本地持久化目录及数据库 ID 与应用绑定一致。完成实际环境迁移并验证后，可在后续改造中移除请求时建表与种子逻辑，再把 brand 纳入应用 schema。不要直接删除初始化逻辑，否则新环境启动后没有表。

## Day 4：路由与服务

`server/routes` 负责 HTTP 输入、校验和响应；`server/services` 负责商品搜索、详情、创建及购物车操作，后续 Agent 工具可直接调用服务。购物车更新保留单条 SQL 的库存条件及 UPSERT，避免把检查与写入拆成竞争条件。

执行 `pnpm build` 和 `node smoke.mjs`。尝试说明路由为何返回 400/404，以及工具直接调用服务为何无需构造 HTTP 请求。当前商品写接口尚无管理员认证，公开部署前必须补齐。

本项目本地 D1 已应用以上两次迁移，并通过迁移前后的商品及购物车逐行比对；迁移前备份保存在 `.cloudflare/backups/d1-before-day3-migration.sqlite`。由于当前环境的 Cloudflare CLI 本地运行器无法访问系统配置目录，这次使用 SQLite 事务直接迁移本地 D1 的持久化文件，并写入兼容 CLI 的 `d1_migrations` 记录。远程数据库需要单独迁移，本次未登录 Cloudflare，未修改远程数据。
