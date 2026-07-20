# 独立部署指南

本指南用于把源码部署为一个全新的个人副本。不要连接或复用其他人的 Worker、D1、Access Policy、域名或 secret。

## 前置条件

- Node.js 20 或更高版本；
- Git；
- Cloudflare 账户；
- 已登录的 Wrangler CLI；
- 可选的 DeepSeek API Key。

## 1. 获取源码并本地验证

```bash
git clone https://github.com/linfufu99/personal-finance-dashboard.git
cd personal-finance-dashboard
npm install
npm run db:migrate:local
npm run check
npm run dev
```

## 2. 创建独立 D1

```bash
npx wrangler d1 create your-finance-db
```

复制 `wrangler.production.example.jsonc` 为 `wrangler.production.jsonc`，填写自己的 Worker 名称、D1 名称和 D1 ID。该文件已被 Git 忽略，不应提交。

## 3. 创建加密 secret

生成至少 32 字节的随机值，然后执行：

```bash
npx wrangler secret put DEEPSEEK_KEY_ENCRYPTION_SECRET --config wrangler.production.jsonc
```

这个 secret 用于加密用户在设置页保存的 DeepSeek Key。不要把它放进源码、README、Issue、聊天记录或财务导出。

## 4. 迁移和部署

先再次检查 `wrangler.production.jsonc` 指向的是新建资源：

```bash
npm run db:migrate:remote
npm run deploy
```

首次部署后记录 Wrangler 输出的 `workers.dev` 地址。

## 5. 启用访问保护

在 Cloudflare Dashboard 中打开 Workers & Pages，选择新的 Worker，在 Domains 页面把 Production URL 从 Public 改为 Restricted。

进入 Cloudflare Access 管理页面确认 Policy。个人部署应只允许本人邮箱或本人所在的 Cloudflare Account Member。不要只依赖“网址不公开”。

Access 生效后，生产配置中的 `REQUIRE_ACCESS` 必须保持为 `true`。在无痕窗口验证未授权访问会被拦截，再用授权账户验证页面和 API 正常。

## 6. 每次更新

```bash
git pull
npm install
npm run check
npm run db:migrate:remote
npm run deploy
```

只有新增迁移时才会改变数据库结构。已部署的迁移文件不得改写，应新增更高编号的迁移。

## 不会随源码复制的内容

- 原站点的账目和资产数据；
- D1 数据库及其 ID；
- Cloudflare Access 登录权限；
- Worker secret；
- DeepSeek API Key；
- 原站点的域名和登录状态。

每个使用者都需要创建自己的 Cloudflare 资源。
