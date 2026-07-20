# 资产与消费项目指南

## 1. 产品边界

这是单用户、人民币、中文、移动端优先的轻量财务记录网站。第一版不做复式记账、账户余额自动推算、负债、信用卡账单、转账、投资组合、家庭多人账本或周期账单。

响应式网站是唯一代码基线。`manifest.webmanifest` 提供添加到主屏幕的基础，但当前不是微信小程序或原生 App。

## 2. 代码结构

| 路径 | 职责 |
|---|---|
| `src/App.tsx` | 应用壳、桌面侧栏、手机底栏和消息提示 |
| `src/pages/RecordPage.tsx` | 快速输入、每日汇总和流水增删改 |
| `src/pages/TrendPage.tsx` | 周/月统计、轻量图表和月预算 |
| `src/pages/AssetPage.tsx` | 资产快照及账户明细 |
| `src/pages/ReviewPage.tsx` | AI 复盘历史和数据导出 |
| `src/pages/SettingsPage.tsx` | DeepSeek Key 和安全说明 |
| `src/components/` | 通用弹窗和流水表单 |
| `src/lib/domain.ts` | 类别、金额、日期和快速解析规则 |
| `src/api.ts` | 前端 API 客户端 |
| `worker/index.ts` | Hono 路由、身份、D1、统计、AI 与导出 |
| `worker/schemas.ts` | Zod 输入 Schema |
| `worker/lib/data.ts` | D1 映射和统一统计口径 |
| `worker/lib/crypto.ts` | AES-GCM 与 SHA-256 |
| `migrations/0001_initial.sql` | 六张初始表和索引 |

## 3. 数据表

- `transactions`：收入和支出明细；金额为正整数分。
- `daily_totals`：手工当日实际支出；主键 `(user_id,date)`。
- `asset_snapshots`：资产快照；`UNIQUE(user_id,date)`。
- `monthly_budgets`：三类月预算；主键 `(user_id,month)`。
- `user_secrets`：第三方 Key 密文。
- `ai_reviews`：复盘文本、模型、范围与源数据哈希。

所有业务表都包含或关联 `user_id`。已部署后不得改写已有迁移，应新增编号迁移。

## 4. API

| 方法与路径 | 用途 |
|---|---|
| `GET /api/health` | 健康检查 |
| `GET /api/day?date=` | 首页单日聚合与当月预算简报 |
| `GET/POST /api/transactions` | 查询或新增流水 |
| `PUT/DELETE /api/transactions/:id` | 编辑或删除流水 |
| `GET/PUT/DELETE /api/daily-total` | 每日实际总额 |
| `GET/PUT /api/budgets` | 月预算 |
| `GET/POST /api/assets` | 查询或新增资产快照 |
| `PUT/DELETE /api/assets/:id` | 编辑或删除资产快照 |
| `GET /api/stats?start=&end=` | 统一周期统计和上期对比 |
| `GET/PUT/DELETE /api/settings/deepseek` | Key 状态、验证保存和删除 |
| `POST /api/ai/review` | 生成或复用 AI 复盘 |
| `GET /api/ai/reviews` | 历史复盘 |
| `GET /api/export` | 日期范围或全部数据导出 |

流水写入和每日总额写入都会校验二者一致性。创建或编辑一笔支出后，如果明细总和将超过已保存的实际总额，API 返回 `409`。

## 5. 身份与秘密

当 `REQUIRE_ACCESS=false` 时，Worker 只使用 `SINGLE_USER_ID`，忽略请求头中的邮箱。生产环境设为 `true` 后，必须存在 Cloudflare Access 注入的 `Cf-Access-Authenticated-User-Email`，该邮箱经规范化后成为 `user_id`。

DeepSeek Key 流程：浏览器通过 HTTPS 提交 → Worker 请求 DeepSeek `/models` 验证 → AES-GCM 加密 → D1 只存密文 → 生成复盘时临时解密并直接请求 DeepSeek。Key 不进入前端源码、日志或导出。

## 6. AI 复盘

- 用户手动选择 1—93 天并触发。
- 输入是选定范围的流水、每日总额、预算和资产快照 JSON。
- 序列化输入超过 120,000 字符时拒绝请求。
- `source_hash` 相同且未要求 `force` 时复用已有结果。
- `force=true` 会主动生成并保存新版。
- AI 只能生成文字，不能修改原始数据。

## 7. 验证清单

每次实质修改后执行：

```bash
npm run typecheck
npm run build
npm run db:migrate:local
npm audit
```

涉及业务时还要验证：流水增删改、历史补记、只填每日总额、部分明细与未拆分金额、`409` 冲突、跨月预算、资产增删改及同日唯一约束、周/月统计、两种导出、Key 不进入导出、进程重启后 D1 持久化、390px 与桌面布局。

DeepSeek 在线验证需要实际 Key 和有效余额，不能用构建成功替代。

## 8. 部署门禁

部署不是普通开发步骤。必须由用户依次确认：GitHub 仓库名与可见性、新 D1、Worker 名称、域名、Access 允许账号、secret 创建、远程迁移和最终部署。不得复用或覆盖成长仪表盘资源。
