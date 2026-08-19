# Changelog

## Unreleased

- 将 8 个 Java 后端模块拆分为 34 份企业级聚焦规则，覆盖语言、架构、API、事务、韧性、可观测性、数据访问、缓存、安全和 OpenAPI 治理。
- 将规则 catalog 升级至 1.3.0，保持后端模块 ID 和依赖兼容，并记录模块级自定义覆盖迁移方式。
- 扩充前端通用规则，并新增国际化与浏览器存储模块。
- 新增通用交互模块，规范异步按钮、语义类型、危险确认、表单反馈、批量操作和无障碍状态。
- 支持一个 catalog 模块展开为多份作用域规则；Vue 规则拆分为 8 个主题文档。
- Codex 使用根 `AGENTS.md` 路由到 `.lingar/rules/codex/` 中的详细规则，避免根文件过长。

## 1.0.0

- 初始化 LingAR CLI、官方规则 catalog、项目状态协调与五种 Agent 适配。
- 提供八个命令族、依赖解析、自定义规则、漂移检测、事务备份与回滚。
- 提供 Node.js 22/24 × Windows、macOS、Linux CI 和离线 tarball smoke。
