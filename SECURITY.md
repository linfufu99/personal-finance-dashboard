# 安全策略

## 支持范围

当前维护版本为 `0.1.x`。安全问题请通过私有渠道联系仓库所有者，不要在公开 Issue 中粘贴账目、API Key、Access token、D1 ID 或日志中的身份信息。

## 部署要求

- 生产 Worker 必须启用 Cloudflare Access；
- Access Policy 应只允许明确授权的账户；
- 生产配置设置 `REQUIRE_ACCESS=true`；
- `DEEPSEEK_KEY_ENCRYPTION_SECRET` 只能保存在 Worker secret；
- 每个部署必须使用独立 D1 和 secret；
- 定期验证无痕窗口中的未授权访问会被拒绝；
- 定期导出 JSON 备份并存放在受保护的位置。

GitHub 仓库可见性不能代替线上 Access。即使源码公开，个人数据库和线上站点仍应保持独立并受到登录保护。
