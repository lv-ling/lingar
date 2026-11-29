# RuleCast npm 发布清单

> 首个正式版本：`@linglab/rulecast@1.0.0`
> 执行原则：发布由维护者手动触发；任一停止条件失败都不得继续。

## 1. 发布身份和责任人边界

- npm 包名固定为公开作用域包 `@linglab/rulecast`，可执行命令固定为 `rulecast`，首个正式版本固定为 `1.0.0`。
- 维护者负责确认 `@linglab` 组织与 npm 包名所有权、版本唯一性、仓库元数据、许可证、变更日志、凭证和发布结果。
- CI 可构建、测试、打包并保存证据，但 v1.0 不自动执行 `npm publish`；人工发布不得跳过相同门禁。
- 规则作者负责官方 catalog 与规则正文版本一致；发布执行者不得在打包阶段临时修改规则或生成产物。
- 发布当天重新核验 [Node.js 发布状态与 npm 发布要求](../reviews/2026-08-16-外部事实核验.md)，未验证的外部行为不视为通过。

## 2. 运行时与平台基线

源码使用 TypeScript + ESM，最低 Node.js 版本为 22。发布验证覆盖 Node.js 22 和 24，以及 Windows、macOS、Linux；包不得依赖 Bash、全局安装位置、npx 临时目录、开发仓库或平台专属路径。

CLI 入口在三种调用方式下语义一致：`npx @linglab/rulecast`、全局安装后的 `rulecast`、本地依赖的 `./node_modules/.bin/rulecast`（Windows 使用对应 `.cmd` shim）。所有文本路径、权限、换行和原子替换行为须在目标平台验证。

## 3. `package.json` 契约

发布前的核心字段必须满足：

```json
{
  "name": "@linglab/rulecast",
  "version": "1.0.0",
  "type": "module",
  "bin": { "rulecast": "dist/cli.js" },
  "engines": { "node": ">=22" },
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/lv-ling/rulecast.git"
  },
  "homepage": "https://github.com/lv-ling/rulecast#readme",
  "bugs": {
    "url": "https://github.com/lv-ling/rulecast/issues"
  },
  "files": ["dist", "rules", "README.md", "LICENSE", "CHANGELOG.md"],
  "publishConfig": {
    "access": "public",
    "registry": "https://registry.npmjs.org/"
  }
}
```

此外必须填写真实、非占位的 `description`、`keywords`、`author`、`repository`、`homepage` 和 `bugs`。`repository`、`homepage`、`bugs` 必须指向实际公开项目；`bin` 目标存在、包含 Node shebang、具有 tarball 中可执行权限且只依赖已发布文件。锁文件与 package manager 版本必须和发布构建一致。

## 4. npm 文件白名单

| tarball 路径 | 必须内容 | 禁止内容 |
| --- | --- | --- |
| `dist/` | 编译后的 ESM、`dist/cli.js` 入口和运行时所需模块 | source map 中的本机绝对路径、测试或未编译源码 |
| `rules/` | `common`、`frontend/{shared,vue}`、`backend/{shared,java}` 官方 catalog、元数据和规则正文 | 用户项目规则、未发布候选或临时生成文件 |
| `README.md` | 安装、命令入口、最低 Node 版本和文档链接 | 未实现能力或未核验自动发现承诺 |
| `LICENSE` | MIT 完整文本 | 占位许可证 |
| `CHANGELOG.md` | `1.0.0` 用户可见变更 | 凭证或内部发布记录 |
| `package.json` | npm 必需元数据和运行时依赖 | 开发机路径、私有 registry 或本地文件依赖 |

`src/`、`tests/`、开发专用 `docs/`、本地 `.rulecast/`、backups、fixtures、coverage、日志、临时文件、编辑器状态、环境文件和凭证不得出现在 tarball。`npm pack --dry-run --json` 的文件列表必须与白名单审查结果一致；未知文件使发布停止。

## 5. 发布前质量门禁

在干净 clone、锁文件未变化且无未提交构建结果的环境依次执行：

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run build
npm run pack:check
npm pack --dry-run
npm pack
```

所有命令必须以 0 退出。`pack:check` 至少校验包身份、仓库元数据、bin/engine/files、ESM 入口、catalog 完整性、禁止文件、绝对路径和敏感信息模式。实际 `npm pack` 生成的 tarball 是后续所有安装测试的唯一输入；不得改用工作树执行 CLI 来替代发布物测试。

记录 Git commit、Node/npm 版本、命令结果、tarball 文件名、大小和 SHA-256。构建或测试造成工作树变化时，解释并重新从干净状态验证；来源不明的变化是停止条件。

## 6. tarball 离线安装验证

在新建临时目录中使用实际 tarball 路径执行：

```bash
mkdir rulecast-pack-verify
cd rulecast-pack-verify
npm init -y
npm install ../linglab-rulecast-1.0.0.tgz
npx rulecast --help
./node_modules/.bin/rulecast --version
```

执行者必须替换为本次新建的临时目录和真实 tarball 路径，不能复用含源码、全局 `rulecast` 或先前 node_modules 的环境。安装完成后移走/隔离源码仓库并清除对 npx 临时缓存的依赖，再在 fixture 项目执行 `init`、`diff`、`doctor`、混合规则来源生成及五种 Agent 的格式检查。

Windows 使用 PowerShell/CMD 的新建目录、路径和 `node_modules\\.bin\\rulecast.cmd` 等平台原生等价命令，不复制 Bash-only 逻辑。所有生成产物搜索 npm 全局目录、npx 缓存、开发仓库绝对路径和临时目录，必须零匹配。

## 7. Node.js 与操作系统矩阵

| 操作系统 | Node.js | 必测命令/场景 |
| --- | --- | --- |
| Windows | 22 | `--help`、`--version`、`init`、`diff`、`doctor`、混合来源、tarball 独立性 |
| Windows | 24 | 同上；额外验证 `.cmd` shim、路径分隔符与文件占用失败回滚 |
| macOS | 22 | `--help`、`--version`、`init`、`diff`、`doctor`、混合来源、tarball 独立性 |
| macOS | 24 | 同上；验证可执行位与大小写敏感夹具 |
| Linux | 22 | `--help`、`--version`、`init`、`diff`、`doctor`、混合来源、tarball 独立性 |
| Linux | 24 | 同上；验证只读路径、权限失败和自动回滚 |

每个单元都从同一 SHA-256 的 tarball 安装，并验证 Cursor、Codex、Claude Code、Qoder、GitHub Copilot 产物不含外部绝对路径。任何单元跳过、仅允许失败或使用不同 tarball 都不满足发布矩阵。

## 8. 手动发布步骤

1. 确认目标 commit 已评审、已打发布标签候选且工作树干净；确认 README、LICENSE、CHANGELOG 和官方规则 catalog 齐全。
2. 立即检查 `package.json` 的 `name`、`version`、registry、公开访问（`publishConfig.access: "public"`）、bin、engine 和文件白名单；执行 `npm view @linglab/rulecast versions --json`，确认 `1.0.0` 尚未发布且账号拥有 `@linglab` 组织下该包的发布权限。
3. 完成第 5–7 节全部门禁并由发布者复核 tarball 文件列表、大小、SHA-256 与测试证据。
4. 用满足 npm 当前 2FA 或批准发布身份要求的维护者会话登录；不得把 token 写入仓库、命令历史、日志或 CI artifact。
5. 从含已验证 tarball 的干净目录执行 `npm publish ./linglab-rulecast-1.0.0.tgz --access public`。只发布该 SHA-256 的文件，不从工作树重新打包。
6. 保存 npm 返回的包名、版本和 registry 结果；发布命令失败时停止，不重复修改版本或 registry 后盲目重试。
7. 完成第 9 节后再创建正式 Git tag/release 或将候选标记为发布完成；若验收失败，记录事件并按 npm 支持的修复版本流程处理，不假设可以覆盖 `1.0.0`。

## 9. 发布后验收

等待 registry 可见后，从没有本地包缓存和全局安装的环境执行：

```bash
npm view @linglab/rulecast version license repository
npx @linglab/rulecast@1.0.0 --version
npx @linglab/rulecast@1.0.0 --help
```

断言版本为 `1.0.0`、许可证为 `MIT`、repository 指向已审查仓库，`--version` 与 registry 一致，help 列出 v1.0 全部命令。随后安装 registry 版本并重复至少一个全栈 `init`、`diff`、`doctor`、五 Agent 与自定义规则 smoke；比较下载 tarball 的 SHA-256/文件清单与发布证据。

检查 npm 页面 README、bin、Node engine、license、repository 和下载安装说明。所有结果附到 release 记录；registry 尚未传播可重试只读检查，但行为或内容错误必须进入失败处理，不能把“页面可见”当成验收通过。

## 10. 凭证、安全与失败停止条件

- 只使用 npm 官方 registry；发布前再次确认当前账号、`@linglab` 组织权限、包名 `@linglab/rulecast` 和版本 `1.0.0`。作用域包必须显式以公开访问（`publishConfig.access: "public"` 与 `--access public`）发布，不得依赖私有可见性。
- 发布者必须满足当日 npm 2FA 或批准的发布身份要求；token 使用最小权限与最短有效期，不写入 `.npmrc` 提交、环境示例、日志或 tarball。
- 发现 token、私钥、环境文件、备份、客户/用户规则、内部 registry、开发机绝对路径、未知二进制或许可证不兼容依赖时立即停止并轮换暴露凭证。
- 任一质量门禁、tarball 安装、平台矩阵、包名所有权、版本唯一性、元数据、文件白名单或发布后 smoke 失败即停止。不得使用 `--force`、关闭脚本、删测试或更换未验证 tarball 绕过。
- npm 发布不可原地覆盖；发布后问题按 npm 当前撤回/弃用政策和新的修复版本处理，并保留事件、影响、处置和复核记录。
