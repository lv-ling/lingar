# RuleCast 规则生成与 Agent 适配规格

> 面向版本：v1.x（当前规则目录 v1.4 / `1.4.0`）
> 规范性输入：[`需求说明书.md`](../../需求说明书.md)、[规则模块目录](../product/规则模块目录.md)、[外部事实核验](../reviews/2026-08-16-外部事实核验.md)

## 1. 职责与非目标

本文档定义 CLI 实现必须遵守的配置、manifest、领域注册表、依赖解析、规则协调、文件事务和 Agent 输出接口。它不规定规则正文内容，不初始化业务项目，不安装技术栈依赖，也不执行 npm 发布。

用户可见命令语义和退出码以主 PRD 为准，canonical module ID 以模块目录为准。生成产物不得依赖 npm 全局目录、npx 临时目录或 CLI 开发仓库路径。

## 2. 术语和系统边界

一次协调同时读取四类状态：CLI 包内的官方目录、配置描述的期望状态、manifest 描述的已生成状态、目标项目的文件系统实际状态。有效规则集合为**manifest 锁定版本的官方规则 + 通过校验的自定义规则 + 允许的配置覆盖项（如领域 `root` 作用域前缀）**。

| 边界 | 所有者 | 可变更方式 |
| --- | --- | --- |
| 官方模块元数据与 `rules/` | RuleCast 发布物 | 只有安装新 CLI 并显式执行 `update` 才能改变项目目录锁 |
| `.rulecast/rulecast.config.yaml` | 用户期望状态，RuleCast 协调 | 写入命令在预览和授权后更新 |
| `.rulecast/manifest.json` | RuleCast 已生成状态 | 事务最后一步原子替换 |
| `.rulecast/rules/custom/` | 用户 | RuleCast 只读、校验和编译，不覆写正文 |
| Agent 独占产物 | RuleCast | 未漂移时替换；漂移后须展示差异并授权 |
| 共享文件受管区块 | RuleCast 与用户 | RuleCast 只更新区块；区块外内容逐字节保留 |

所有配置路径、manifest 路径、领域 `root`、规则 glob 和生成目标均以解析后的作用域根（项目根或 `--global` 下的用户主目录 `<globalRoot>`，支持 `RULECAST_GLOBAL_HOME` 覆盖 `os.homedir()`）为边界。任何绝对路径、`..` 逃逸、符号链接逃逸、跨作用域混用（`scope` 不一致）或写入允许目标之外的候选都在提交前失败。

## 3. 目录结构

### 3.1 CLI 源码与包仓库

```text
rulecast/
├── package.json
├── tsconfig.json
├── src/
│   ├── cli.ts
│   ├── commands/             # init/add/remove/list/update/diff/doctor/target
│   ├── config/               # 配置解析、catalog 驱动校验与项目根定位
│   ├── catalog/              # 官方领域注册表、模块元数据、版本锁和依赖解析
│   ├── rules/                # 官方与自定义规则读取、root 作用域化、校验、合并
│   ├── generation/           # 有效规则集合、候选产物和确定性渲染
│   ├── adapters/             # cursor/codex/claude/qoder/vscode
│   ├── transaction/          # diff、备份、journal、提交与回滚
│   └── manifest/             # manifest schema、所有权和漂移检测
├── rules/                    # 随 npm 包发布的对称 4 层只读官方规则目录
│   ├── catalog.json
│   ├── common/
│   │   ├── security/
│   │   └── git/
│   ├── frontend/
│   │   ├── shared/
│   │   └── vue/
│   └── backend/
│       ├── shared/
│       └── java/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── package/
└── docs/
```

`dist/` 是构建产物，`rules/` 随 npm 包发布但不得复制到用户项目。

### 3.2 `rulecast init` 后的用户目标项目

```text
target-project/
├── .rulecast/
│   ├── rulecast.config.yaml
│   ├── manifest.json
│   ├── rules/
│   │   └── custom/
│   │       ├── common/
│   │       ├── frontend/
│   │       │   ├── shared/
│   │       │   └── vue/
│   │       └── backend/
│   │           ├── shared/
│   │           └── java/
│   └── backups/              # 发生写入操作后按需创建，包含 operation.json
├── .cursor/rules/            # 启用 Cursor 时生成
├── .rulecast/rules/codex/      # 启用 Codex 时生成详细规则
├── .claude/rules/rulecast/     # 启用 Claude Code 时生成
├── .qoder/rules/rulecast/      # 启用 Qoder 时生成
├── .github/instructions/     # 启用 GitHub Copilot 时生成
├── AGENTS.md                 # Codex/Qoder 共享受管区块，按启用目标按需生成
├── CLAUDE.md                 # Claude Code 受管区块，按需生成
└── .github/copilot-instructions.md # 启用 GitHub Copilot 时生成受管区块
```

### 3.3 `rulecast init -g` 后的用户全局目录（`<globalRoot>`，默认 `~`）

```text
~/
├── .rulecast/
│   ├── rulecast.config.yaml    # scope: global
│   ├── manifest.json         # "scope": "global"
│   ├── rules/
│   │   ├── custom/           # 全局自定义规则（~/.rulecast/rules/custom/）
│   │   └── codex/            # 启用 Codex 时生成详细规则
│   └── backups/              # 全局事务备份与 operation.json
├── .cursor/skills/rulecast-*/SKILL.md        # 启用 Cursor 时生成全局 Agent Skills
├── .codex/AGENTS.md                        # 启用 Codex 时生成受管路由区块
├── .claude/CLAUDE.md                       # 启用 Claude Code 时生成受管区块
├── .claude/rules/rulecast/                   # 启用 Claude Code 时生成
├── .qoder/AGENTS.md                        # 启用 Qoder 时生成受管区块
├── .qoder/rules/rulecast/                    # 启用 Qoder 时生成
├── .copilot/copilot-instructions.md        # 启用 GitHub Copilot 时生成受管区块
└── .copilot/instructions/                  # 启用 GitHub Copilot 时生成
```

## 4. `.rulecast/rulecast.config.yaml` 契约

```yaml
version: 1
scope: project # 可选：project（默认，项目模式省略以保持兼容）| global（-g/--global 模式写入）
ruleLanguage: zh-CN
domains:
  common:
    modules: [git, security]
  frontend:
    language: typescript
    framework: vue
    root: apps/web
    modules: [vite, vue-router, axios, pinia, element-plus, echarts, unocss, i18n, storage, interaction]
  backend:
    language: java
    framework: spring-boot
    root: services/order
    modules: [mybatis-plus, redis, redisson, spring-security, openapi]
agents: [cursor, codex, claude, qoder, vscode]
customRulesDir: .rulecast/rules/custom
```

- `version` 必须为整数 `1`；`scope` 可选（`project` 或 `global`，省略时等价于 `project`；`--global` 模式固定写入 `scope: global`，且与项目作用域严格隔离，跨作用域读取或写入均以 `CONFIG_INVALID` 拒绝）；`ruleLanguage` 当前只接受 `zh-CN`。
- `domains` 至少包含 `common`、`frontend` 或 `backend` 之一（仅包含 `common` 时至少启用一个模块，支持无 `--frontend`/`--backend` 的纯 `common` 初始化）。
- `domains.frontend` 与 `domains.backend` 的受支持 `language` 和可选 `framework` 由 `catalog.json` 的 `domains` 元数据驱动校验，不在代码中硬编码固定技术名：
  - `framework` 可选：省略或设为 `none`（CLI `--frontend-framework none` / `--backend-framework none`）时，仅启用对应语言基础模块（如 `frontend.typescript` 或 `backend.java`），不强制启用框架模块。
  - CLI `init` 在未显式传入 `--frontend-framework` / `--backend-framework` 时，默认采用 `catalog.domains.<domain>.defaultFramework`（当前为 `vue` 与 `spring-boot`）。
  - `root` 可选（仅限 `scope: project`）：必须是不含 `..`、`.`、反斜杠或前导 `/` 的安全项目内相对 POSIX 路径（如 `apps/web`、`services/order`）。全局模式（`--global` / `scope: global`）不支持 `--frontend-root`、`--backend-root` 或 `domains.<domain>.root`。设置后，该领域所有官方模块的 `globs` 在规则解析阶段自动加前缀 `${root}/...`；`common.*` 与用户自定义规则保持各自声明的 `globs`。
- `modules` 保存显式选择的模块标识（支持领域内无歧义短名称；若后端同时存在跨语言共享模块 `backend.redis` 与语言绑定模块 `backend.java.redis`，短名 `redis` 绑定到当前语言的 `backend.java.redis`，显式写 `backend.redis` 则只选跨语言共享层）。
- `agents` 是去重、稳定排序的目标短名称，至少一项。
- `customRulesDir` 必须是项目根内的相对路径，默认 `.rulecast/rules/custom`。

## 5. 官方模块元数据契约

官方模块字段和路径规则以[模块元数据契约](../product/规则模块目录.md#3-模块与领域元数据契约)为准。实现加载 catalog 时同时验证 `domains` 语言/框架引用与全部模块的唯一性、安全路径和无环依赖。

单文档模块声明 `rulePath` 与 `globs`；多文档模块声明非空 `rules` 数组，展开为 `<module-id>.<topic>`。manifest 的 `explicitModules`/`resolvedModules` 仍记录模块级 canonical ID，`files[].sources` 记录实际展开后的规则 ID 与 catalog 版本。

## 6. 自定义规则契约

自定义规则的目录与 frontmatter 以[模块目录第 9 节](../product/规则模块目录.md#9-自定义规则目录与-frontmatter)为准：

- `common/...` 映射前缀 `custom.common`，对所有已启用 Agent 生效。
- `frontend/shared/<tech>/...` 与 `frontend/<tech>/...` 映射 `custom.frontend.<tech>`；`frontend/<framework>/core/...` 映射 `custom.frontend.<framework>`；`frontend/<framework>/<module>/...`（对应顶层模块如 `pinia`）映射 `custom.frontend.<module>`。
- `backend/shared/<tech>/...` 映射 `custom.backend.<tech>`；`backend/<lang>/general/...` 与 `backend/<lang>/<tech>/...` 分别映射 `custom.backend.<lang>` 与 `custom.backend.<lang>.<tech>`，支持任意后端语言目录（无需硬编码 `java`）。
- 去掉 `custom.` 后的完整 ID 与官方展开规则 ID 一致时替换该官方规则；否则作为附加规则参与生成。
- 非法路径、重复 ID、缺失 frontmatter、ID/目录不一致、绝对或逃逸 glob 阻塞所有写入生成。

## 7. `.rulecast/manifest.json` 契约

```json
{
  "schemaVersion": 1,
  "generator": { "name": "rulecast", "version": "1.0.0" },
  "catalog": { "version": "1.4.0" },
  "explicitModules": ["common.security", "frontend.vue", "frontend.vue-router"],
  "resolvedModules": ["common.security", "frontend.typescript", "frontend.vue", "frontend.vue-router"],
  "agents": ["cursor", "codex"],
  "files": [
    {
      "path": ".cursor/rules/rulecast-common-security.mdc",
      "kind": "exclusive",
      "owners": ["cursor"],
      "sources": ["common.security@1.4.0"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    },
    {
      "path": "AGENTS.md",
      "kind": "managed-block",
      "owners": ["codex"],
      "sources": ["common.security@1.4.0", "frontend.typescript@1.4.0"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    }
  ]
}
```

manifest 字段定义（可选 `scope?: 'project' | 'global'`，全局模式写入 `"scope": "global"`，项目模式省略以保持向后兼容）、SHA-256 归一化算法与多目标共享受管区块所有权保持稳定不变。

## 8. 依赖解析、命令状态转换与文件事务

依赖解析、命令状态转换（`init`/`add`/`remove`/`list`/`update`/`diff`/`doctor`/`target`）、共享文件受管标记以及备份回滚事务（`.rulecast/backups/<operationId>/operation.json`）遵循既有原子保证：

1. `add`/`remove` 支持 `common.*`、`frontend.*`、`backend.<shared>` 与 `backend.<lang>.*`，通过当前已启用领域上下文消除短名歧义，并禁止通过 `remove` 删除当前领域的基础语言/框架模块。
2. 候选全部编译并通过大小限制校验（Codex `AGENTS.md` 受管区块 `<= 32 KiB`，Qoder 活跃规则总字符数 `<= 100,000`）后才进入写入阶段；任一步失败按 journal 逆序完整回滚。
3. 从旧版目录（如 `1.3.0`）升级到 `1.4.0` 时，`target sync` 以 `CATALOG_VERSION_MISMATCH` 拒绝隐式跨版本改写，显式 `rulecast update` 事务化删除已迁移的旧单文件/子文件并生成新目录产物。

## 9. Agent 适配矩阵

### 9.1 项目作用域（`scope: project`，默认）

| Agent | 通用入口 | 领域输出 | 作用域机制 | 关键约定 |
| --- | --- | --- | --- | --- |
| Cursor | `.cursor/rules/rulecast-common-*.mdc` | `.cursor/rules/rulecast-*.mdc` | `globs`、`description`、`alwaysApply` | 仅 `common.*` 与 `custom.common.*` 设 `alwaysApply: true`，其余为 `false` |
| Codex | 根 `AGENTS.md` 受管区块 | `.rulecast/rules/codex/rulecast-*.md` | 根路由要求按匹配范围读取详细规则 | 根区块保持在 32 KiB 上限以内 |
| Claude Code | 根 `CLAUDE.md` 受管区块 | `.claude/rules/rulecast/*.md` | 全局无 frontmatter 或文件范围 `paths` | 若 `globs` 为全局 `["**/*"]`（如 `common.*`）则省略 `paths:` 作为项目全局规则加载；文件范围规则保留 `paths:` |
| Qoder | 根 `AGENTS.md` 共享受管区块 | `.qoder/rules/rulecast/*.md` | `type: specific-files` + `files` | 生成前校验活跃规则总字符数不超过 100,000 |
| VS Code/GitHub Copilot | `.github/copilot-instructions.md` 受管区块 | `.github/instructions/rulecast-*.instructions.md` | `applyTo` | 不依赖外部绝对路径 |

### 9.2 用户全局作用域（`scope: global`，`-g` / `--global`，相对 `<globalRoot>` / `~`）

| Agent | 全局入口 | 全局规则产物 | 作用域机制 | 关键约定 |
| --- | --- | --- | --- | --- |
| Cursor | — | `.cursor/skills/rulecast-<slug>/SKILL.md` | Agent Skills `name` + `description`（含适用范围） | Cursor 不加载 `~/.cursor/rules/*.mdc`，原生发现 `~/.cursor/skills/<skill-name>/SKILL.md` |
| Codex | `.codex/AGENTS.md` 受管区块 | `.rulecast/rules/codex/rulecast-*.md` | 路由指向 `~/.rulecast/rules/codex/rulecast-*.md` | 保持 32 KiB 上限以内，任意工作目录可读取详细正文 |
| Claude Code | `.claude/CLAUDE.md` 受管区块 | `.claude/rules/rulecast/*.md` | 全局无 frontmatter 或文件范围 `paths` | 与项目模式一致：`["**/*"]` 省略 `paths:`，文件范围保留 `paths:` |
| Qoder | `.qoder/AGENTS.md` 受管区块 | `.qoder/rules/rulecast/*.md` | `type: specific-files` + `files` | 独立于 `.codex/AGENTS.md`，遵守 100,000 字符上限 |
| VS Code/GitHub Copilot | `.copilot/copilot-instructions.md` 受管区块 | `.copilot/instructions/rulecast-*.instructions.md` | `applyTo` | VS Code IDE 用户需配置 `"chat.instructionsFilesLocations": { "~/.copilot/instructions": true }` |

`--agents auto` 在全局模式下检测 `<globalRoot>` 下的 `.cursor`、`.codex`、`.claude`、`.qoder`、`.copilot` 目录。

## 10. 错误类别和确定性要求

退出码维持 `0`（成功/无差异）、`1`（参数/配置/模块/依赖/自定义规则错误）、`2`（漂移/冲突/目录锁不匹配/缺少确认）、`3`（事务提交或回滚故障）、`4`（未预期内部错误）。相同的配置、锁定 catalog 和自定义规则在跨平台（macOS/Linux/Windows，Node.js 22/24）下产生逐字节一致的产物与 manifest SHA-256。
