# LingAR CLI v1.x 代码实施状态

> 日期：2026-08-17
> 状态：本地实现与发布物验证完成；npm 发布及真实仓库元数据待维护者执行。

## 已实现

- TypeScript + ESM 单包 CLI，最低 Node.js 22，发布 bundle 零运行时依赖。
- `init`、`add`、`remove`、`list`、`update`、`diff`、`doctor` 和 `target list/add/remove/sync`。
- 20 个 canonical 模块、依赖闭包、互斥/重叠诊断和实际规则正文；单模块可展开为多份聚焦规则。
- Vue 模块拆分为 8 份作用域规则，并新增框架无关的国际化与浏览器存储模块。
- 新增框架无关的交互模块，覆盖异步按钮、语义层级、危险确认、表单反馈、批量操作和无障碍状态。
- `.lingar/lingar.config.yaml`、`.lingar/manifest.json`、SHA-256、catalog 锁与自定义规则校验。
- Cursor、Codex、Claude Code、Qoder、VS Code/GitHub Copilot 适配器。
- 独占文件与共享受管区块、漂移检测、备份 journal、manifest 最后提交和失败回滚。
- 无 TTY 授权边界、`--agents auto`、项目根定位、符号链接/路径逃逸阻塞。

## 验证入口

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run pack:check
npm pack --dry-run
```

GitHub Actions 在 Node.js 22/24 与 Windows、macOS、Linux 六个组合上执行类型检查、lint、测试和 tarball 门禁。本地 package smoke 从真实 tarball 以离线模式安装，验证 `--version`、`init`、`diff`、`doctor` 和产物路径独立性。

## 发布前仍需外部输入

`package.json` 已包含包身份、作者、描述、关键词、许可证和白名单。正式发布前维护者仍须提供并核验真实 `repository`、`homepage`、`bugs` URL，确认 npm 包名所有权与 2FA 身份，并执行发布清单中的发布后验收。
