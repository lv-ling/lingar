# Changelog

## 1.0.0

- 发布 `@linglab/rulecast`（CLI 命令 `rulecast`）首个正式版本（官方规则目录 `v1.4.0`，共 24 个模块、57 份聚焦规则），支持 Cursor、Codex、Claude Code、Qoder 与 VS Code/GitHub Copilot 五种目标 Agent 适配。
- 提供 `init`、`add`、`remove`、`list`、`update`、`diff`、`doctor` 与 `target list/add/remove/sync` 八个命令族，内置依赖闭包解析、漂移检测、共享受管区块保留、操作备份与失败自动回滚。
- 建立对称可扩展的 4 层规则目录（`common/`、`frontend/{shared,vue}/`、`backend/{shared,java}/`）：新增跨栈 `common.security` 与 `common.git` 基线，拆分跨语言 `backend.redis`、`backend.openapi` 与 Java 专属 Spring Data Redis、Springdoc 集成规则。
- 交付前端通用与 Vue 3 规则体系：Vue 核心拆分为 8 份聚焦主题，配套框架无关的 TypeScript、Vite、Axios、UnoCSS、ECharts、国际化、浏览器存储（区分 Cookie 长期凭证与短期访问令牌）与通用交互反馈规则。
- 深化 Java 后端规则体系：覆盖 Java 17/21（`record`、`sealed interface`、穷尽 `switch`）、Spring Boot 构造器注入、MyBatis/MyBatis-Plus（标准拦截器顺序与逻辑删除唯一索引安全模式）、Redisson 与 Spring Security，并支持 Maven/Gradle 多模块与前端嵌套工作区 glob 匹配。
- 实现由 catalog 元数据驱动的多语言与可选框架配置模型，支持 `--frontend-framework none` / `--backend-framework none`、Monorepo 领域子目录 `root` 作用域前缀以及多语言自定义规则覆盖。
- Cursor 适配器精准对 `common.*` 与 `custom.common.*` 启用 `alwaysApply: true`，Claude Code 适配器对全局 `**/*` 规则自动省略 `paths` 限制，Codex 适配器使用根 `AGENTS.md` 路由至 `.rulecast/rules/codex/` 详细正文。
- 支持 `--global` / `-g` 用户级全局规则安装与全命令生命周期管理（`~/.rulecast/` 状态隔离、`~/.rulecast/rules/custom/` 全局自定义规则、`RULECAST_GLOBAL_HOME` 沙箱覆盖，以及 `-h`/`-v` 短选项）：按各 Agent 真实全局发现机制输出至 `~/.claude/{CLAUDE.md,rules/rulecast/*.md}`、`~/.codex/AGENTS.md` + `~/.rulecast/rules/codex/`、`~/.cursor/skills/rulecast-*/SKILL.md`、`~/.qoder/{AGENTS.md,rules/rulecast/*.md}` 与 `~/.copilot/{copilot-instructions.md,instructions/*.instructions.md}`。
- 提供 Node.js 22/24 × Windows、macOS、Linux CI 矩阵和离线 tarball 安装验证门禁。
