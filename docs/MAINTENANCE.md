# 维护与 AI 接手指南

## 维护原则

- 不从头重写，先阅读文档和现有实现；
- 一次只解决一个明确问题；
- 从 `main` 创建分支，通过 Pull Request 合并；
- 不改写已执行的数据库迁移；
- 不把真实 D1 ID、secret、API Key 或财务数据提交到 GitHub；
- 修改后至少执行 `npm run check` 和 `npm audit`；
- 涉及数据模型时同时执行本地迁移和业务回归测试；
- 部署前确认目标 Worker、D1 和 Access 状态。

## 推荐的 Git 流程

```bash
git switch main
git pull
git switch -c fix/short-description
# 修改和测试
git add <明确的文件>
git commit -m "fix: short description"
git push -u origin fix/short-description
```

创建 Draft PR，写明修改内容、原因、用户影响和验证结果。页面验收通过后再合并和部署。

## 给新 Codex 任务的接手提示词

```text
请继续维护个人资产消费网站。
仓库：https://github.com/linfufu99/personal-finance-dashboard
线上地址：https://personal-finance-dashboard.linfufu99.workers.dev

请先完整阅读 README.md、PROJECT_GUIDE.md、docs/MAINTENANCE.md、数据库迁移和全部源码，检查 Git 状态与现有 PR。不要新建另一个项目，不要复用或覆盖其他 Cloudflare 资源，不要泄露 D1 ID、secret、API Key 或个人财务数据。

先复现和分析问题，给出影响范围与测试方案；得到确认后，在独立分支修改，运行检查，创建 Draft PR。没有明确授权不要部署。
```

大规模审查时可以要求 Codex 使用多个子代理，分别检查前端体验、API、数据库、安全和测试，再由主代理统一汇总。简单改动不必强行使用多个代理。

## 故障处理

1. 页面打不开：检查 Worker 是否存在、Production URL 是否启用、Access 是否误拒绝本人。
2. 页面打开但数据加载失败：检查 `/api/health`、D1 binding、远程迁移和 `REQUIRE_ACCESS`。
3. AI 复盘失败：普通记账不受影响；检查 DeepSeek Key、余额、模型和加密 secret 是否与原部署一致。
4. 新版本异常：先查看最近一次部署和 Git 提交；不要删除数据库，可以回滚 Worker 版本或重新部署上一个稳定提交。
5. 数据误删：停止继续写入，检查最近 JSON 备份和 Cloudflare D1 恢复能力。

## 发布前验收

- 桌面和 390px 手机宽度可用；
- 流水新增、编辑、删除正常；
- 每日总额与明细冲突会被阻止；
- 预算、资产、趋势和导出正常；
- 未授权浏览器无法访问；
- 导出不包含 DeepSeek Key；
- Git diff 不包含真实配置和个人数据；
- `npm run check`、本地迁移和 `npm audit` 通过。
