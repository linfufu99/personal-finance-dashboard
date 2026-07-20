# 资产与消费

一个只供本人使用、移动端优先的个人资产与消费记录网站。它强调低负担记录：可以只填当日实际总花费，也可以记录几笔重要流水，并通过预算、资产快照、趋势和可选的 DeepSeek 复盘理解自己的消费。

## 项目状态与入口

- 当前版本：`0.1.0`，核心 V1 已完成并部署。
- 线上地址：<https://personal-finance-dashboard.linfufu99.workers.dev>
- 线上访问：已由 Cloudflare Access 保护；未获授权的人不能进入，也不能读取 API 数据。
- 源码许可：MIT。获得仓库访问权的人可以下载、修改和部署自己的独立副本。
- 线上站点和源码仓库是两件事：下载源码不会获得现有 D1 数据、Access 权限或 secret。

第一次使用请读 [用户使用指南](docs/USER_GUIDE.md)。希望部署自己的副本请读 [独立部署指南](docs/SELF_HOSTING.md)。后续交给 Codex 或其他开发者维护请读 [维护指南](docs/MAINTENANCE.md)。

## 当前功能

- “记录、趋势、资产、复盘、设置”五个页面；手机固定底栏，桌面侧栏。
- `午饭 16`、`退款 28` 等规则式快速输入，解析后必须确认才保存。
- 收入/支出流水增删改、历史补记和固定类别。
- 每日实际支出与部分明细共存，明确展示未拆分金额。
- 实际总额小于支出明细时返回冲突并阻止保存。
- 基础生活、享乐、固定支出三类自然月预算。
- 周/月趋势、分类占比、净现金流、上期对比和资产趋势。
- 每日最多一份资产快照，可展开现金、微信、支付宝、银行卡和其他明细。
- DeepSeek Key 后端验证、AES-GCM 加密保存和手动消费复盘。
- 日期范围 Markdown/JSON 导出，以及全部数据 JSON 备份。
- Web App manifest，可在部署后从手机浏览器添加到主屏幕。

## 技术架构

- 前端：React 19、TypeScript、Vite、Lucide React
- 后端：Hono、Cloudflare Workers、Zod
- 数据库：Cloudflare D1
- 登录保护：生产环境使用 Cloudflare Access
- AI：可选 DeepSeek，Key 只在 Worker 后端处理

## 本地运行

要求 Node.js 20 或更高版本。

```bash
npm install
npm run db:migrate:local
npm run dev
```

打开 Wrangler 输出的本地地址，通常是 `http://127.0.0.1:8787`。

普通记录功能不需要 secret。如需本地测试 DeepSeek：

1. 复制 `.dev.vars.example` 为 `.dev.vars`。
2. 把 `DEEPSEEK_KEY_ENCRYPTION_SECRET` 换成至少 32 个字符的随机值。
3. 在设置页输入自己的 DeepSeek API Key；不要把 Key 写进源码或聊天记录。

`wrangler.jsonc` 是可提交的本地开发模板，只含占位 D1 ID且默认不要求 Access。真实部署配置应从 `wrangler.production.example.jsonc` 复制为被 Git 忽略的 `wrangler.production.jsonc`。

## 常用命令

| 命令 | 用途 |
|---|---|
| `npm run dev` | 启动本地 Worker、静态资源和 D1 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run build` | Vite 生产构建 |
| `npm run check` | 依次执行类型检查与构建 |
| `npm run db:migrate:local` | 应用本地 D1 迁移 |
| `npm run db:migrate:remote` | 应用远程迁移，仅部署前使用 |
| `npm run deploy` | 构建并部署，必须得到明确确认后使用 |

## 下载和修改

有仓库访问权的用户可以使用 GitHub 的 **Code → Download ZIP**，或者：

```bash
git clone https://github.com/linfufu99/personal-finance-dashboard.git
cd personal-finance-dashboard
npm install
npm run db:migrate:local
npm run dev
```

建议从新分支修改并通过 Pull Request 合并；不要直接把真实 D1 ID、API Key、财务导出文件或 `.dev.vars` 提交到 GitHub。贡献流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 统计口径

```text
支出明细合计 = 当日 expense 流水之和
当日有效支出 = 手工实际支出 ?? 支出明细合计
未拆分金额 = 当日有效支出 - 支出明细合计
周期支出 = 每日有效支出之和
净现金流 = 收入流水合计 - 周期支出
```

未拆分金额会进入支出总额，但不会被系统猜测为某个类别或预算组。资产变化只依据资产快照，不通过收支自动推算。

## 安全边界

- 所有财务查询都由服务端绑定 `user_id`，不接受前端传入用户 ID。
- 本地模式忽略客户端发送的 Access 邮箱头，固定使用 `SINGLE_USER_ID`。
- 生产环境必须配置 Cloudflare Access，并设置 `REQUIRE_ACCESS=true`。
- DeepSeek Key 密文存入 `user_secrets`；AES-GCM 主密钥只存在于 secret 或本地 `.dev.vars`。
- 导出不读取 `user_secrets`，不包含 Key 的明文或密文。
- `.dev.vars`、`.env`、`.wrangler`、数据库和构建产物均被 Git 忽略。
- 本项目不得连接成长仪表盘的数据库、secret、域名或运行时数据。

## 部署前需要单独创建

- 新 Cloudflare Worker
- 新 Cloudflare D1 数据库
- 新 `DEEPSEEK_KEY_ENCRYPTION_SECRET`
- 新 Cloudflare Access Application 与仅本人可访问的 Policy
- 可选的新自定义域名

当前 `wrangler.jsonc` 只包含 D1 ID 占位符，项目不会自动部署。详细结构见 [PROJECT_GUIDE.md](PROJECT_GUIDE.md)。

## 文档索引

- [用户使用指南](docs/USER_GUIDE.md)
- [独立部署指南](docs/SELF_HOSTING.md)
- [维护与 AI 接手指南](docs/MAINTENANCE.md)
- [项目内部结构](PROJECT_GUIDE.md)
- [贡献说明](CONTRIBUTING.md)
- [安全策略](SECURITY.md)
- [版本记录](CHANGELOG.md)
