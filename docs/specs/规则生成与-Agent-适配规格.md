# LingAR CLI 规则生成与 Agent 适配规格

> 面向版本：v1.x（当前规则目录 v1.3）
> 规范性输入：[`需求说明书.md`](../../需求说明书.md)、[规则模块目录](../product/规则模块目录.md)、[外部事实核验](../reviews/2026-08-16-外部事实核验.md)

## 1. 职责与非目标

本文档定义后续 CLI 实现必须遵守的配置、manifest、依赖解析、规则协调、文件事务和 Agent 输出接口。它不规定规则正文内容，不初始化业务项目，不安装技术栈依赖，也不执行 npm 发布。

用户可见命令语义和退出码以主 PRD 为准，canonical module ID 以模块目录为准。本规格不得擅自增加命令、模块或 Agent，也不得让生成产物依赖 npm 全局目录、npx 临时目录或 CLI 开发仓库路径。

## 2. 术语和系统边界

一次协调同时读取四类状态：CLI 包内的官方目录、配置描述的期望状态、manifest 描述的已生成状态、目标项目的文件系统实际状态。有效规则集合为**manifest 锁定版本的官方规则 + 通过校验的自定义规则 + 允许的配置覆盖项**。

| 边界 | 所有者 | 可变更方式 |
| --- | --- | --- |
| 官方模块元数据与 `rules/` | LingAR 发布物 | 只有安装新 CLI 并显式执行 `update` 才能改变项目目录锁 |
| `.lingar/lingar.config.yaml` | 用户期望状态，LingAR 协调 | 写入命令在预览和授权后更新 |
| `.lingar/manifest.json` | LingAR 已生成状态 | 事务最后一步原子替换 |
| `.lingar/rules/custom/` | 用户 | LingAR 只读、校验和编译，不覆写正文 |
| Agent 独占产物 | LingAR | 未漂移时替换；漂移后须展示差异并授权 |
| 共享文件受管区块 | LingAR 与用户 | LingAR 只更新区块；区块外内容逐字节保留 |

所有配置路径、manifest 路径、规则 glob 和生成目标均以解析后的项目根为边界。任何绝对路径、`..` 逃逸、符号链接逃逸或写入允许目标之外的候选都在提交前失败。

## 3. 目录结构

### 3.1 后续 CLI 源码与包仓库

```text
lingar-cli/
├── package.json
├── tsconfig.json
├── src/
│   ├── cli.ts
│   ├── commands/             # init/add/remove/list/update/diff/doctor/target
│   ├── config/               # 配置解析、schema 与项目根定位
│   ├── catalog/              # 官方模块元数据、版本锁和依赖解析
│   ├── rules/                # 官方与自定义规则读取、校验、合并
│   ├── generation/           # 有效规则集合、候选产物和确定性渲染
│   ├── adapters/             # cursor/codex/claude/qoder/vscode
│   ├── transaction/          # diff、备份、journal、提交与回滚
│   └── manifest/             # manifest schema、所有权和漂移检测
├── rules/                    # 随 npm 包发布的只读官方规则目录
│   ├── common/
│   ├── frontend/
│   └── backend/
│       └── java/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── fixtures/
│   └── package/
└── docs/
```

`dist/` 是 TypeScript 编译产物，不是手写源码。`rules/` 随 npm 包发布但不得复制到用户项目。

| 一级路径 | 职责 | 所有权 |
| --- | --- | --- |
| `src/` | CLI、数据校验、解析、生成、适配与事务源码 | source-owned |
| `rules/` | 版本化官方模块元数据和规则正文 | source-owned |
| `tests/` | 单元、集成、夹具和发布物验证 | source-owned，不发布 |
| `docs/` | 产品、技术和发布文档 | source-owned，开发文档默认不发布 |
| `dist/` | 编译后的 ESM 与可执行入口 | source-owned build output |

实现边界必须在源码中保持可定位：`src/commands` 只编排用户命令，`src/adapters` 只负责目标格式，`src/transaction` 统一负责差异、备份、提交和回滚；官方规则根分别是 `rules/common`、`rules/frontend` 与 `rules/backend/java`。

### 3.2 `lingar init` 后的用户目标项目

```text
target-project/
├── .lingar/
│   ├── lingar.config.yaml
│   ├── manifest.json
│   ├── rules/
│   │   └── custom/
│   │       ├── common/
│   │       ├── frontend/
│   │       │   └── vue/
│   │       └── backend/
│   │           └── java/
│   │               ├── general/
│   │               └── spring-boot/
│   └── backups/              # 发生写入操作后按需创建，包含 operation.json
├── .cursor/rules/            # 启用 Cursor 时生成
├── .claude/rules/lingar/     # 启用 Claude Code 时生成
├── .qoder/rules/lingar/      # 启用 Qoder 时生成
├── .github/instructions/     # 启用 GitHub Copilot 时生成
├── AGENTS.md                 # Codex/Qoder 共享受管区块，按启用目标按需生成
├── CLAUDE.md                 # Claude Code 受管区块，按需生成
└── .github/copilot-instructions.md # 启用 GitHub Copilot 时生成受管区块
```

| 用户项目路径 | 职责 | 所有权 |
| --- | --- | --- |
| `.lingar/lingar.config.yaml`、`.lingar/manifest.json`、`.lingar/backups/` | 期望状态、已生成状态和恢复材料 | LingAR-exclusive；配置仅经写入命令协调 |
| `.lingar/rules/custom/` | 项目自定义规则 | user-owned；LingAR 只读 |
| `.cursor/rules/lingar-*`、`.claude/rules/lingar/`、`.qoder/rules/lingar/`、`.github/instructions/lingar-*` | Agent 专属生成物 | LingAR-exclusive |
| `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md` | 用户正文与 LingAR 路由入口 | shared managed block |
| 其他项目路径 | 业务源码和用户配置 | user-owned，不得触碰 |

## 4. `.lingar/lingar.config.yaml` 契约

```yaml
version: 1
ruleLanguage: zh-CN
domains:
  frontend:
    language: typescript
    framework: vue
    modules: [vite, vue-router, axios, pinia, element-plus, echarts, unocss, i18n, storage, interaction]
  backend:
    language: java
    framework: spring-boot
    modules: [mybatis-plus, redis, redisson, spring-security, openapi]
agents: [cursor, codex, claude, qoder, vscode]
customRulesDir: .lingar/rules/custom
```

- `version` 必须为整数 `1`；未知 schema 版本失败，不自动改写。
- `ruleLanguage` v1.0 只接受 `zh-CN`。
- `domains` 至少包含 `frontend` 或 `backend`；前端 v1 固定 `typescript`/`vue`，后端 v1 固定 `java`/`spring-boot`。
- `modules` 保存用户显式选择的领域短名称，去重后按 canonical ID 稳定排序；框架对应的基础模块仍须出现在 manifest 的显式或解析结果中。
- `agents` 是去重、稳定排序的目标短名称，至少一项且只接受五个 v1 值。
- `customRulesDir` 必须是项目根内的相对路径，默认 `.lingar/rules/custom`。
- 未知键、重复 YAML 键、无效类型和别名造成的递归结构均失败；解析器不得执行自定义 tag。

`--cwd` 优先选择显式项目根；否则使用最近 Git 根并回退当前目录。所有后续相对路径只相对于这个已规范化根解析。

## 5. 官方模块元数据契约

官方模块字段和路径规则以[模块元数据契约](../product/规则模块目录.md#3-模块元数据契约)为准。实现加载 manifest 锁定版本对应的 catalog 快照，先校验所有 ID、路径、依赖、冲突与 glob，再接受配置输入。

单文档模块声明 `rulePath` 与 `globs`；需要按关注点控制长度和适用范围的模块声明非空 `rules` 数组，两种形态互斥。加载器把每个子规则展开为 `<module-id>.<topic>`，分别读取正文、保留各自 glob，并交给 Agent 适配器独立渲染。manifest 的 `explicitModules`/`resolvedModules` 仍记录用户选择的模块，`files[].sources` 记录实际展开后的规则 ID，因此拆分正文不会伪造更多用户选择。

catalog 必须可由版本精确定位且内容不可在同一版本下变化。模块正文和元数据的包内路径使用 POSIX 分隔符；运行时用 URL/路径 API 从当前 ESM 包定位，生成阶段把正文编译进项目产物，不能把包安装绝对路径写入候选文件。

## 6. 自定义规则契约

自定义规则的目录与 frontmatter 以[模块目录第 8 节](../product/规则模块目录.md#8-自定义规则目录与-frontmatter)为准。路由规则如下：

- `custom/common` 对每个已启用 Agent 和任务均可用。
- `custom/frontend/{technology}` 只应用于匹配的前端范围。
- `custom/backend/{language}` 只应用于匹配后端语言；更深技术目录进一步缩小范围，不会扩大范围。
- 自定义规则去掉 `custom.` 前缀后的完整 ID 与官方规则 ID 相同时覆盖官方规则；例如 `custom.frontend.vue.project-structure` 覆盖 `frontend.vue.project-structure`。末级 topic 相同但技术范围不同不得互相覆盖。
- 多文档模块必须精确到子规则 ID 才构成覆盖；例如 `custom.backend.java.spring-boot.transactions` 覆盖事务子规则，`custom.backend.java.spring-boot` 只作为额外自定义规则。
- 非法路径、重复 ID、缺失或未知 frontmatter、ID/目录不一致、绝对或逃逸 glob 阻塞所有写入生成。
- 共享文件受管区块外用户内容只保留，不传播给其他 Agent。

解析 Markdown 时 frontmatter 仅作为数据处理，不解释脚本、HTML 或模板。规则顺序按领域、scope specificity、ID、源路径稳定排序；同等范围重复自定义 ID 是错误而非“后者覆盖”。

## 7. `.lingar/manifest.json` 契约

```json
{
  "schemaVersion": 1,
  "generator": { "name": "lingar-cli", "version": "1.0.0" },
  "catalog": { "version": "1.3.0" },
  "explicitModules": ["frontend.vue-router"],
  "resolvedModules": ["frontend.typescript", "frontend.vue", "frontend.vue-router"],
  "agents": ["cursor", "codex"],
  "files": [
    {
      "path": ".cursor/rules/lingar-frontend-vue-router.mdc",
      "kind": "exclusive",
      "owners": ["cursor"],
      "sources": ["frontend.vue-router@1.0.0"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    },
    {
      "path": "AGENTS.md",
      "kind": "managed-block",
      "owners": ["codex", "qoder"],
      "sources": ["routing@1"],
      "hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000"
    }
  ]
}
```

| 字段 | 定义 |
| --- | --- |
| `schemaVersion` | manifest schema 整数版本；v1 只接受 `1` |
| `generator` | 生成器包固定名及执行本次成功协调的精确版本 |
| `catalog.version` | 官方规则目录锁；只有 `update` 可改变 |
| `explicitModules` | 配置短名称规范化后的 canonical ID 集合 |
| `resolvedModules` | 显式模块及完整必需依赖闭包 |
| `agents` | 已启用目标短名称 |
| `files[].path` | 项目根相对 POSIX 路径，不得逃逸或重复 |
| `files[].kind` | `exclusive` 或 `managed-block` |
| `files[].owners` | 依赖该产物的 Agent 去重集合；共享文件可有多个所有者 |
| `files[].sources` | 生成输入的 ID 与锁定版本，便于诊断 |
| `files[].hash` | 规范化生成内容的 SHA-256，小写 64 位十六进制并带 `sha256:` 前缀 |

数组按 canonical ID、Agent 名或文件路径进行 UTF-8 字节序稳定排序。JSON 使用 UTF-8、两个空格缩进、LF、文件末尾一个换行。计算 hash 前把渲染器产生的换行规范化为 LF，去除 UTF-8 BOM，保持其他字节不变；`exclusive` 计算完整候选文件，`managed-block` 只计算含固定开始/结束标记的受管区块。示例中的全零 hash 只展示 schema 形状，生成 manifest 必须写入真实摘要。

移除目标时先从 `owners` 删除该目标；仍有所有者则保留产物并重算共享区块，所有者为空才计划删除 LingAR 独占文件或受管区块。共享文件区块外文本永不进入 manifest hash。

## 8. 依赖解析与有效规则集合

解析器执行：规范化领域短名称 → 验证 canonical ID 存在 → 深度优先检测依赖环 → 计算依赖闭包 → 检查互斥 → 收集重叠警告 → 稳定拓扑排序。输出分别保留显式模块和解析模块，不能把隐式模块写回配置冒充用户选择。

交互模式可询问是否接受显示的依赖扩展；非交互模式缺少 `--with-deps` 时以退出码 1 停止且不生成候选。`--yes` 仅确认随后显示的写入计划。移除被反向依赖引用的模块必须拒绝，或先显示包含依赖者的完整移除计划并获得明确授权。

有效规则集合先选锁定官方规则并展开多文档模块，再合入自定义规则与允许的配置覆盖；完整范围 ID 相同的自定义来源优先。每次覆盖都应保留诊断记录，渲染器只收到已排序且冲突已决议的集合。

## 9. 命令状态转换

| 命令 | 读取 | 可写状态 | 版本行为 | 幂等与失败边界 |
| --- | --- | --- | --- | --- |
| `init` | 项目实际状态、当前 catalog | 配置、manifest、Agent 产物 | 以当前 catalog 建立锁 | 相同输入无变化；已有冲突先阻塞 |
| `add` | 配置、manifest 锁、catalog、实际状态 | 显式模块、manifest、受影响产物 | 不改变锁 | 已存在模块无副作用；依赖未授权失败 |
| `remove` | 同上及反向依赖 | 显式模块、manifest、孤儿产物 | 不改变锁 | 未启用模块无副作用；仍被依赖时失败 |
| `list` | catalog、可选项目状态 | 无 | 只报告锁和候选 | 重复输出集合稳定 |
| `update` | 当前锁与当前 CLI catalog | catalog 锁、manifest、全部受影响产物 | 唯一可改变锁 | 先预览版本/文件差异；无候选则无变化 |
| `diff` | 锁定期望状态与实际文件 | 无 | 不改变锁 | 永不写入；相同输入差异稳定 |
| `doctor` | 所有四类状态 | 无 | 只检查可供应性 | 只报告不修复 |
| `target list/add/remove/sync` | 配置、manifest 锁、规则与实际状态 | 仅目标集合、manifest 和目标产物 | `sync` 只按锁重建 | 不重选模块；锁不可供应时不写入 |

所有写入命令必须先输出 add/modify/delete/backup/skip 计划。无 TTY 时缺少必需输入、`--yes` 或依赖扩展所需 `--with-deps` 即停止；失败前不得创建配置、备份或临时残留。只读命令不要求确认。

## 10. 文件所有权、受管区块与漂移

LingAR-exclusive 文件必须落在本规格列出的 `lingar-*` 命名路径或 `.lingar/` 状态路径。现有文件不在 manifest 或 hash 不一致时视为冲突/漂移：预览显示期望与实际差异，只有明确强制授权并完成备份后才可替换。

共享文件使用唯一固定区块：

```markdown
<!-- lingar:managed:start routing-v1 -->
...确定性生成内容...
<!-- lingar:managed:end routing-v1 -->
```

一个文件中缺失单侧标记、标记重复、嵌套或顺序错误均为安全阻塞。更新时按原始字节切出前缀和后缀，仅替换标记包围的字节；编码不是 UTF-8 或无法无损保留时停止。受管区块内漂移按 manifest hash 报告，区块外变化不是漂移也不得被重排。

Codex 与 Qoder 共享根 `AGENTS.md` 的同一通用路由区块，专属正文进入各自目录。移除其中一个目标只更新 owners 和路由内容，不得删除另一个目标仍需要的区块或用户正文。

## 11. 事务写入、备份与回滚

```text
resolve project root
→ parse and validate config
→ load manifest lock
→ verify current CLI can supply locked catalog
→ resolve explicit modules and dependency closure
→ load and validate custom rules
→ compile complete candidate outputs in memory or isolated temp storage
→ compare candidate hashes with files and manifest ownership
→ print add/modify/delete/backup/skip plan
→ after authorization, backup touched files and write an operation journal
→ commit candidate files
→ on failure, restore from journal
→ write manifest last
→ run doctor checks and print summary
```

候选输出必须全部校验成功后才能触碰目标。临时文件在与目标相同文件系统的私有目录创建，写入完成并 `fsync` 后用同目录原子替换；Windows 无法替换占用文件时停止并回滚，不降级为半完成写入。

备份目录名必须匹配 `^[0-9]{8}T[0-9]{6}Z-[0-9A-HJKMNP-TV-Z]{26}$`，例如 `.lingar/backups/20260816T120000Z-01J5F7M3A9K2P4Q6R8S0T1V2W3/`。目录中的 `operation.json` 按计划顺序记录每个原始项目相对路径、备份相对路径、先前 hash、目标动作（add/modify/delete）和恢复状态；新增文件没有先前 hash 与备份正文，但 journal 记录回滚时删除它。

任一步提交失败都在同一次调用中按 journal 逆序自动恢复，manifest 最后写入。恢复失败以退出码 3 报告未恢复路径，不掩盖原错误。人工恢复材料一直保留，直到未来明确的清理策略删除；v1.0 不自动清理备份。摘要必须打印备份目录和依据 `operation.json` 逐项复制/删除的人工恢复说明。

## 12. Agent 适配矩阵

| Agent | 通用入口 | 领域输出 | 作用域机制 | 关键限制 |
| --- | --- | --- | --- | --- |
| Cursor | `.cursor/rules/lingar-common.mdc` | 例如 `.cursor/rules/lingar-frontend-vue-router.mdc` | `globs`、`description`、`alwaysApply` | 不生成已弃用的 `.cursorrules`；避免与根 `AGENTS.md` 重复正文 |
| Codex | 根 `AGENTS.md` 受管区块 | `.lingar/rules/codex/lingar-*.md` | 根路由要求按匹配范围读取详细规则 | 详细文件不自动发现；根摘要为默认 32 KiB 组合上限保留安全余量 |
| Claude Code | 根 `CLAUDE.md` 受管区块 | `.claude/rules/lingar/**/*.md` | `paths` frontmatter 或默认加载 | 根文件只保留导入、概述和冲突优先级 |
| Qoder | 根 `AGENTS.md` 共享受管区块 | `.qoder/rules/lingar/**/*.md` | Always、Model Decision、Specific Files | 生成前校验活跃规则总字符数不超过 100,000 |
| VS Code/GitHub Copilot | `.github/copilot-instructions.md` 受管区块 | `.github/instructions/lingar-*.instructions.md` | `applyTo` | 不依赖外部绝对路径 |

### 12.1 官方事实与 LingAR 决策

| 目标 | 2026-08-16 官方事实 | LingAR 设计决策 | 官方来源 |
| --- | --- | --- | --- |
| Cursor | 项目规则入口与作用域机制由 Cursor Rules 定义 | 编译为主题化 `.mdc`，不依赖已弃用单文件入口 | https://docs.cursor.com/context/rules |
| Codex | 层级发现 `AGENTS.md`/override，默认组合大小上限 32 KiB | 根区块只放路由摘要，并显式要求按范围读取 `.lingar/rules/codex/` 详细正文 | https://learn.chatgpt.com/docs/agent-configuration/agents-md |
| Claude Code | 使用 `CLAUDE.md` 与递归 `.claude/rules/*.md`，规则可用 `paths` | 根入口精简，详细正文进入 LingAR 子目录 | https://code.claude.com/docs/en/memory |
| Qoder | 支持项目规则类型、根 `AGENTS.md`，活跃规则总字符上限 100,000 | 专属规则进入 `.qoder/rules/lingar`，根路由与 Codex 共享 | https://docs.qoder.com/user-guide/rules |
| GitHub Copilot | 支持仓库级文件和带 `applyTo` 的路径规则 | 通用摘要进入共享入口，领域规则按路径拆分 | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions |

官方事实必须在发布日复核；未经官方资料或实际目标版本测试验证的自动发现不是产品保证。适配器测试分别验证路径、frontmatter、glob、大小限制和无外部绝对路径，不以“生成了文件”替代 Agent 端人工冒烟。

## 13. 错误类别和退出码

| 退出码 | 技术触发 | 写入保证 |
| --- | --- | --- |
| 0 | 成功，或 `diff` 确认无变化 | 已提交完整状态或本来无写入 |
| 1 | 参数、schema、未知模块、依赖、互斥、自定义规则错误 | 候选阶段停止，不触碰项目 |
| 2 | 漂移、所有权不明、共享标记损坏、现有文件冲突或缺确认 | 未授权时不写入 |
| 3 | 文件系统、备份、journal、提交或回滚失败 | 尝试自动回滚并报告残留 |
| 4 | 未预期内部错误 | 尽可能回滚；普通输出不暴露堆栈或凭证 |

错误对象必须含类别、稳定错误码、用户消息、相关项目相对路径和恢复建议；底层 cause 只在显式调试模式输出。所有异常统一进入事务边界，禁止用进程突然退出绕过回滚。

## 14. 确定性与跨平台要求

- 相同的配置、锁定 catalog、自定义规则字节、生成器版本和平台无关输入必须产生相同候选字节与 manifest hash。
- 排序不使用系统 locale；时间戳和操作 ID 只进入备份/journal，不进入 Agent 规则正文。
- 生成文本统一 UTF-8、LF、末尾一个换行；读取共享文件时保留其区块外原始字节和既有换行。
- manifest 与 glob 始终使用 `/`；文件系统操作通过 Node.js path/URL API 转换，不能拼接平台分隔符。
- 不跟随会逃逸项目根的符号链接，不把临时目录、用户名、工作目录或安装路径写入产物。
- Node.js 22/24 在 Windows、macOS、Linux 上执行同一黄金文件和事务测试；大小计算按相应 Agent 官方定义并在字节/字符差异处显式测试。

## 15. 技术验收场景

1. **Given** 完整配置和空项目，**When** 解析并生成，**Then** 配置短名称规范化为 canonical ID，依赖闭包稳定，manifest 字段和真实 SHA-256 全部通过 schema。
2. **Given** MyBatis-Plus 或 Redisson 但无依赖授权的无 TTY 输入，**When** 执行写入命令，**Then** 以 1 退出且无备份、临时文件或状态变化；加入 `--with-deps --yes` 后才协调。
3. **Given** `custom/common`、前端 Vue 和后端 Java/Spring Boot 规则，**When** 为五个 Agent 生成，**Then** common 全部可用，领域规则只进入匹配 scope，更深目录不扩大范围。
4. **Given** 非法 ID、frontmatter、逃逸 glob 或重复 ID，**When** 执行 `doctor` 与 `target sync`，**Then** 两者定位源文件，后者在候选阶段停止。
5. **Given** Codex 与 Qoder 共同拥有 `AGENTS.md`，**When** 移除任一目标，**Then** owners、共享路由和专属文件正确更新，另一个目标和区块外字节保持不变。
6. **Given** 漂移的独占文件与被用户编辑的共享区块外正文，**When** 预览并授权同步，**Then** 独占差异被备份，只有共享受管区块被替换，区块外字节保持一致。
7. **Given** 提交第 N 个文件时注入失败，**When** 执行任一写命令，**Then** journal 逆序恢复所有先前动作，manifest 仍是操作前版本；恢复失败路径明确报告。
8. **Given** 当前 CLI 无法供应 manifest 锁，**When** `target sync`，**Then** 以非零结果停止且无写入；只有确认后的 `update` 改变锁并重建全部受影响产物。
9. **Given** 同一夹具在 Node.js 22/24 与 Windows、macOS、Linux，**When** 重复生成，**Then** Agent 产物和 manifest hash 一致，路径均为项目相对且不含安装/临时目录。
10. **Given** 从真实 npm tarball 安装且源码与 npx 缓存不可用，**When** 执行 `init`、`diff`、`doctor` 和五目标生成，**Then** CLI 从包内 catalog 生成独立项目产物，所有入口通过目标格式检查和人工冒烟。
