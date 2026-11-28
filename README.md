# LingAR

LingAR 按需选择技术规则（当前规则目录 `v1.4.0`，共 24 个模块 / 57 份聚焦规则），并为 Cursor、Codex、Claude Code、Qoder 与 VS Code/GitHub Copilot 生成可重建的项目级或用户级全局（`--global` / `-g`）适配文件。

## 开发

需要 Node.js 22 或 24。

```bash
npm ci
npm run dev -- --help
npm run check
npm run build
npm start -- --help
```

常用脚本：

- `npm run dev -- <参数>`：直接运行 TypeScript 源码，适合本地开发。
- `npm start -- <参数>`：运行已经构建的 `dist/cli.js`。
- `npm run check`：依次执行类型检查、Lint 和全部测试。
- `npm run test:unit`、`test:integration`、`test:package`：分别运行对应测试层级。
- `npm run test:coverage`：运行覆盖率检查。
- `npm run pack:check`：构建并检查 npm 包内容契约。

`npm pack` 会通过 `prepack` 自动构建；`npm publish` 会通过 `prepublishOnly` 自动执行完整发布前检查。

## 使用

### 项目级模式（默认 / `--cwd`）

```bash
npx lingar --help
npx lingar init --common --frontend --backend --modules frontend.vue-router,backend.java.mybatis-plus --agents cursor,codex --with-deps --yes
npx lingar init --frontend --frontend-framework none --modules frontend.vite,frontend.axios,frontend.storage --agents cursor,claude --with-deps --yes
npx lingar init --frontend --frontend-root apps/web --backend --backend-root services/order --agents cursor,codex --with-deps --yes
npx lingar add common.security --yes
npx lingar add frontend.axios --yes
npx lingar remove frontend.axios --yes
npx lingar list
npx lingar target add claude --yes
npx lingar target sync --yes
npx lingar update --yes
npx lingar diff
npx lingar doctor
```

### 用户级全局模式（`-g` / `--global`）

在任意命令后添加 `-g` 或 `--global`，即可将规则安装到当前用户的全局目录（默认 `~`，测试或隔离环境可通过环境变量 `LINGAR_GLOBAL_HOME` 覆盖；不能与 `--cwd`、`--frontend-root`、`--backend-root` 同时使用）：

```bash
npx lingar init -g --common --agents cursor,codex,claude,qoder,vscode --yes
npx lingar add -g frontend.typescript --yes
npx lingar list -g
npx lingar diff -g
npx lingar doctor -g
npx lingar target remove -g codex --yes
npx lingar update -g --yes
```

全局模式下，LingAR 状态保存在 `~/.lingar/`（`lingar.config.yaml` 与 `manifest.json` 均标记 `scope: global`，全局自定义规则位于 `~/.lingar/rules/custom/`，备份位于 `~/.lingar/backups/`），并按各 Agent 官方用户级发现机制生成产物：

| Agent | 全局入口 / 受管区块 | 全局规则产物 | 说明 |
| --- | --- | --- | --- |
| `claude` (Claude Code) | `~/.claude/CLAUDE.md` | `~/.claude/rules/lingar/*.md` | 通用 `**/*` 规则自动省略 `paths:` 全局生效，文件范围规则保留 `paths:` |
| `codex` (OpenAI Codex) | `~/.codex/AGENTS.md` | `~/.lingar/rules/codex/lingar-*.md` | 受管路由使用 `~/.lingar/rules/codex/...` 路径，在任意工作目录均可按需读取 |
| `cursor` (Cursor) | — | `~/.cursor/skills/lingar-<slug>/SKILL.md` | Cursor 不加载 `~/.cursor/rules/*.mdc`，但原生发现 `~/.cursor/skills/` 全局 Agent Skills |
| `qoder` (Qoder) | `~/.qoder/AGENTS.md` | `~/.qoder/rules/lingar/*.md` | 独立维护 `~/.qoder/AGENTS.md` 受管区块并遵守 100,000 字符上限 |
| `vscode` (GitHub Copilot) | `~/.copilot/copilot-instructions.md` | `~/.copilot/instructions/lingar-*.instructions.md` | VS Code IDE 用户可在设置中配置 `"chat.instructionsFilesLocations": { "~/.copilot/instructions": true }` 以加载全局路径指令 |

写入命令总是先打印 `ADD/MODIFY/DELETE/SKIP` 计划。无 TTY 时，`--yes` 只确认该计划，`--with-deps` 才允许加入必需依赖；受管文件发生人工修改时还需要审查差异并显式使用 `--force`。`diff` 和 `doctor` 永不写入。

## 规则分层与配置能力

官方规则采用对称可扩展的 4 层目录结构：

- `rules/common/`：跨栈通用基线（`common.security` 密钥与脱敏基线、`common.git` 提交与分支卫生）。
- `rules/frontend/shared/` 与 `rules/frontend/vue/`：区分框架无关前端模块（TypeScript、Vite、Axios、UnoCSS、ECharts、国际化、浏览器存储、通用交互）与具体框架生态树（Vue 3 核心、Vue Router、Pinia、Element Plus）。
- `rules/backend/shared/` 与 `rules/backend/java/`：区分跨语言后端契约（`backend.redis`、`backend.openapi`）与语言/框架绑定实现（`backend.java`、Spring Boot、MyBatis、MyBatis-Plus、Spring Data Redis、Redisson、Spring Security、Springdoc），便于平滑扩展 Go、Python、Node 等语言树。

初始化后，期望状态保存在 `.lingar/lingar.config.yaml`（支持可选 `framework`、`domains.common` 以及 Monorepo 子目录 `root` 作用域前缀），已生成状态和目录锁保存在 `.lingar/manifest.json`。项目自定义规则放在 `.lingar/rules/custom/`，例如：

```markdown
---
id: custom.frontend.vue.component-boundary
title: 组件边界
description: 定义项目组件职责
globs:
  - "**/src/**/*.vue"
---

# 组件边界

页面组件不得直接访问底层存储。
```

一个模块可以生成多份按文件范围生效的规则：例如 `frontend.vue` 会生成 8 份聚焦文档，选择 `backend.java.redis` 或 `backend.java.openapi` 会同时组合跨语言通用规则与 Java 专属集成规则。

官方 canonical Markdown 不写 Agent 专属 frontmatter；生成时 Cursor（`common.*` 自动启用 `alwaysApply: true`）、Claude Code（全局 `**/*` 规则自动省略 `paths` 限制）、Qoder、Copilot 适配器会按各自格式生成作用域元数据。项目自定义规则必须提供 `id`、`title`、`description` 和 `globs` frontmatter。

支持的 Agent 名称为 `cursor`、`codex`、`claude`、`qoder`、`vscode`。`--agents auto` 在项目模式下根据项目内产品痕迹预选（单独存在 `.vscode/` 不会被视为已使用 GitHub Copilot）；在 `-g`/`--global` 模式下检查 `~/.cursor`、`~/.codex`、`~/.claude`、`~/.qoder` 与 `~/.copilot`。

完整产品契约见[需求说明书](需求说明书.md)，模块清单见[规则模块目录](docs/product/规则模块目录.md)，实现契约见[规则生成与 Agent 适配规格](docs/specs/规则生成与-Agent-适配规格.md)。
