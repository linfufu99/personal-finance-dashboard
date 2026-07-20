# 贡献说明

感谢改进本项目。提交修改前请先阅读 `PROJECT_GUIDE.md` 和 `docs/MAINTENANCE.md`。

1. Fork 或克隆仓库，从 `main` 创建功能分支。
2. 保持修改聚焦，不重构无关代码。
3. 新数据库变更必须新增迁移，不能改写已发布迁移。
4. 执行 `npm run check`、`npm run db:migrate:local` 和 `npm audit`。
5. Pull Request 应说明修改、原因、用户影响和验证方式。

严禁提交真实财务数据、`.dev.vars`、`wrangler.production.jsonc`、D1 ID、Access token、DeepSeek Key 或任何 secret。

本项目按单用户、人民币、中文和移动端优先的产品边界设计。多人账本、银行自动同步、投资交易等属于较大范围变更，应先讨论数据和安全模型。
