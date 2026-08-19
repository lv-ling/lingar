# LingAR CLI

LingAR CLI 按项目选择技术规则，并为 Cursor、Codex、Claude Code、Qoder 与 VS Code/GitHub Copilot 生成可重建的项目内适配文件。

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

```bash
npx lingar-cli --help
npx lingar-cli init --frontend --backend --modules frontend.vue-router,backend.java.mybatis-plus --agents cursor,codex --with-deps --yes
npx lingar-cli init --frontend --modules frontend.i18n,frontend.storage,frontend.interaction --agents cursor,codex --with-deps --yes
npx lingar-cli add frontend.axios --yes
npx lingar-cli remove frontend.axios --yes
npx lingar-cli list
npx lingar-cli target add claude --yes
npx lingar-cli target sync --yes
npx lingar-cli update --yes
npx lingar-cli diff
npx lingar-cli doctor
```

写入命令总是先打印 `ADD/MODIFY/DELETE/SKIP` 计划。无 TTY 时，`--yes` 只确认该计划，`--with-deps` 才允许加入必需依赖；受管文件发生人工修改时还需要审查差异并显式使用 `--force`。`diff` 和 `doctor` 永不写入。

初始化后，期望状态保存在 `.lingar/lingar.config.yaml`，已生成状态和目录锁保存在 `.lingar/manifest.json`。项目自定义规则放在 `.lingar/rules/custom/`，例如：

```markdown
---
id: custom.frontend.vue.component-boundary
title: 组件边界
description: 定义项目组件职责
globs:
  - "src/**/*.vue"
---

# 组件边界

页面组件不得直接访问底层存储。
```

一个模块可以生成多份按文件范围生效的规则：例如 `frontend.vue` 会生成框架基础、目录结构、组件、响应式、组合式函数、模板与无障碍、性能和测试 8 份文档，但配置与 manifest 中仍只记为一个模块。`frontend.i18n`、`frontend.storage` 与 `frontend.interaction` 是可独立选择、框架无关的前端模块。

官方 canonical Markdown 不写 Agent 专属 frontmatter；生成时 Cursor、Claude、Qoder、Copilot 适配器会按各自格式补上作用域 frontmatter。项目自定义规则必须自己提供 `id`、`title`、`description` 和 `globs` frontmatter。

支持的 Agent 名称为 `cursor`、`codex`、`claude`、`qoder`、`vscode`。`--agents auto` 只根据对应产品痕迹预选；单独存在 `.vscode/` 不会被视为已使用 GitHub Copilot。

完整产品契约见[需求说明书](需求说明书.md)，实现契约见[规则生成与 Agent 适配规格](docs/specs/规则生成与-Agent-适配规格.md)。
