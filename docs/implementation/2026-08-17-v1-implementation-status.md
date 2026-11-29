# RuleCast v1.x 代码实施状态

> 状态：本地实现、规则目录 `v1.4.0` 与发布物验证完成；待维护者执行公开仓库推送与 `npm publish`。

## 已实现

- TypeScript + ESM 单包 CLI（包名 `@linglab/rulecast`，命令 `rulecast`），最低 Node.js 22，发布 bundle 零运行时依赖。
- `init`、`add`、`remove`、`list`、`update`、`diff`、`doctor` 和 `target list/add/remove/sync`。
- 对称 4 层规则目录 `v1.4.0`（24 个 canonical 模块、57 份聚焦规则）：覆盖 `common.*`（安全与 Git 工作流）、`frontend/{shared,vue}` 与 `backend/{shared,java}`。
- Catalog 元数据驱动的语言与可选框架模型（支持 `--frontend-framework none` / `--backend-framework none` 与 Monorepo 子目录 `root` 作用域前缀）。
- `.rulecast/rulecast.config.yaml`、`.rulecast/manifest.json`、SHA-256、catalog 锁与多语言自定义规则校验。
- Cursor、Codex、Claude Code、Qoder、VS Code/GitHub Copilot 适配器。
- 独占文件与共享受管区块、漂移检测、备份 journal、manifest 最后提交和失败回滚。
- 无 TTY 授权边界、`--agents auto`、项目根定位、符号链接/路径逃逸阻塞。

## 验证入口

```bash
npm ci
npm run check
npm run test:coverage
npm run pack:check
npm pack --dry-run
```

GitHub Actions 在 Node.js 22/24 与 Windows、macOS、Linux 六个组合上执行类型检查、lint、测试和 tarball 门禁。本地 package smoke 从真实 tarball 以离线模式安装，验证 `--version`、`init`、`diff`、`doctor` 和产物路径独立性。

## 发布前操作

`package.json` 已包含完整包身份（`@linglab/rulecast`）、作者、描述、关键词、许可证、`repository`、`homepage`、`bugs` 与发布文件白名单。维护者推送到公开 GitHub 仓库并通过 npm 2FA 身份执行手动发布与发布后验收即可。
